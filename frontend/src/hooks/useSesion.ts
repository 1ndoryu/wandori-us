import { useEffect, useState } from 'react';
import { getApiMe } from '../api/generated/cuentas/cuentas';
import type { Usuario } from '../api/generated/model';

/**
 * Sesión compartida por las páginas. Una sola lectura de `/api/me` por carga: las páginas que la necesitan
 * esperan a la misma promesa en vez de pedirla cada una.
 */
let enCurso: Promise<Usuario | null> | null = null;

export function cargarSesion(): Promise<Usuario | null> {
  enCurso ??= getApiMe()
    .then((res) => (res.status === 200 ? res.data.user : null))
    .catch(() => null);
  return enCurso;
}

/** Fuerza a releer `/api/me` (tras entrar o salir). */
export function olvidarSesion(): void {
  enCurso = null;
}

export function useSesion(): { usuario: Usuario | null; cargando: boolean } {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let vivo = true;
    cargarSesion()
      .then((u) => vivo && setUsuario(u))
      .finally(() => vivo && setCargando(false));
    return () => {
      vivo = false;
    };
  }, []);

  return { usuario, cargando };
}
