import { useEffect, useState } from 'react';
import { ir, salirA } from '../adapters/navegacion';
import { deleteApiDevicesId, getApiDevices } from '../api/generated/licencias/licencias';
import type { Cuenta as CuentaApi, Dispositivo } from '../api/generated/model';
import { postApiBillingCheckout, postApiBillingPortal } from '../api/generated/suscripcion/suscripcion';
import { getApiMe } from '../api/generated/cuentas/cuentas';
import { Aviso } from '../componentes/Aviso';
import { Guarda } from '../componentes/Guarda';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { useIdioma, useTextos } from '../hooks/useIdioma';
import { useSesion } from '../hooks/useSesion';
import { traducirErrorApi } from '../mensajes';

const TEXTOS = {
  en: {
    titulo: 'Account',
    sinConfirmar: 'Your email is not confirmed. Downloads and plugin activation need a confirmed email. Check your inbox for the link we sent to',
    plan: 'Plan',
    suscrito: 'Subscribed',
    pagoFallido: 'payment failed',
    activa: 'active',
    cancelaAlFinal: 'cancels at the end of the period',
    renueva: 'Renews',
    prueba: 'Free trial',
    diasRestantes: (n: number) => `${n} day${n === 1 ? '' : 's'} left`,
    termina: 'Ends',
    pruebaTerminada: 'Your trial has ended.',
    sinPrueba: 'No trial yet.',
    suscribete: 'Subscribe to keep every plugin working.',
    abriendo: 'Opening…',
    gestionar: 'Manage subscription',
    suscribirse: 'Subscribe $10 / mo',
    dispositivos: 'Devices',
    sinDispositivos:
      'No device activated yet. Open the plugin and choose Sign in with browser to activate this computer.',
    visto: 'Last seen',
    quitar: 'Remove',
    notaQuitar: 'Removing a device frees a slot immediately. The plugin on it stops renewing its license within 14 days.',
    quitado: (nombre: string) => `${nombre} was removed. Its next license renewal will fail.`,
    descargas: 'Downloads',
    instaladores: 'Installers for every instrument, with checksums.',
    irADescargas: 'Go to downloads',
  },
  es: {
    titulo: 'Cuenta',
    sinConfirmar:
      'Tu correo no está confirmado. Las descargas y la activación del plugin necesitan un correo confirmado. Busca en tu bandeja el enlace que enviamos a',
    plan: 'Plan',
    suscrito: 'Suscrito',
    pagoFallido: 'pago fallido',
    activa: 'activa',
    cancelaAlFinal: 'se cancela al final del periodo',
    renueva: 'Renueva',
    prueba: 'Prueba gratuita',
    diasRestantes: (n: number) => (n === 1 ? 'queda 1 día' : `quedan ${n} días`),
    termina: 'Termina',
    pruebaTerminada: 'Tu prueba terminó.',
    sinPrueba: 'Todavía no hay prueba.',
    suscribete: 'Suscríbete para que todos los plugins sigan funcionando.',
    abriendo: 'Abriendo…',
    gestionar: 'Gestionar suscripción',
    suscribirse: 'Suscribirse 10 USD/mes',
    dispositivos: 'Equipos',
    sinDispositivos:
      'Todavía no hay ningún equipo activado. Abre el plugin y elige Entrar con el navegador para activar este equipo.',
    visto: 'Visto por última vez',
    quitar: 'Quitar',
    notaQuitar:
      'Quitar un equipo libera la plaza al momento. El plugin que estaba en él deja de renovar su licencia en 14 días.',
    quitado: (nombre: string) => `Se quitó ${nombre}. Su próxima renovación de licencia fallará.`,
    descargas: 'Descargas',
    instaladores: 'Instaladores de cada instrumento, con sus sumas de verificación.',
    irADescargas: 'Ir a descargas',
  },
} as const;

export function Cuenta() {
  const { usuario } = useSesion();
  const t = useTextos(TEXTOS);
  return (
    <MarcoPagina titulo={t.titulo} usuario={usuario}>
      <Guarda camino="/account">
        {(u) => <Contenido email={u.email} verificado={Boolean(u.email_verified_at)} />}
      </Guarda>
    </MarcoPagina>
  );
}

/** Fecha corta en el idioma elegido: la cuenta es la misma para todas las zonas. */
function fecha(iso: string | null | undefined, idioma: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(idioma, { year: 'numeric', month: 'short', day: 'numeric' });
}

function Contenido({ email, verificado }: { email: string; verificado: boolean }) {
  const idioma = useIdioma();
  const t = useTextos(TEXTOS);
  const [cuenta, setCuenta] = useState<CuentaApi | null>(null);
  const [dispositivos, setDispositivos] = useState<Dispositivo[]>([]);
  const [maximo, setMaximo] = useState(3);
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    let vivo = true;
    Promise.all([getApiMe(), getApiDevices()])
      .then(([me, dev]) => {
        if (!vivo) return;
        if (me.status === 200) setCuenta(me.data);
        if (dev.status === 200) {
          setDispositivos(dev.data.devices);
          setMaximo(dev.data.max_devices);
        }
      })
      .catch((err) => vivo && setError(traducirErrorApi(err, idioma)))
      .finally(() => vivo && setCargando(false));
    return () => {
      vivo = false;
    };
    // El idioma no entra: recargar la cuenta al conmutar no aportaría nada y el error ya traducido se queda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { suscribirse, gestionar } = usePago(idioma, setOcupado, setError);

  const revocar = async (d: Dispositivo) => {
    setOcupado(true);
    setError('');
    setAviso('');
    try {
      await deleteApiDevicesId(d.id);
      setDispositivos((prev) => prev.filter((x) => x.id !== d.id));
      setAviso(t.quitado(d.device_name));
    } catch (err) {
      setError(traducirErrorApi(err, idioma));
    } finally {
      setOcupado(false);
    }
  };

  if (cargando) return <Aviso>{t.cargandoCuenta}</Aviso>;

  return (
    <div className="secciones">
      {!verificado && (
        <Aviso tono="error">
          {t.sinConfirmar} {email}.
        </Aviso>
      )}
      <SeccionPlan cuenta={cuenta} ocupado={ocupado} aviso={aviso} error={error} onSuscribir={suscribirse} onGestionar={gestionar} />
      <SeccionDispositivos
        dispositivos={dispositivos}
        maximo={maximo}
        ocupado={ocupado}
        onRevocar={revocar}
      />
      <SeccionDescargas />
    </div>
  );
}

