import { useEffect, useState } from 'react';
import { postApiAuthLogout } from '../api/generated/cuentas/cuentas';
import type { Usuario } from '../api/generated/model';
import { ir } from '../adapters/navegacion';
import { olvidarSesion } from '../hooks/useSesion';
import { useTextos } from '../hooks/useIdioma';
import { ConmutadorIdioma } from './ConmutadorIdioma';

export interface EnlaceMenu {
  href: string;
  texto: string;
}

/**
 * Menú de móvil: en 375 px la barra no cabe, así que los enlaces viven tras una hamburguesa.
 * Solo se pinta en pantallas estrechas (lo decide el CSS); en escritorio manda la barra de siempre.
 */
export function MenuMovil({ enlaces, usuario }: { enlaces: EnlaceMenu[]; usuario: Usuario | null }) {
  const t = useTextos({ en: {}, es: {} });
  const [abierto, setAbierto] = useState(false);

  const cerrarSesion = async () => {
    await postApiAuthLogout().catch(() => {});
    olvidarSesion();
    ir('/', true);
  };

  // El panel tapa contenido desplazable: con Escape se cierra sin tener que acertar en el botón.
  useEffect(() => {
    if (!abierto) return;
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAbierto(false);
    };
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, [abierto]);

  return (
    <>
      <button
        type="button"
        className="nav__hamburguesa"
        aria-label={t.menu}
        aria-expanded={abierto}
        aria-controls="nav-panel"
        onClick={() => setAbierto((v) => !v)}
      >
        <span className="nav__hamburguesa-barras" aria-hidden="true" />
      </button>

      <div className="nav__panel" id="nav-panel" data-abierto={abierto}>
        {enlaces.map((e) => (
          <a key={e.href} className="nav__panel-link" href={e.href} onClick={() => setAbierto(false)}>
            {e.texto}
          </a>
        ))}
        <div className="nav__panel-pie">
          <ConmutadorIdioma />
          {usuario ? (
            <>
              <a className="nav__panel-link" href="/account">
                {usuario.email}
              </a>
              <button type="button" className="nav__panel-link" onClick={cerrarSesion}>
                {t.salir}
              </button>
            </>
          ) : (
            <>
              <a className="nav__panel-link" href="/login">
                {t.entrar}
              </a>
              <a className="nav__panel-link nav__panel-link--destacado" href="/register">
                {t.registrarse}
              </a>
            </>
          )}
        </div>
      </div>
    </>
  );
}
