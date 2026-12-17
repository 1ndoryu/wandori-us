import { useState } from 'react';
import type { Ruta } from '../adapters/navegacion';
import { postApiAuthForgotPassword, postApiAuthResetPassword } from '../api/generated/cuentas/cuentas';
import { Aviso } from '../componentes/Aviso';
import { CampoFormulario } from '../componentes/CampoFormulario';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { traducirErrorApi } from '../mensajes';
import { useIdioma, useTextos } from '../hooks/useIdioma';

const TEXTOS = {
  en: {
    tituloPedir: 'Reset password',
    enviado: 'If that email has an account, a reset link is on its way.',
    validez: 'The link is valid for one hour and can be used once.',
    volver: 'Back to sign in',
    intro: 'Enter your email and we will send you a link to choose a new password.',
    enviar: 'Send reset link',
    enviando: 'Sending…',
    tituloNueva: 'Choose a new password',
    nueva: 'New password',
    guardar: 'Set new password',
    guardando: 'Saving…',
    hecha: 'Password updated',
    cambiada: 'Your password is changed. For security, every activated device was signed out and has to be activated again from the plugin.',
    entrar: 'Sign in',
    invalido: 'This reset link is invalid or already used.',
  },
  es: {
    tituloPedir: 'Restablecer contraseña',
    enviado: 'Si ese correo tiene cuenta, el enlace para restablecerla va de camino.',
    validez: 'El enlace vale una hora y solo se puede usar una vez.',
    volver: 'Volver a entrar',
    intro: 'Escribe tu correo y te enviamos un enlace para elegir una contraseña nueva.',
    enviar: 'Enviar enlace',
    enviando: 'Enviando…',
    tituloNueva: 'Elige una contraseña nueva',
    nueva: 'Contraseña nueva',
    guardar: 'Guardar contraseña',
    guardando: 'Guardando…',
    hecha: 'Contraseña actualizada',
    cambiada: 'Tu contraseña cambió. Por seguridad, todos los equipos activados cerraron sesión y hay que activarlos otra vez desde el plugin.',
    entrar: 'Entrar',
    invalido: 'Este enlace no es válido o ya se usó.',
  },
} as const;

/**
 * Dos modos en la misma ruta: `/forgot` pide el enlace y `/reset?token=…` fija la contraseña nueva.
 * Así el correo solo necesita una dirección y el usuario no pasa por dos páginas.
 */
export function Recuperar({ ruta }: { ruta: Ruta }) {
  const token = ruta.parametros.get('token');
  return token ? <NuevaClave token={token} /> : <PedirEnlace />;
}

function PedirEnlace() {
  const idioma = useIdioma();
  const t = useTextos(TEXTOS);
  const [email, setEmail] = useState('');
  const [cargando, setCargando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState('');

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setCargando(true);
    setError('');
    try {
      await postApiAuthForgotPassword({ email });
      setEnviado(true);
    } catch (err) {
      setError(traducirErrorApi(err, idioma));
    } finally {
      setCargando(false);
    }
  };

  return (
    <MarcoPagina titulo={t.tituloPedir}>
      {enviado ? (
        <div className="tarjeta">
          {/* El backend responde 200 exista o no la cuenta: no se puede (ni se debe) decir si está registrada. */}
          <Aviso tono="ok">{t.enviado}</Aviso>
          <p className="nota-peq">{t.validez}</p>
          <a className="btn-primario btn-enlace" href="/login">
            {t.volver}
          </a>
        </div>
      ) : (
        <form className="tarjeta" onSubmit={enviar}>
          <p className="precio__sub">{t.intro}</p>
          <CampoFormulario etiqueta={t.email} tipo="email" autoComplete="email" valor={email} alCambiar={setEmail} />
          <button type="submit" className="btn-primario" disabled={cargando}>
            {cargando ? t.enviando : t.enviar}
          </button>
          {error && <Aviso tono="error">{error}</Aviso>}
        </form>
      )}
    </MarcoPagina>
  );
}

interface EstadoClave {
  password: string;
  repetida: string;
  cargando: boolean;
  hecha: boolean;
  error: string;
}

function NuevaClave({ token }: { token: string }) {
  const idioma = useIdioma();
  const t = useTextos(TEXTOS);
  const [clave, setClave] = useState<EstadoClave>({
    password: '',
    repetida: '',
    cargando: false,
    hecha: false,
    error: '',
  });
  const cambiar = (parche: Partial<EstadoClave>) => setClave((prev) => ({ ...prev, ...parche }));

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (clave.password !== clave.repetida) {
      cambiar({ error: t.clavesDistintas });
      return;
    }
    cambiar({ cargando: true, error: '' });
    try {
      await postApiAuthResetPassword({ token, new_password: clave.password });
      cambiar({ hecha: true });
    } catch (err) {
      cambiar({ error: traducirErrorApi(err, idioma, t.invalido) });
    } finally {
      cambiar({ cargando: false });
    }
  };

  if (clave.hecha) {
    return (
      <MarcoPagina titulo={t.hecha}>
        <div className="tarjeta">
          <Aviso tono="ok">{t.cambiada}</Aviso>
          <a className="btn-primario btn-enlace" href="/login">
            {t.entrar}
          </a>
        </div>
      </MarcoPagina>
    );
  }

  return (
    <MarcoPagina titulo={t.tituloNueva}>
      <form className="tarjeta" onSubmit={enviar}>
        <CampoFormulario
          nombre="new-password"
          etiqueta={t.nueva}
          tipo="password"
          autoComplete="new-password"
          valor={clave.password}
          alCambiar={(password) => cambiar({ password })}
          minimo={8}
          ayuda={t.alMenos8}
        />
        <CampoFormulario
          nombre="confirm-password"
          etiqueta={t.repetirClave}
          tipo="password"
          autoComplete="new-password"
          valor={clave.repetida}
          alCambiar={(repetida) => cambiar({ repetida })}
          minimo={8}
        />
        <button type="submit" className="btn-primario" disabled={clave.cargando}>
          {clave.cargando ? t.guardando : t.guardar}
        </button>
        {clave.error && <Aviso tono="error">{clave.error}</Aviso>}
      </form>
    </MarcoPagina>
  );
}
