import { useEffect, useState } from 'react';
import { ir, salirA } from '../adapters/navegacion';
import { getApiPlugins, getApiReleasesLatest } from '../api/generated/catalogo/catalogo';
import type { Plugin, UltimaVersion } from '../api/generated/model';
import { Aviso } from '../componentes/Aviso';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { useSesion } from '../hooks/useSesion';
import { useIdioma, useTextos } from '../hooks/useIdioma';
import { traducirErrorApi } from '../mensajes';

interface Entrada {
  plugin: Plugin;
  version: UltimaVersion | null;
}

const TEXTOS = {
  en: {
    titulo: 'Downloads',
    soloVer: 'You can browse versions now. Signing in with a confirmed email is required to download.',
    sinNada: 'No instruments published yet.',
    pronto: 'coming soon',
    archivo: 'File',
    tamano: 'Size',
    descargar: (v: string) => `Download v${v}`,
    entrar: 'Sign in to download',
    noPublicado: 'The installer for this instrument is not published yet.',
    despues: 'After downloading',
    pasos: [
      'Run the installer. Windows may show “Windows protected your PC”: click More info, then Run anyway.',
      'Open the plugin in your DAW and choose Sign in with browser.',
      'The browser opens this site: sign in and approve the device. Your 14-day trial starts automatically.',
    ],
    hash: 'Check the SHA-256 before running the file: certutil -hashfile <file> SHA256 in a Command Prompt shows the same value as above.',
  },
  es: {
    titulo: 'Descargas',
    soloVer: 'Puedes ver las versiones. Para descargar hay que entrar con un correo confirmado.',
    sinNada: 'Todavía no hay instrumentos publicados.',
    pronto: 'próximamente',
    archivo: 'Archivo',
    tamano: 'Tamaño',
    descargar: (v: string) => `Descargar v${v}`,
    entrar: 'Entra para descargar',
    noPublicado: 'El instalador de este instrumento aún no está publicado.',
    despues: 'Después de descargar',
    pasos: [
      'Ejecuta el instalador. Windows puede enseñar “Windows protegió tu PC”: pulsa Más información y luego Ejecutar de todas formas.',
      'Abre el plugin en tu DAW y elige Entrar con el navegador.',
      'El navegador abre este sitio: entra y aprueba el equipo. La prueba de 14 días empieza sola.',
    ],
    hash: 'Comprueba el SHA-256 antes de ejecutar el archivo: certutil -hashfile <archivo> SHA256 en una ventana de comandos enseña el mismo valor que arriba.',
  },
} as const;

function tamano(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type RespuestaVersion = Awaited<ReturnType<typeof getApiReleasesLatest>>;

function mapearEntradas(
  visibles: Plugin[],
  versiones: (RespuestaVersion | null)[],
): Entrada[] {
  return visibles.map((plugin, i) => {
    const r = versiones[i];
    return { plugin, version: r && r.status === 200 ? r.data : null };
  });
}

/** Catálogo visible con su última versión; un 404 de versión se muestra como «próximamente». */
function useEntradas(idioma: ReturnType<typeof useIdioma>) {
  const [entradas, setEntradas] = useState<Entrada[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const res = await getApiPlugins();
        if (!vivo || res.status !== 200) return;
        const visibles = res.data.plugins.filter((p) => p.status !== 'hidden');
        const versiones = await Promise.all(
          visibles.map((p) => getApiReleasesLatest({ plugin: p.slug }).catch(() => null)),
        );
        if (!vivo) return;
        setEntradas(mapearEntradas(visibles, versiones));
      } catch (err) {
        if (vivo) setError(traducirErrorApi(err, idioma));
      } finally {
        if (vivo) setCargando(false);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [idioma]);

  return { entradas, cargando, error };
}

export function Descargas() {
  const idioma = useIdioma();
  const t = useTextos(TEXTOS);
  const { usuario } = useSesion();
  const { entradas, cargando, error } = useEntradas(idioma);

  const descargar = (version: UltimaVersion) => {
    if (!usuario) {
      ir(`/login?volver=${encodeURIComponent('/downloads')}`);
      return;
    }
    // El binario lo sirve el backend con la cookie de sesión: navegar a la URL es la descarga.
    salirA(`/api/downloads/${version.artifact.id}`);
  };

  return (
    <MarcoPagina titulo={t.titulo} usuario={usuario} ancho="ancho">
      {!usuario && <Aviso>{t.soloVer}</Aviso>}
      {error && <Aviso tono="error">{error}</Aviso>}
      {cargando && <Aviso>{t.cargandoVersiones}</Aviso>}

      {!cargando && entradas.length === 0 && !error && <Aviso>{t.sinNada}</Aviso>}

      <div className="descargas">
        {entradas.map(({ plugin, version }) => (
          <TarjetaDescarga
            key={plugin.slug}
            plugin={plugin}
            version={version}
            usuario={usuario !== null}
            alDescargar={descargar}
          />
        ))}
      </div>

      <section className="seccion">
        <h2 className="seccion__titulo">{t.despues}</h2>
        <ol className="pasos">
          {t.pasos.map((paso) => (
            <li key={paso}>{paso}</li>
          ))}
        </ol>
        <p className="nota-peq">{t.hash}</p>
      </section>
    </MarcoPagina>
  );
}

function TarjetaDescarga({
  plugin,
  version,
  usuario,
  alDescargar,
}: {
  plugin: Plugin;
  version: UltimaVersion | null;
  usuario: boolean;
  alDescargar: (version: UltimaVersion) => void;
}) {
  const idioma = useIdioma();
  const t = useTextos(TEXTOS);
  return (
    <article className="descarga">
      <header className="descarga__top">
        <h2 className="descarga__nombre">{plugin.name}</h2>
        <span className="dato-suave">{version ? `v${version.latest_version} · win-x64` : t.pronto}</span>
      </header>
      <p className="dato-suave">{idioma === 'es' ? plugin.tagline_es : plugin.tagline_en}</p>

      {version ? (
        <>
          <dl className="ficha">
            <dt>{t.archivo}</dt>
            <dd>{version.artifact.filename}</dd>
            <dt>{t.tamano}</dt>
            <dd>{tamano(version.artifact.size_bytes)}</dd>
            <dt>SHA-256</dt>
            <dd className="ficha__hash">{version.artifact.sha256}</dd>
          </dl>
          <button type="button" className="btn-primario" onClick={() => alDescargar(version)}>
            {usuario ? t.descargar(version.latest_version) : t.entrar}
          </button>
        </>
      ) : (
        <p className="dato-suave">{t.noPublicado}</p>
      )}
    </article>
  );
}
