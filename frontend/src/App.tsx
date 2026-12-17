import { useEffect } from 'react';
import { alPrincipio, fijarTitulo, interceptarEnlaces } from './adapters/navegacion';
import { useRuta } from './hooks/useRuta';
import { useIdioma, useTextos } from './hooks/useIdioma';
import { TITULOS, contenido } from './paginas/Rutas';

/**
 * Router mínimo sobre History API. Sin dependencias: son siete rutas y el backend ya sirve `index.html` para
 * cualquier camino que no sea de la API. Se usa `<a href>` en los enlaces para que la ruta siga siendo copiable;
 * aquí se interceptan los clics internos para no recargar la SPA.
 */
export function App() {
  const ruta = useRuta();
  const idioma = useIdioma();
  const t = useTextos({ en: {}, es: {} });

  useEffect(() => {
    // El título de la pestaña sigue al idioma: en una SPA que comparte `index.html`, si no se fija aquí todas
    // las páginas interiores lucen lo mismo en el historial, y al conmutar se quedaría en el idioma anterior.
    fijarTitulo(TITULOS[ruta.camino]?.[idioma] ?? `WANDORIUS // ${t.noEncontrada}`);
    alPrincipio();
  }, [ruta.camino, idioma, t.noEncontrada]);

  return <InterceptarEnlaces>{contenido(ruta, t)}</InterceptarEnlaces>;
}

function InterceptarEnlaces({ children }: { children: React.ReactNode }) {
  useEffect(() => interceptarEnlaces(), []);
  return <>{children}</>;
}
