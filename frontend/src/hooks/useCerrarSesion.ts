import { ir } from '../adapters/navegacion';
import { postApiAuthLogout } from '../api/generated/cuentas/cuentas';
import { olvidarSesion } from './useSesion';

/** Cierra la sesión en el servidor (sin bloquear si falla) y limpia el estado local. */
export function useCerrarSesion() {
  return async () => {
    try {
      await postApiAuthLogout();
    } catch (err) {
      console.warn('no se pudo cerrar la sesión en el servidor', err);
    }
    olvidarSesion();
    ir('/', true);
  };
}
