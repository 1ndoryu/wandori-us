import { useState } from 'react';
import { destinoSeguro, ir, type Ruta } from '../adapters/navegacion';
import { postApiAuthLogin } from '../api/generated/cuentas/cuentas';
import { Aviso } from '../componentes/Aviso';
import { CampoFormulario } from '../componentes/CampoFormulario';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { traducirErrorApi } from '../mensajes';
import { useSesion, olvidarSesion } from '../hooks/useSesion';

export function Entrar({ ruta }: { ruta: Ruta }) {
  const { usuario, cargando: cargandoSesion } = useSesion();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const volver = destinoSeguro(ruta.parametros, '/account');

  // Ya hay sesión: entrar de nuevo no aporta nada y confunde (la cookie sigue viva).
  if (!cargandoSesion && usuario) {
    return (
      <MarcoPagina titulo="Already signed in" usuario={usuario}>
        <Aviso tono="ok">
          You are signed in as {usuario.email}. <a href={volver}>Continue</a>.
        </Aviso>
      </MarcoPagina>
    );
  }

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setCargando(true);
    setError('');
    try {
      await postApiAuthLogin({ email, password });
      olvidarSesion();
      ir(volver, true);
    } catch (err) {
      setError(traducirErrorApi(err));
    } finally {
      setCargando(false);
    }
  };

  return (
    <MarcoPagina titulo="Sign in">
      <form className="tarjeta" onSubmit={enviar}>
        <CampoFormulario
          etiqueta="Email"
          tipo="email"
          autoComplete="email"
          valor={email}
          alCambiar={setEmail}
        />
        <CampoFormulario
          etiqueta="Password"
          tipo="password"
          autoComplete="current-password"
          valor={password}
          alCambiar={setPassword}
        />
        <button type="submit" className="btn-primario" disabled={cargando}>
          {cargando ? 'Signing in…' : 'Sign In'}
        </button>
        {error && <Aviso tono="error">{error}</Aviso>}
      </form>
      <div className="enlaces-pagina">
        <a href="/forgot">Forgot your password?</a>
        <a href={`/register?volver=${encodeURIComponent(volver)}`}>Create an account</a>
      </div>
    </MarcoPagina>
  );
}
