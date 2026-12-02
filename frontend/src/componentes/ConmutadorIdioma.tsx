import { guardarIdioma } from '../hooks/useIdioma';
import { useIdioma } from '../hooks/useIdioma';

/** Dos letras en la navegación: el idioma no necesita más que un botón que alterna. */
export function ConmutadorIdioma() {
  const idioma = useIdioma();
  const otro = idioma === 'es' ? 'en' : 'es';
  return (
    <button
      type="button"
      className="nav__link nav__idioma"
      onClick={() => guardarIdioma(otro)}
      aria-label={idioma === 'es' ? 'Switch to English' : 'Cambiar a español'}
      lang={otro}
    >
      {otro.toUpperCase()}
    </button>
  );
}
