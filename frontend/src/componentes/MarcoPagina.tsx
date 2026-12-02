import type { ReactNode } from 'react';
import { ir } from '../adapters/navegacion';
import { postApiAuthLogout } from '../api/generated/cuentas/cuentas';
import type { Usuario } from '../api/generated/model';
import { olvidarSesion } from '../hooks/useSesion';

interface MarcoPaginaProps {
  titulo: string;
  usuario?: Usuario | null;
  ancho?: 'normal' | 'ancho';
  children: ReactNode;
}

/**
 * Cabecera común de las páginas interiores. La landing tiene su propia escena 3D y su navegación;
 * estas páginas son documentos planos con scroll, así que llevan su propio encabezado.
 */
export function MarcoPagina({ titulo, usuario, ancho = 'normal', children }: MarcoPaginaProps) {
  const cerrarSesion = async () => {
    await postApiAuthLogout().catch(() => {});
    olvidarSesion();
    ir('/', true);
  };

  return (
    <div className="pagina">
      <header className="nav">
        <div className="nav__izq">
          <a className="logo" href="/" aria-label="Sorfeld home">
            <span className="logo__marca" aria-hidden="true" />
            <span>SORFELD</span>
          </a>
          <a className="nav__link" href="/price">
            Price
          </a>
          <a className="nav__link" href="/downloads">
            Downloads
          </a>
          <a className="nav__link" href="/account">
            Account
          </a>
        </div>
        <div className="nav__der">
          {usuario ? (
            <>
              <span className="nav__usuario">{usuario.email}</span>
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
                Create Account
              </a>
            </>
          )}
        </div>
      </header>

      <main className={`pagina__cuerpo${ancho === 'ancho' ? ' pagina__cuerpo--ancho' : ''}`}>
        <h1 className="pagina__titulo">{titulo}</h1>
        {children}
      </main>

      <footer className="pagina__pie">
        <span>SORFELD</span>
        <span className="pagina__pie-links">
          <a href="/downloads">Downloads</a>
          <a href="/changelog">Changelog</a>
          <a href="/legal/terms">Terms</a>
          <a href="/legal/privacy">Privacy</a>
          <a href="/legal/refunds">Refunds</a>
        </span>
      </footer>
    </div>
  );
}
