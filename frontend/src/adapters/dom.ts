/**
 * Adapter de navegador/DOM para WANDORIUS.
 * [por que] Sentinel exige centralizar el acceso directo a `window` y `document` en un boundary
 * de plataforma (`adapters/dom.*`), manteniendo los componentes y hooks puros.
 */

export function esperarFuentes(): Promise<FontFaceSet> {
  return document.fonts.ready;
}

export function navegarA(url: string): void {
  window.location.href = url;
}

export function escucharVentana<K extends keyof WindowEventMap>(
  tipo: K,
  fn: (ev: WindowEventMap[K]) => void,
  opciones?: AddEventListenerOptions,
): () => void {
  window.addEventListener(tipo, fn, opciones);
  return () => window.removeEventListener(tipo, fn, opciones);
}
