import { useState } from 'react';
import { ir, rutaConConsulta, salirA, type Ruta } from '../adapters/navegacion';
import { postApiAuthPluginAuthorize } from '../api/generated/licencias/licencias';
import type { Codigo, Usuario } from '../api/generated/model';
import { Aviso } from '../componentes/Aviso';
import { Guarda } from '../componentes/Guarda';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { useIdioma, useTextos } from '../hooks/useIdioma';
import { useSesion } from '../hooks/useSesion';
import { traducirErrorApi } from '../mensajes';

const TEXTOS = {
  en: {
    titulo: 'Activate a device',
    soloDesdePlugin:
      'This page only works when the plugin opens it. Open the plugin in your DAW and choose Sign in with browser.',
    esteEquipo: 'This computer',
    sinConfirmar: 'Confirm your email first. The plugin cannot be activated with an unconfirmed account.',
    enlaceEnviado: (email: string) =>
      `The link we sent to ${email} brings you back here automatically. If it expired, register the same email again to get a new one.`,
    limite: 'You already have the maximum of 3 active devices. Remove one and try again.',
    gestionarEquipos: 'Manage devices',
    pruebaUsada: (equipo: string) =>
      `${equipo} already used its free trial. A subscription is needed to activate it.`,
    suscribirse: 'Subscribe',
    quiereUsar: (equipo: string, email: string) => (
      <>
        <b>{equipo}</b> wants to use <b>{email}</b>. Approving links this computer to your account and starts (or
        continues) your trial.
      </>
    ),
    cuentaPara: 'Counts toward the 3-device limit',
    quitarCuando: 'You can remove it any time from the account page',
    aprobando: 'Approving…',
    aprobar: (equipo: string) => `Approve ${equipo}`,
    noEsTuyo: 'Not yours? Close this tab and run the plugin on your own computer, or change your password.',
  },
  es: {
    titulo: 'Activar un equipo',
    soloDesdePlugin:
      'Esta página solo funciona cuando la abre el plugin. Abre el plugin en tu DAW y elige Entrar con el navegador.',
    esteEquipo: 'Este equipo',
    sinConfirmar: 'Confirma tu correo primero. El plugin no se puede activar con una cuenta sin confirmar.',
    enlaceEnviado: (email: string) =>
      `El enlace que enviamos a ${email} te trae aquí solo. Si caducó, vuelve a registrar el mismo correo para recibir otro.`,
    limite: 'Ya tienes el máximo de 3 equipos activos. Quita uno e inténtalo otra vez.',
    gestionarEquipos: 'Gestionar equipos',
    pruebaUsada: (equipo: string) =>
      `${equipo} ya usó su prueba gratuita. Hace falta una suscripción para activarlo.`,
    suscribirse: 'Suscribirse',
    quiereUsar: (equipo: string, email: string) => (
      <>
        <b>{equipo}</b> quiere usar <b>{email}</b>. Al aprobarlo vinculas este equipo a tu cuenta y empieza (o
        continúa) tu prueba.
      </>
    ),
    cuentaPara: 'Ocupa una de las 3 plazas de equipos',
    quitarCuando: 'Puedes quitarlo cuando quieras desde la página de la cuenta',
    aprobando: 'Aprobando…',
    aprobar: (equipo: string) => `Aprobar ${equipo}`,
    noEsTuyo: '¿No es tuyo? Cierra esta pestaña y ejecuta el plugin en tu equipo, o cambia tu contraseña.',
  },
} as const;

/** Parámetros que pone el plugin en la URL (ver `plugin-base/src/licencia/pkce.rs::url`). */
interface DatosPlugin {
  port: string;
  state: string;
  challenge: string;
  machine: string;
  device: string;
}

export function AutorizarPlugin({ ruta }: { ruta: Ruta }) {
  const { usuario } = useSesion();
  const t = useTextos(TEXTOS);
  const datos = leerDatos(ruta, t.esteEquipo);

  return (
    <MarcoPagina titulo={t.titulo} usuario={usuario}>
      {datos ? (
        <Guarda camino={rutaConConsulta()}>
          {(u) => <Confirmacion datos={datos} usuario={u} />}
        </Guarda>
      ) : (
        <Aviso tono="error">{t.soloDesdePlugin}</Aviso>
      )}
    </MarcoPagina>
  );
}

