import { useEffect, type ReactNode } from 'react';
import { ir } from '../adapters/navegacion';
import type { Usuario } from '../api/generated/model';
import { Aviso } from './Aviso';
import { useSesion } from '../hooks/useSesion';

interface GuardaProps {
  children: (usuario: Usuario) => ReactNode;
  camino: string;
}

/**
 * Páginas que exigen sesión. Sin sesión se manda a `/login?volver=…` conservando la ruta pedida; mientras
 * `/api/me` responde no se pinta nada que prometa algo que luego no hay.
 */
export function Guarda({ children, camino }: GuardaProps) {
  const { usuario, cargando } = useSesion();

  useEffect(() => {
    if (!cargando && !usuario) {
      ir(`/login?volver=${encodeURIComponent(camino)}`, true);
    }
  }, [cargando, usuario, camino]);

  if (cargando) return <Aviso>Loading your account…</Aviso>;
  if (!usuario) return <Aviso>Taking you to sign in…</Aviso>;
  return <>{children(usuario)}</>;
}
