import { ir } from '../adapters/navegacion';
import { postApiAuthLogout } from '../api/generated/cuentas/cuentas';
import type { Usuario } from '../api/generated/model';
import { olvidarSesion } from '../hooks/useSesion';

/** Barra superior de la portada. En las páginas interiores la pinta `MarcoPagina`. */
export function MarcoNav({ usuario }: { usuario: Usuario | null }) {
  const cerrarSesion = async () => {
    await postApiAuthLogout().catch(() => {});
    olvidarSesion();
    ir('/', true);
  };

  return (
    <header className="nav">
      <div className="nav__izq">
        <button type="button" className="logo" aria-label="Sorfeld home" onClick={() => ir('/')}>
          <span className="logo__marca" aria-hidden="true" />
          <span>SORFELD</span>
        </button>
        <a className="nav__link" href="/price">
          Price
        </a>
        <a className="nav__link" href="/downloads">
          Downloads
        </a>
      </div>

      <div className="nav__der">
        {usuario ? (
          <>
            <a className="nav__usuario" href="/account">
              {usuario.email}
            </a>
            <button type="button" className="nav__login" onClick={cerrarSesion}>
              Logout
            </button>
          </>
        ) : (
          <>
            <a className="nav__login" href="/login">
              Login
            </a>
            <a className="nav__login" href="/register">
              Start trial
            </a>
          </>
        )}
      </div>
    </header>
  );
}
