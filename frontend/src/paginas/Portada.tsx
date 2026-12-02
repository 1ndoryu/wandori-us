import { ir } from '../adapters/navegacion';
import { MarcoNav } from '../componentes/MarcoNav';
import { CATALOGO, useLandingSorfeld } from '../hooks/useLandingSorfeld';
import { useSesion } from '../hooks/useSesion';

/** Portada: la escena 3D ocupa la pantalla y la navegación lleva a las páginas reales. */
export function Portada() {
  const { canvasRef, escenaRef, estado, vstActual, pluginApi } = useLandingSorfeld();
  const { usuario } = useSesion();

  return (
    <>
      {estado.errorWebGL ? (
        <div className="fallback-3d">
          <span>SORFELD // {vstActual.nombre}</span>
          <span>WebGL unavailable in this browser</span>
        </div>
      ) : (
        <canvas className="lienzo-3d" ref={canvasRef} />
      )}

      <MarcoNav usuario={usuario} />

      {/* La ficha de precio va en la portada, no escondida en un modal: el plan la exige visible. */}
      <a className="portada__precio" href="/price">
        $10 / mo · 14-day free trial, no card
      </a>

      <div className="dock-wrap">
        <div className="dock" role="region" aria-label="Instrument selector">
          <button
            type="button"
            className="dock__flecha"
            aria-label="Previous instrument"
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
            Download
          </button>
          <button
            type="button"
            className="dock__flecha"
            aria-label="Next instrument"
            onClick={() => escenaRef.current?.siguiente()}
          >
            &#8250;
          </button>
        </div>
        <span className="dock__pista">
          {vstActual.subtitulo}
          {pluginApi?.latest_version ? ` · V${pluginApi.latest_version}` : ''}
        </span>
      </div>
    </>
  );
}
