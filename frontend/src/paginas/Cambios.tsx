import type { Ruta } from '../adapters/navegacion';
import { Aviso } from '../componentes/Aviso';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { useCambios } from '../hooks/useCambios';
import { useSesion } from '../hooks/useSesion';
import { useIdioma, useTextos } from '../hooks/useIdioma';

const TEXTOS = {
  en: { titulo: 'Changelog' },
  es: { titulo: 'Cambios' },
} as const;

/** `/changelog` (todos los plugins, en orden de publicación) y `/changelog?plugin=replica`. */
export function Cambios({ ruta }: { ruta: Ruta }) {
  const idioma = useIdioma();
  const t = useTextos(TEXTOS);
  const { usuario } = useSesion();
  const { plugin, historial, cargando, error } = useCambios(ruta.parametros.get('plugin'));

  return (
    <MarcoPagina titulo={t.titulo} usuario={usuario}>
      {plugin && <h2 className="seccion__titulo">{plugin.name}</h2>}
      {cargando && <Aviso>{t.cargandoVersiones}</Aviso>}
      {error && <Aviso tono="error">{error}</Aviso>}
      {!cargando && historial && historial.releases.length === 0 && <Aviso>{t.sinVersiones}</Aviso>}

      <div className="cambios">
        {historial?.releases.map((r) => (
          <article key={r.version} className="cambio">
            <header className="cambio__top">
              <h3 className="cambio__version">v{r.version}</h3>
              <span className="dato-suave">
                {r.channel} · {new Date(r.published_at).toLocaleDateString()}
              </span>
            </header>
            {/* El changelog llega en los dos idiomas: quien lee en español no debería abrir un plegable para
                enterarse; el otro idioma queda por debajo, sin molestar. */}
            <p className="cambio__texto">{idioma === 'es' ? r.changelog_es || r.changelog_en : r.changelog_en}</p>
            {idioma === 'en' && r.changelog_es && r.changelog_es !== r.changelog_en && (
              <details className="cambio__es">
                <summary>Español</summary>
                <p className="cambio__texto">{r.changelog_es}</p>
              </details>
            )}
          </article>
        ))}
      </div>
    </MarcoPagina>
  );
}
