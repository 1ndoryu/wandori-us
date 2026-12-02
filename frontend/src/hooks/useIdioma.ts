import { useEffect, useMemo, useState } from 'react';
import {
  escucharIdioma,
  guardarIdioma,
  idiomaActual,
  marcarIdiomaEnDocumento,
  type Idioma,
} from '../adapters/idioma';
import { COMUNES, type Comunes } from '../i18n/comunes';

/** Idioma vigente, con repintado al cambiarlo desde el conmutador de la navegación. */
export function useIdioma(): Idioma {
  const [idioma, setIdioma] = useState(idiomaActual());
  useEffect(() => escucharIdioma(setIdioma), []);
  // El `index.html` estático dice `lang="en"`; al arrancar en español hay que corregirlo en el documento.
  useEffect(() => marcarIdiomaEnDocumento(idioma), [idioma]);
  return idioma;
}

/**
 * Las claves que ambos idiomas comparten, con el valor de cualquiera de los dos. Sin esto, fundir la unión
 * `P['en'] | P['es']` con `COMUNES` colapsaba a `never`.
 */
type TextosDe<P extends Record<Idioma, object>> = {
  [K in keyof P['en'] & keyof P['es']]: P['en'][K] | P['es'][K];
};

/**
 * Diccionario del idioma vigente. `COMUNES` es la base y cada página funde el suyo. Se memoiza porque los
 * efectos que dependen de él (`Verificar`) volverían a correr en cada render con un objeto nuevo.
 */
export function useTextos<P extends Record<Idioma, object>>(propios: P): TextosDe<P> & Comunes {
  const idioma = useIdioma();
  return useMemo(
    () => ({ ...COMUNES[idioma], ...propios[idioma] }) as TextosDe<P> & Comunes,
    [idioma, propios],
  );
}

export { guardarIdioma };
