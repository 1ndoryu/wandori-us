import type { ReactNode } from 'react';
import { ir } from '../adapters/navegacion';
import { postApiAuthLogout } from '../api/generated/cuentas/cuentas';
import type { Usuario } from '../api/generated/model';
import { olvidarSesion } from '../hooks/useSesion';
import { useTextos } from '../hooks/useIdioma';
import { ConmutadorIdioma } from './ConmutadorIdioma';
import { MenuMovil } from './MenuMovil';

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
  const t = useTextos({ en: {}, es: {} });
  const cerrarSesion = async () => {
    await postApiAuthLogout().catch(() => {});
    olvidarSesion();
    ir('/', true);
  };

  return (
    <div className="pagina">
      <header className="nav">
        <div className="nav__izq">
          <a className="logo" href="/" aria-label={t.volverAlInicio}>
            <span className="logo__marca" aria-hidden="true" />
            <span>WANDORI.US</span>
          </a>
          <a className="nav__link" href="/price">
            {t.precio}
          </a>
          <a className="nav__link" href="/downloads">
            {t.descargas}
          </a>
          <a className="nav__link" href="/account">
            {t.cuenta}
          </a>
        </div>
        <div className="nav__der">
          <ConmutadorIdioma />
          {usuario ? (
            <>
              <span className="nav__usuario">{usuario.email}</span>
              <button type="button" className="nav__login" onClick={cerrarSesion}>
                {t.salir}
              </button>
            </>
          ) : (
            <>
              <a className="nav__login" href="/login">
                {t.entrar}
              </a>
              <a className="nav__login" href="/register">
                {t.registrarse}
              </a>
            </>
          )}
        </div>

        <MenuMovil
          usuario={usuario ?? null}
          enlaces={[
            { href: '/price', texto: t.precio },
            { href: '/downloads', texto: t.descargas },
            { href: '/account', texto: t.cuenta },
          ]}
        />
      </header>

      <main className={`pagina__cuerpo${ancho === 'ancho' ? ' pagina__cuerpo--ancho' : ''}`}>
        <h1 className="pagina__titulo">{titulo}</h1>
        {children}
      </main>

      <footer className="pagina__pie">
        <span>WANDORI.US</span>
        <span className="pagina__pie-links">
          <a href="/downloads">{t.descargas}</a>
          <a href="/changelog">{t.cambios}</a>
          <a href="/legal/terms">{t.terminos}</a>
          <a href="/legal/privacy">{t.privacidad}</a>
          <a href="/legal/refunds">{t.reembolsos}</a>
        </span>
      </footer>
    </div>
  );
}
