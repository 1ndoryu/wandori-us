import { useEffect, useState } from 'react';
import { ir, salirA } from '../adapters/navegacion';
import { getApiPlugins, getApiReleasesLatest } from '../api/generated/catalogo/catalogo';
import type { Plugin, UltimaVersion } from '../api/generated/model';
import { Aviso } from '../componentes/Aviso';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { useSesion } from '../hooks/useSesion';
import { traducirErrorApi } from '../mensajes';

interface Entrada {
  plugin: Plugin;
  version: UltimaVersion | null;
}

function tamano(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function Descargas() {
  const { usuario } = useSesion();
  const [entradas, setEntradas] = useState<Entrada[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let vivo = true;
    getApiPlugins()
      .then(async (res) => {
        if (!vivo || res.status !== 200) return;
        const visibles = res.data.plugins.filter((p) => p.status !== 'hidden');
        // `releases/latest` devuelve 404 mientras un plugin no tenga versión publicada: no es un error de la página.
        const versiones = await Promise.all(
          visibles.map((p) => getApiReleasesLatest({ plugin: p.slug }).catch(() => null)),
        );
        if (!vivo) return;
        setEntradas(
          visibles.map((plugin, i) => {
            const r = versiones[i];
            return { plugin, version: r && r.status === 200 ? r.data : null };
          }),
        );
      })
      .catch((err) => vivo && setError(traducirErrorApi(err)))
      .finally(() => vivo && setCargando(false));
    return () => {
      vivo = false;
    };
  }, []);

  const descargar = (version: UltimaVersion) => {
    if (!usuario) {
      ir(`/login?volver=${encodeURIComponent('/downloads')}`);
      return;
    }
    // El binario lo sirve el backend con la cookie de sesión: navegar a la URL es la descarga.
    salirA(`/api/downloads/${version.artifact.id}`);
  };

  return (
    <MarcoPagina titulo="Downloads" usuario={usuario} ancho="ancho">
      {!usuario && (
        <Aviso>
          You can browse versions now. Signing in with a confirmed email is required to download.
        </Aviso>
      )}
      {error && <Aviso tono="error">{error}</Aviso>}
      {cargando && <Aviso>Loading releases…</Aviso>}

      {!cargando && entradas.length === 0 && !error && (
        <Aviso>No instruments published yet.</Aviso>
      )}

      <div className="descargas">
        {entradas.map(({ plugin, version }) => (
          <article key={plugin.slug} className="descarga">
            <header className="descarga__top">
              <h2 className="descarga__nombre">{plugin.name}</h2>
              <span className="dato-suave">{version ? `v${version.latest_version} · win-x64` : 'coming soon'}</span>
            </header>
            <p className="dato-suave">{plugin.tagline_es}</p>

            {version ? (
              <>
                <dl className="ficha">
                  <dt>File</dt>
                  <dd>{version.artifact.filename}</dd>
                  <dt>Size</dt>
                  <dd>{tamano(version.artifact.size_bytes)}</dd>
                  <dt>SHA-256</dt>
                  <dd className="ficha__hash">{version.artifact.sha256}</dd>
                </dl>
                <button type="button" className="btn-primario" onClick={() => descargar(version)}>
                  {usuario ? `Download v${version.latest_version}` : 'Sign in to download'}
                </button>
              </>
            ) : (
              <p className="dato-suave">The installer for this instrument is not published yet.</p>
            )}
          </article>
        ))}
      </div>

      <section className="seccion">
        <h2 className="seccion__titulo">After downloading</h2>
        <ol className="pasos">
          <li>Run the installer. Windows may show <b>“Windows protected your PC”</b>: click <b>More info</b>, then <b>Run anyway</b>.</li>
          <li>Open the plugin in your DAW and choose <b>Sign in with browser</b>.</li>
          <li>The browser opens this site: sign in and approve the device. Your 14-day trial starts automatically.</li>
        </ol>
        <p className="nota-peq">
          Check the SHA-256 before running the file:{' '}
          <code>certutil -hashfile &lt;file&gt; SHA256</code> in a Command Prompt shows the same value as above.
        </p>
      </section>
    </MarcoPagina>
  );
}
