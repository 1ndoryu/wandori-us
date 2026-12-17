/**
 * Adapter DOM/Window para la escena WebGL 3D.
 * Centraliza `document` y `window` fuera de `escena3d/`.
 */

export function crearCanvas2d(ancho, alto) {
  const cv = document.createElement('canvas');
  cv.width = ancho;
  cv.height = alto;
  return cv;
}

export function dprSeguro(max = 1.25) {
  return Math.min(window.devicePixelRatio || 1, max);
}

export function medidasVentana() {
  return {
    ancho: window.innerWidth,
    alto: window.innerHeight,
    aspecto: window.innerWidth / Math.max(1, window.innerHeight),
  };
}

export function pestanaOculta() {
  return document.hidden;
}

export function fijarFondoDocumento(color) {
  // El color entra como token CSS; la hoja de estilos decide dónde se aplica.
  if (document.body) document.body.style.setProperty('--fondo-escena', color);
}

export function suscribirVentana(tipo, fn, opciones) {
  window.addEventListener(tipo, fn, opciones);
  return () => window.removeEventListener(tipo, fn, opciones);
}
