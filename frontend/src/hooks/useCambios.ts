import { useEffect, useState } from 'react';
import { getApiPlugins, getApiPluginsSlugChangelog } from '../api/generated/catalogo/catalogo';
import type { Changelog, Plugin } from '../api/generated/model';
import { useIdioma } from './useIdioma';
import { traducirErrorApi } from '../mensajes';

/** Carga el catálogo y el historial del plugin pedido; sin `slug` enseña el primero del catálogo. */
export function useCambios(slug: string | null) {
  const idioma = useIdioma();
  const [plugin, setPlugin] = useState<Plugin | null>(null);
  const [historial, setHistorial] = useState<Changelog | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let vivo = true;
    setCargando(true);
    setError('');
    void (async () => {
      try {
        const res = await getApiPlugins();
        if (!vivo || res.status !== 200) return;
        const visibles = res.data.plugins.filter((p) => p.status !== 'hidden');
        // Sin `plugin` en la URL se muestra el primero del catálogo; así la página nunca queda vacía.
        const elegido = visibles.find((p) => p.slug === slug) ?? visibles[0] ?? null;
        if (!elegido) return;
        setPlugin(elegido);
        const cambios = await getApiPluginsSlugChangelog(elegido.slug);
        if (vivo && cambios.status === 200) setHistorial(cambios.data);
      } catch (err) {
        if (vivo) setError(traducirErrorApi(err, idioma));
      } finally {
        if (vivo) setCargando(false);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [slug, idioma]);

  return { plugin, historial, cargando, error };
}
