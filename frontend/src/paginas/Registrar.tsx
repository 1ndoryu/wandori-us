import { useState } from 'react';
import { ir, type Ruta } from '../adapters/navegacion';
import { postApiAuthRegister } from '../api/generated/cuentas/cuentas';
import { Aviso } from '../componentes/Aviso';
import { CampoFormulario } from '../componentes/CampoFormulario';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { traducirErrorApi } from '../mensajes';

export function Registrar({ ruta }: { ruta: Ruta }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [repetida, setRepetida] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [creada, setCreada] = useState(false);

  // Tras crear la cuenta se vuelve al destino original (p. ej. `/auth/plugin`), pero hay que verificar antes.
  // El backend mete ese destino en el enlace del correo; aquí solo se muestra.
  const volver = ruta.parametros.get('volver');

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== repetida) {
      setError('The two passwords do not match.');
      return;
    }
    setCargando(true);
    setError('');
    try {
      await postApiAuthRegister({ email, password, locale: 'en', volver: volver ?? undefined });
      setCreada(true);
    } catch (err) {
      setError(traducirErrorApi(err, 'Connection error. Try again.'));
    } finally {
      setCargando(false);
    }
  };

  if (creada) {
    return (
      <MarcoPagina titulo="Check your email">
        <div className="tarjeta">
          <Aviso tono="ok">
            We sent a confirmation link to <b>{email}</b>. Open it to activate your account and start the 14-day
            trial.
          </Aviso>
          <p className="nota-peq">
            The link is valid for 24 hours. If it does not arrive, check the spam folder or register again.
          </p>
          <a className="btn-primario btn-enlace" href={volver ? `/login?volver=${encodeURIComponent(volver)}` : '/login'}>
            Go to sign in
          </a>
        </div>
      </MarcoPagina>
    );
  }

  return (
    <MarcoPagina titulo="Create account">
      <form className="tarjeta" onSubmit={enviar}>
        <CampoFormulario etiqueta="Email" tipo="email" autoComplete="email" valor={email} alCambiar={setEmail} />
        <CampoFormulario
          etiqueta="Password"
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
          {cargando ? 'Creating…' : 'Create Account'}
        </button>
        {error && <Aviso tono="error">{error}</Aviso>}
        <p className="nota-peq">
          Creating an account starts a 14-day free trial on the first device you activate. No credit card
          required.
        </p>
      </form>
      <div className="enlaces-pagina">
        <button type="button" className="enlace-boton" onClick={() => ir(volver ? `/login?volver=${encodeURIComponent(volver)}` : '/login')}>
          I already have an account
        </button>
      </div>
    </MarcoPagina>
  );
}
