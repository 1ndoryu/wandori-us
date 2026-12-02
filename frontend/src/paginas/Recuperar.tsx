import { useState } from 'react';
import type { Ruta } from '../adapters/navegacion';
import { postApiAuthForgotPassword, postApiAuthResetPassword } from '../api/generated/cuentas/cuentas';
import { Aviso } from '../componentes/Aviso';
import { CampoFormulario } from '../componentes/CampoFormulario';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { traducirErrorApi } from '../mensajes';

/**
 * Dos modos en la misma ruta: `/forgot` pide el enlace y `/reset?token=…` fija la contraseña nueva.
 * Así el correo solo necesita una dirección y el usuario no pasa por dos páginas.
 */
export function Recuperar({ ruta }: { ruta: Ruta }) {
  const token = ruta.parametros.get('token');
  return token ? <NuevaClave token={token} /> : <PedirEnlace />;
}

function PedirEnlace() {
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
      setError(traducirErrorApi(err));
    } finally {
      setCargando(false);
    }
  };

  return (
    <MarcoPagina titulo="Reset password">
      {enviado ? (
        <div className="tarjeta">
          {/* El backend responde 200 exista o no la cuenta: no se puede (ni se debe) decir si está registrada. */}
          <Aviso tono="ok">If that email has an account, a reset link is on its way.</Aviso>
          <p className="nota-peq">The link is valid for one hour and can be used once.</p>
          <a className="btn-primario btn-enlace" href="/login">
            Back to sign in
          </a>
        </div>
      ) : (
        <form className="tarjeta" onSubmit={enviar}>
          <p className="precio__sub">Enter your email and we will send you a link to choose a new password.</p>
          <CampoFormulario etiqueta="Email" tipo="email" autoComplete="email" valor={email} alCambiar={setEmail} />
          <button type="submit" className="btn-primario" disabled={cargando}>
            {cargando ? 'Sending…' : 'Send reset link'}
          </button>
          {error && <Aviso tono="error">{error}</Aviso>}
        </form>
      )}
    </MarcoPagina>
  );
}

function NuevaClave({ token }: { token: string }) {
  const [password, setPassword] = useState('');
  const [repetida, setRepetida] = useState('');
  const [cargando, setCargando] = useState(false);
  const [hecha, setHecha] = useState(false);
  const [error, setError] = useState('');

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== repetida) {
      setError('The two passwords do not match.');
      return;
    }
    setCargando(true);
    setError('');
    try {
      await postApiAuthResetPassword({ token, new_password: password });
      setHecha(true);
    } catch (err) {
      setError(traducirErrorApi(err, 'This reset link is invalid or already used.'));
    } finally {
      setCargando(false);
    }
  };

  if (hecha) {
    return (
      <MarcoPagina titulo="Password updated">
        <div className="tarjeta">
          <Aviso tono="ok">
            Your password is changed. For security, every activated device was signed out and has to be activated
            again from the plugin.
          </Aviso>
          <a className="btn-primario btn-enlace" href="/login">
            Sign in
          </a>
        </div>
      </MarcoPagina>
    );
  }

  return (
    <MarcoPagina titulo="Choose a new password">
      <form className="tarjeta" onSubmit={enviar}>
        <CampoFormulario
          nombre="new-password" etiqueta="New password"
          tipo="password"
          autoComplete="new-password"
          valor={password}
          alCambiar={setPassword}
          minimo={8}
          ayuda="At least 8 characters."
        />
        <CampoFormulario
          nombre="confirm-password" etiqueta="Repeat password"
          tipo="password"
          autoComplete="new-password"
          valor={repetida}
          alCambiar={setRepetida}
          minimo={8}
        />
        <button type="submit" className="btn-primario" disabled={cargando}>
          {cargando ? 'Saving…' : 'Set new password'}
        </button>
        {error && <Aviso tono="error">{error}</Aviso>}
      </form>
    </MarcoPagina>
  );
}
