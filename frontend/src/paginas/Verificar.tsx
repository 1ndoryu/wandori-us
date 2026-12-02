import { useEffect, useRef, useState } from 'react';
import { ir, type Ruta } from '../adapters/navegacion';
import { postApiAuthVerifyEmail } from '../api/generated/cuentas/cuentas';
import { Aviso } from '../componentes/Aviso';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { olvidarSesion } from '../hooks/useSesion';
import { useIdioma, useTextos } from '../hooks/useIdioma';
import { traducirErrorApi } from '../mensajes';

const TEXTOS = {
  en: {
    titulo: 'Confirm your email',
    confirmando: 'Confirming…',
    ok: 'Your email is confirmed. You can now sign in and activate the plugin.',
    continuar: 'Continue',
    entrar: 'Sign in',
    sinToken: 'This link has no token. Copy the whole link from the email.',
    invalido: 'This link is invalid or already used.',
    caducan: 'Confirmation links expire after 24 hours. Register again with the same email to receive a new one.',
    nuevo: 'Send a new link',
    igual: 'Sign in anyway',
  },
  es: {
    titulo: 'Confirma tu correo',
    confirmando: 'Confirmando…',
    ok: 'Tu correo está confirmado. Ya puedes entrar y activar el plugin.',
    continuar: 'Continuar',
    entrar: 'Entrar',
    sinToken: 'Este enlace no trae token. Copia el enlace completo del correo.',
    invalido: 'Este enlace no es válido o ya se usó.',
    caducan: 'Los enlaces de confirmación caducan a las 24 horas. Regístrate otra vez con el mismo correo para recibir uno nuevo.',
    nuevo: 'Enviar un enlace nuevo',
    igual: 'Entrar de todas formas',
  },
} as const;

/** Destino de los enlaces `/auth/verify?token=…` que manda el correo de registro. */
export function Verificar({ ruta }: { ruta: Ruta }) {
  const idioma = useIdioma();
  const t = useTextos(TEXTOS);
  const token = ruta.parametros.get('token') ?? '';
  // Si el correo llegó desde `/auth/plugin`, al confirmar y entrar se vuelve directo a aprobar el equipo.
  const volver = ruta.parametros.get('volver');
  const destinoLogin = volver ? `/login?volver=${encodeURIComponent(volver)}` : '/login';
  const [estado, setEstado] = useState<'cargando' | 'ok' | 'error'>('cargando');
  const [error, setError] = useState('');
  // El POST consume el token: en StrictMode el efecto corre dos veces y el segundo intento recibiría
  // «token usado». La referencia se mantiene entre montajes del mismo componente.
  const yaEnviado = useRef(false);

  useEffect(() => {
    if (!token) {
      setEstado('error');
      setError(t.sinToken);
      return;
    }
    if (yaEnviado.current) return;
    yaEnviado.current = true;
    let vivo = true;
    postApiAuthVerifyEmail({ token })
      .then(() => {
        if (!vivo) return;
        olvidarSesion();
        setEstado('ok');
      })
      .catch((err) => {
        if (!vivo) return;
        setEstado('error');
        setError(traducirErrorApi(err, idioma, t.invalido));
      });
    return () => {
      vivo = false;
    };
  }, [token, idioma, t]);

  return (
    <MarcoPagina titulo={t.titulo}>
      <div className="tarjeta">
        {estado === 'cargando' && <Aviso>{t.confirmando}</Aviso>}
        {estado === 'ok' && (
          <>
            <Aviso tono="ok">{t.ok}</Aviso>
            <button type="button" className="btn-primario" onClick={() => ir(destinoLogin, true)}>
              {volver ? t.continuar : t.entrar}
            </button>
          </>
        )}
        {estado === 'error' && (
          <>
            <Aviso tono="error">{error}</Aviso>
            <p className="nota-peq">{t.caducan}</p>
            <a className="btn-primario btn-enlace" href="/register">
              {t.nuevo}
            </a>
            <button type="button" className="btn-secundario" onClick={() => ir(destinoLogin)}>
              {t.igual}
            </button>
          </>
        )}
      </div>
    </MarcoPagina>
  );
}