function leerDatos(ruta: Ruta, porDefecto: string): DatosPlugin | null {
  const p = ruta.parametros;
  const port = p.get('port');
  const state = p.get('state');
  const challenge = p.get('challenge');
  const machine = p.get('machine');
  // El puerto es el único dato con forma fija; el resto son cadenas opacas que se devuelven tal cual.
  if (!port || !/^\d{1,5}$/.test(port) || !state || !challenge || !machine) return null;
  return { port, state, challenge, machine, device: p.get('device') ?? porDefecto };
}

type Bloqueo = 'verificar' | 'dispositivos' | 'prueba';

/** Pantallas de bloqueo: cada una dice qué falta y, si aplica, lleva a la cuenta. */
function PantallaBloqueo({
  bloqueo,
  device,
  email,
  alGestionar,
}: {
  bloqueo: Bloqueo;
  device: string;
  email: string;
  alGestionar: () => void;
}) {
  const t = useTextos(TEXTOS);
  if (bloqueo === 'verificar') {
    return (
      <div className="tarjeta">
        <Aviso tono="error">{t.sinConfirmar}</Aviso>
        <p className="nota-peq">{t.enlaceEnviado(email)}</p>
      </div>
    );
  }
  const mensaje = bloqueo === 'dispositivos' ? t.limite : t.pruebaUsada(device);
  return (
    <div className="tarjeta">
      <Aviso tono="error">{mensaje}</Aviso>
      <button type="button" className="btn-primario" onClick={alGestionar}>
        {bloqueo === 'dispositivos' ? t.gestionarEquipos : t.suscribirse}
      </button>
    </div>
  );
}

function Confirmacion({ datos, usuario }: { datos: DatosPlugin; usuario: Usuario }) {
  const idioma = useIdioma();
  const t = useTextos(TEXTOS);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [bloqueo, setBloqueo] = useState<Bloqueo | null>(null);

  const volverAlPlugin = (codigo: Codigo) => {
    // El callback lo construye esta página, no el backend: el plugin escucha en su propio 127.0.0.1.
    const destino = `http://127.0.0.1:${datos.port}/callback?code=${encodeURIComponent(codigo.code)}&state=${encodeURIComponent(datos.state)}`;
    salirA(destino);
  };

  const autorizar = async () => {
    setCargando(true);
    setError('');
    setBloqueo(null);
    try {
      const res = await postApiAuthPluginAuthorize({
        machine_hash: datos.machine,
        device_name: datos.device,
        os_info: navigator.userAgent,
        code_challenge: datos.challenge,
      });
      if (res.status === 200) volverAlPlugin(res.data);
    } catch (err) {
      const codigo = (err as { codigo?: string }).codigo;
      if (codigo === 'EMAIL_NOT_VERIFIED') setBloqueo('verificar');
      else if (codigo === 'DEVICE_LIMIT_REACHED') setBloqueo('dispositivos');
      else if (codigo === 'TRIAL_ALREADY_USED_ON_DEVICE') setBloqueo('prueba');
      else setError(traducirErrorApi(err, idioma));
    } finally {
      setCargando(false);
    }
  };

  if (bloqueo) {
    return (
      <PantallaBloqueo
        bloqueo={bloqueo}
        device={datos.device}
        email={usuario.email}
        alGestionar={() => ir('/account')}
      />
    );
  }

  return (
    <div className="tarjeta">
      <p className="precio__sub">{t.quiereUsar(datos.device, usuario.email)}</p>
      <ul className="lista">
        <li>{t.cuentaPara}</li>
        <li>{t.quitarCuando}</li>
      </ul>
      <button type="button" className="btn-primario" disabled={cargando} onClick={autorizar}>
        {cargando ? t.aprobando : t.aprobar(datos.device)}
      </button>
      <p className="nota-peq">{t.noEsTuyo}</p>
      {error && <Aviso tono="error">{error}</Aviso>}
    </div>
  );
}
