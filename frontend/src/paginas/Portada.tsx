import { ir } from '../adapters/navegacion';
import { MarcoNav } from '../componentes/MarcoNav';
import { CATALOGO, useLandingWandorius } from '../hooks/useLandingWandorius';
import { useIdioma, useTextos } from '../hooks/useIdioma';
import { useSesion } from '../hooks/useSesion';

const TEXTOS = {
  en: {
    sinWebgl: 'WebGL unavailable in this browser',
    precio: '$10 / mo · 14-day free trial, no card',
    selector: 'Instrument selector',
    anterior: 'Previous instrument',
    siguiente: 'Next instrument',
    descargar: 'Download',
  },
  es: {
    sinWebgl: 'Este navegador no tiene WebGL',
    precio: '10 USD/mes · prueba de 14 días, sin tarjeta',
    selector: 'Selector de instrumento',
    anterior: 'Instrumento anterior',
    siguiente: 'Instrumento siguiente',
    descargar: 'Descargar',
  },
} as const;

/** El rótulo va serigrafiado en la caja 3D en inglés; el pie del dock sí se puede leer en español. */
const PISTAS: Record<string, string> = {
  gramo: 'INSTRUMENTO GRANULAR · PULSA LAS TECLAS PARA SONAR',
  replica: 'SINTETIZADOR ADITIVO · PULSA LAS TECLAS PARA SONAR',
  pulso: 'MOTOR DE GROOVE RÍTMICO · PULSA PLAY',
  separador: 'SEPARACIÓN DE STEMS · PULSA PLAY',
};

/** Portada: la escena 3D ocupa la pantalla y la navegación lleva a las páginas reales. */
export function Portada() {
  const { canvasRef, escenaRef, estado, vstActual, pluginApi } = useLandingWandorius();
  const { usuario } = useSesion();
  const t = useTextos(TEXTOS);
  const idioma = useIdioma();

  return (
    <>
      {estado.errorWebGL ? (
        <div className="fallback-3d">
          <span>WANDORI.US // {vstActual.nombre}</span>
          <span>{t.sinWebgl}</span>
        </div>
      ) : (
        <canvas className="lienzo-3d" ref={canvasRef} />
      )}

      <MarcoNav usuario={usuario} />

      {/* La ficha de precio va en la portada, no escondida en un modal: el plan la exige visible. */}
      <a className="portada__precio" href="/price">
        {t.precio}
      </a>

      <div className="dock-wrap">
        <div className="dock" role="region" aria-label={t.selector}>
          <button
            type="button"
            className="dock__flecha"
            aria-label={t.anterior}
            onClick={() => escenaRef.current?.anterior()}
          >
            &#8249;
          </button>
          <div className="dock__centro">
            <span className="dock__nombre">{vstActual.nombre}</span>
            <span className="dock__indice">
              {String(estado.indice + 1).padStart(2, '0')}/{String(CATALOGO.length).padStart(2, '0')}
            </span>
          </div>
          <button type="button" className="dock__descargar" onClick={() => ir('/downloads')}>
            {t.descargar}
          </button>
          <button
            type="button"
            className="dock__flecha"
            aria-label={t.siguiente}
            onClick={() => escenaRef.current?.siguiente()}
          >
            &#8250;
          </button>
        </div>
        <span className="dock__pista">
          {idioma === 'es' ? (PISTAS[vstActual.slug] ?? vstActual.subtitulo) : vstActual.subtitulo}
          {pluginApi?.latest_version ? ` · V${pluginApi.latest_version}` : ''}
        </span>
      </div>
    </>
  );
}