/** Abre Checkout o el portal de Stripe con el estado de ocupado y el error de la página. */
function usePago(
  idioma: ReturnType<typeof useIdioma>,
  setOcupado: (v: boolean) => void,
  setError: (v: string) => void,
) {
  const ejecutar = async (accion: () => Promise<{ status: number; data: unknown }>) => {
    setOcupado(true);
    setError('');
    try {
      const res = await accion();
      const url = (res.data as { url?: unknown } | null)?.url;
      if (res.status === 200 && typeof url === 'string') salirA(url);
    } catch (err) {
      setError(traducirErrorApi(err, idioma));
    } finally {
      setOcupado(false);
    }
  };
  return {
    suscribirse: () => ejecutar(() => postApiBillingCheckout({ locale: idioma })),
    gestionar: () => ejecutar(() => postApiBillingPortal()),
  };
}

function SeccionPlan({
  cuenta,
  ocupado,
  aviso,
  error,
  onSuscribir,
  onGestionar,
}: {
  cuenta: CuentaApi | null;
  ocupado: boolean;
  aviso: string;
  error: string;
  onSuscribir: () => void;
  onGestionar: () => void;
}) {
  const idioma = useIdioma();
  const t = useTextos(TEXTOS);
  const suscripcion = cuenta?.subscription ?? null;
  const trial = cuenta?.trial ?? null;
  const suscrito = suscripcion && (suscripcion.status === 'active' || suscripcion.status === 'past_due');
  const pruebaVigente = trial && !trial.revoked_at && new Date(trial.ends_at) > new Date();

  const estado = suscrito ? (
    <div className="fila-dato">
      <span>
        <b>{t.suscrito}</b> · {suscripcion.status === 'past_due' ? t.pagoFallido : t.activa}
        {suscripcion.cancel_at_period_end ? ` · ${t.cancelaAlFinal}` : ''}
      </span>
      <span className="dato-suave">
        {t.renueva} {fecha(suscripcion.current_period_end, idioma)}
      </span>
    </div>
  ) : pruebaVigente ? (
    <div className="fila-dato">
      <span>
        <b>{t.prueba}</b> ·{' '}
        {t.diasRestantes(Math.max(0, Math.ceil((new Date(trial.ends_at).getTime() - Date.now()) / 86400000)))}
      </span>
      <span className="dato-suave">
        {t.termina} {fecha(trial.ends_at, idioma)}
      </span>
    </div>
  ) : (
    <div className="fila-dato">
      <span>{trial ? <b>{t.pruebaTerminada}</b> : <b>{t.sinPrueba}</b>}</span>
      <span className="dato-suave">{t.suscribete}</span>
    </div>
  );

  return (
    <section className="seccion">
      <h2 className="seccion__titulo">{t.plan}</h2>
      {estado}
      <div className="acciones">
        <button
          type="button"
          className="btn-primario"
          disabled={ocupado}
          onClick={suscrito ? onGestionar : onSuscribir}
        >
          {ocupado ? t.abriendo : suscrito ? t.gestionar : t.suscribirse}
        </button>
      </div>
      {aviso && <Aviso tono="ok">{aviso}</Aviso>}
      {error && <Aviso tono="error">{error}</Aviso>}
    </section>
  );
}

function SeccionDispositivos({
  dispositivos,
  maximo,
  ocupado,
  onRevocar,
}: {
  dispositivos: Dispositivo[];
  maximo: number;
  ocupado: boolean;
  onRevocar: (d: Dispositivo) => void;
}) {
  const idioma = useIdioma();
  const t = useTextos(TEXTOS);
  return (
    <section className="seccion">
      <h2 className="seccion__titulo">
        {t.dispositivos}{' '}
        <span className="dato-suave">
          {dispositivos.length} / {maximo}
        </span>
      </h2>
      {dispositivos.length === 0 ? (
        <p className="dato-suave">{t.sinDispositivos}</p>
      ) : (
        <ul className="lista-dispositivos">
          {dispositivos.map((d) => (
            <li key={d.id} className="dispositivo">
              <div>
                <span className="dispositivo__nombre">{d.device_name}</span>
                <span className="dato-suave">{d.os_info}</span>
              </div>
              <span className="dato-suave">
                {t.visto} {fecha(d.last_seen_at, idioma)}
              </span>
              <button type="button" className="btn-secundario" disabled={ocupado} onClick={() => onRevocar(d)}>
                {t.quitar}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="nota-peq">{t.notaQuitar}</p>
    </section>
  );
}

function SeccionDescargas() {
  const t = useTextos(TEXTOS);
  return (
    <section className="seccion">
      <h2 className="seccion__titulo">{t.descargas}</h2>
      <p className="dato-suave">{t.instaladores}</p>
      <div className="acciones">
        <button type="button" className="btn-secundario" onClick={() => ir('/downloads')}>
          {t.irADescargas}
        </button>
      </div>
    </section>
  );
}
