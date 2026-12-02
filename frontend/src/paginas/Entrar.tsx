import { useState } from 'react';
import { destinoSeguro, ir, type Ruta } from '../adapters/navegacion';
import { postApiAuthLogin } from '../api/generated/cuentas/cuentas';
import { Aviso } from '../componentes/Aviso';
import { CampoFormulario } from '../componentes/CampoFormulario';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { traducirErrorApi } from '../mensajes';
import { useSesion, olvidarSesion } from '../hooks/useSesion';
import { useIdioma, useTextos } from '../hooks/useIdioma';

const TEXTOS = {
  en: {
    yaDentro: 'Already signed in',
    estasDentro: (email: string) => `You are signed in as ${email}.`,
    continuar: 'Continue',
    titulo: 'Sign in',
    entrar: 'Sign In',
    entrando: 'Signing in…',
    olvidaste: 'Forgot your password?',
    crear: 'Create an account',
  },
  es: {
    yaDentro: 'Ya tienes sesión',
    estasDentro: (email: string) => `Tienes la sesión abierta como ${email}.`,
    continuar: 'Continuar',
    titulo: 'Entrar',
    entrar: 'Entrar',
    entrando: 'Entrando…',
    olvidaste: '¿Olvidaste tu contraseña?',
    crear: 'Crear una cuenta',
  },
} as const;

export function Entrar({ ruta }: { ruta: Ruta }) {
  const idioma = useIdioma();
  const t = useTextos(TEXTOS);
  const { usuario, cargando: cargandoSesion } = useSesion();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const volver = destinoSeguro(ruta.parametros, '/account');

  // Ya hay sesión: entrar de nuevo no aporta nada y confunde (la cookie sigue viva).
  if (!cargandoSesion && usuario) {
    return (
      <MarcoPagina titulo={t.yaDentro} usuario={usuario}>
        <Aviso tono="ok">
          {t.estasDentro(usuario.email)} <a href={volver}>{t.continuar}</a>.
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
      setError(traducirErrorApi(err, idioma));
    } finally {
      setCargando(false);
    }
  };

  return (
    <MarcoPagina titulo={t.titulo}>
      <form className="tarjeta" onSubmit={enviar}>
        <CampoFormulario etiqueta={t.email} tipo="email" autoComplete="email" valor={email} alCambiar={setEmail} />
        <CampoFormulario
          etiqueta={t.clave}
          tipo="password"
          autoComplete="current-password"
          valor={password}
          alCambiar={setPassword}
        />
        <button type="submit" className="btn-primario" disabled={cargando}>
          {cargando ? t.entrando : t.entrar}
        </button>
        {error && <Aviso tono="error">{error}</Aviso>}
      </form>
      <div className="enlaces-pagina">
        <a href="/forgot">{t.olvidaste}</a>
        <a href={`/register?volver=${encodeURIComponent(volver)}`}>{t.crear}</a>
      </div>
    </MarcoPagina>
  );
}
