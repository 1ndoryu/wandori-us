/**
 * Adapter de navegación para SORFELD.
 * [por que] Sentinel centraliza aquí el acceso a `window.history`/`window.location`: las páginas y los
 * componentes piden `ir` o leen `rutaActual`, nunca tocan el historial por su cuenta.
 */

export interface Ruta {
  camino: string;
  parametros: URLSearchParams;
}

export function rutaActual(): Ruta {
  return { camino: window.location.pathname, parametros: new URLSearchParams(window.location.search) };
}

/** Cambia de ruta sin recargar. `reemplazar` sustituye la entrada actual (p. ej. tras un login). */
export function ir(camino: string, reemplazar = false): void {
  if (reemplazar) {
    window.history.replaceState(null, '', camino);
  } else {
    window.history.pushState(null, '', camino);
  }
  // `pushState` no dispara `popstate`: se emite uno para que los hooks de ruta se enteren.
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function escucharPop(fn: () => void): () => void {
  window.addEventListener('popstate', fn);
  return () => window.removeEventListener('popstate', fn);
}

/** Abre una URL fuera de la SPA (Stripe Checkout, portal o descarga de un binario). */
export function salirA(url: string): void {
  window.location.assign(url);
}

/**
 * Destino al que volver tras entrar. Solo se aceptan rutas internas: un `?volver=` con `//otro.sitio`
 * se descarta para no convertir el login en un redirector abierto.
 */
export function destinoSeguro(parametros: URLSearchParams, porDefecto = '/account'): string {
  const volver = parametros.get('volver');
  return volver && volver.startsWith('/') && !volver.startsWith('//') ? volver : porDefecto;
}
