import { useEffect, useRef, useState } from 'react';
import { ir, type Ruta } from '../adapters/navegacion';
import { postApiAuthVerifyEmail } from '../api/generated/cuentas/cuentas';
import { Aviso } from '../componentes/Aviso';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { olvidarSesion } from '../hooks/useSesion';
import { traducirErrorApi } from '../mensajes';

/** Destino de los enlaces `/auth/verify?token=…` que manda el correo de registro. */
export function Verificar({ ruta }: { ruta: Ruta }) {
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
      setError('This link has no token. Copy the whole link from the email.');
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
        setError(traducirErrorApi(err, 'This link is invalid or already used.'));
      });
    return () => {
      vivo = false;
    };
  }, [token]);

  return (
    <MarcoPagina titulo="Confirm your email">
      <div className="tarjeta">
        {estado === 'cargando' && <Aviso>Confirming…</Aviso>}
        {estado === 'ok' && (
          <>
            <Aviso tono="ok">Your email is confirmed. You can now sign in and activate the plugin.</Aviso>
            <button type="button" className="btn-primario" onClick={() => ir(destinoLogin, true)}>
              {volver ? 'Continue' : 'Sign in'}
            </button>
          </>
        )}
        {estado === 'error' && (
          <>
            <Aviso tono="error">{error}</Aviso>
            <p className="nota-peq">
              Confirmation links expire after 24 hours. Register again with the same email to receive a new one.
            </p>
            <a className="btn-primario btn-enlace" href="/register">
              Send a new link
            </a>
            <button type="button" className="btn-secundario" onClick={() => ir(destinoLogin)}>
              Sign in anyway
            </button>
          </>
        )}
      </div>
    </MarcoPagina>
  );
}
