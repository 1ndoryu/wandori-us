import { ir } from '../adapters/navegacion';
import { postApiAuthLogout } from '../api/generated/cuentas/cuentas';
import type { Usuario } from '../api/generated/model';
import { olvidarSesion } from '../hooks/useSesion';
import { useTextos } from '../hooks/useIdioma';
import { ConmutadorIdioma } from './ConmutadorIdioma';
import { MenuMovil } from './MenuMovil';

/** Barra superior de la portada. En las páginas interiores la pinta `MarcoPagina`. */
export function MarcoNav({ usuario }: { usuario: Usuario | null }) {
  const t = useTextos({ en: {}, es: {} });
  const cerrarSesion = async () => {
    await postApiAuthLogout().catch(() => {});
    olvidarSesion();
    ir('/', true);
  };

  return (
    <header className="nav">
      <div className="nav__izq">
        <button type="button" className="logo" aria-label={t.volverAlInicio} onClick={() => ir('/')}>
          <span className="logo__marca" aria-hidden="true" />
          <span>WANDORI.US</span>
        </button>
        <a className="nav__link" href="/price">
          {t.precio}
        </a>
        <a className="nav__link" href="/downloads">
          {t.descargas}
        </a>
      </div>

      <div className="nav__der">
        <ConmutadorIdioma />
        {usuario ? (
          <>
            <a className="nav__usuario" href="/account">
              {usuario.email}
            </a>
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
              {t.empezarPrueba}
            </a>
          </>
        )}
      </div>

      <MenuMovil
        usuario={usuario}
        enlaces={[
          { href: '/price', texto: t.precio },
          { href: '/downloads', texto: t.descargas },
        ]}
      />
    </header>
  );
}
