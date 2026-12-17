import { useState } from 'react';
import { ir, type Ruta } from '../adapters/navegacion';
import { postApiAuthRegister } from '../api/generated/cuentas/cuentas';
import { Aviso } from '../componentes/Aviso';
import { CampoFormulario } from '../componentes/CampoFormulario';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { traducirErrorApi } from '../mensajes';
import { useIdioma, useTextos } from '../hooks/useIdioma';

const TEXTOS = {
  en: {
    titulo: 'Create account',
    correoEnviado: 'Check your email',
    enviado: (email: string) =>
      `We sent a confirmation link to ${email}. Open it to activate your account and start the 14-day trial.`,
    validez: 'The link is valid for 24 hours. If it does not arrive, check the spam folder or register again.',
    irEntrar: 'Go to sign in',
    crear: 'Create Account',
    creando: 'Creating…',
    yaTengo: 'I already have an account',
    nota: 'Creating an account starts a 14-day free trial on the first device you activate. No credit card required.',
  },
  es: {
    titulo: 'Crear cuenta',
    correoEnviado: 'Revisa tu correo',
    enviado: (email: string) =>
      `Enviamos un enlace de confirmación a ${email}. Ábrelo para activar tu cuenta y empezar la prueba de 14 días.`,
    validez: 'El enlace vale 24 horas. Si no llega, mira en la carpeta de spam o vuelve a registrarte.',
    irEntrar: 'Ir a entrar',
    crear: 'Crear cuenta',
    creando: 'Creando…',
    yaTengo: 'Ya tengo una cuenta',
    nota: 'Crear una cuenta inicia una prueba gratuita de 14 días en el primer equipo que actives. Sin tarjeta.',
  },
} as const;

export function Registrar({ ruta }: { ruta: Ruta }) {
  const t = useTextos(TEXTOS);
  const [creada, setCreada] = useState<string | null>(null);
  const volver = ruta.parametros.get('volver');
  if (creada !== null) {
    return (
      <MarcoPagina titulo={t.correoEnviado}>
        <div className="tarjeta">
          <Aviso tono="ok">{t.enviado(creada)}</Aviso>
          <p className="nota-peq">{t.validez}</p>
          <a className="btn-primario btn-enlace" href={volver ? `/login?volver=${encodeURIComponent(volver)}` : '/login'}>
            {t.irEntrar}
          </a>
        </div>
      </MarcoPagina>
    );
  }
  return <FormularioRegistro volver={volver} alCrear={setCreada} />;
}

function FormularioRegistro({ volver, alCrear }: { volver: string | null; alCrear: (email: string) => void }) {
  const idioma = useIdioma();
  const t = useTextos(TEXTOS);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [repetida, setRepetida] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  // Tras crear la cuenta se vuelve al destino original (p. ej. `/auth/plugin`), pero hay que verificar antes.
  // El backend mete ese destino en el enlace del correo; aquí solo se muestra.
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== repetida) {
      setError(t.clavesDistintas);
      return;
    }
    setCargando(true);
    setError('');
    try {
      await postApiAuthRegister({ email, password, locale: idioma, volver: volver ?? undefined });
      alCrear(email);
    } catch (err) {
      setError(traducirErrorApi(err, idioma, t.errorConexion));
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
          autoComplete="new-password"
          valor={password}
          alCambiar={setPassword}
          minimo={8}
          ayuda={t.alMenos8}
        />
        <CampoFormulario
          nombre="confirm-password"
          etiqueta={t.repetirClave}
          tipo="password"
          autoComplete="new-password"
          valor={repetida}
          alCambiar={setRepetida}
          minimo={8}
        />
        <button type="submit" className="btn-primario" disabled={cargando}>
          {cargando ? t.creando : t.crear}
        </button>
        {error && <Aviso tono="error">{error}</Aviso>}
        <p className="nota-peq">{t.nota}</p>
      </form>
      <div className="enlaces-pagina">
        <button
          type="button"
          className="enlace-boton"
          onClick={() => ir(volver ? `/login?volver=${encodeURIComponent(volver)}` : '/login')}
        >
          {t.yaTengo}
        </button>
      </div>
    </MarcoPagina>
  );
}
