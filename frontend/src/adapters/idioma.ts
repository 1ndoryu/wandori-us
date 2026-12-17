/** Idioma de la interfaz. Se guarda en el navegador y arranca en el del sistema. */
export type Idioma = 'en' | 'es';

const CLAVE = 'wandorius-idioma';

// `localStorage` lanza en modo privado de algunos navegadores: sin almacén, el idioma dura la sesión.
function almacen(): Storage | null {
  try {
    return window.localStorage;
  } catch (err) {
    console.warn('localStorage no disponible; el idioma dura la sesión', err);
    return null;
  }
}

function idiomaInicial(): Idioma {
  const guardado = almacen()?.getItem(CLAVE);
  if (guardado === 'en' || guardado === 'es') return guardado;
  return window.navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';
}

let actual: Idioma = idiomaInicial();
const oyentes = new Set<(idioma: Idioma) => void>();

/** `<html lang>`: el lector de pantalla y la revisión ortográfica del navegador lo usan. */
export function marcarIdiomaEnDocumento(idioma: Idioma): void {
  document.documentElement.lang = idioma;
}

export function idiomaActual(): Idioma {
  return actual;
}

export function guardarIdioma(idioma: Idioma): void {
  actual = idioma;
  almacen()?.setItem(CLAVE, idioma);
  marcarIdiomaEnDocumento(idioma);
  oyentes.forEach((fn) => fn(idioma));
}

/** Suscripción para que las páginas se repinten al conmutar; devuelve la baja. */
export function escucharIdioma(fn: (idioma: Idioma) => void): () => void {
  oyentes.add(fn);
  return () => {
    oyentes.delete(fn);
  };
}
