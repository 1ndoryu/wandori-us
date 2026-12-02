import { useEffect, useState } from 'react';
import { escucharPop, rutaActual, type Ruta } from '../adapters/navegacion';

/** Ruta viva de la SPA: se recalcula con cada `ir` y con cada atrás/adelante del navegador. */
export function useRuta(): Ruta {
  const [ruta, setRuta] = useState<Ruta>(rutaActual);
  useEffect(() => escucharPop(() => setRuta(rutaActual())), []);
  return ruta;
}
