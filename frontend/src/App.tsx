import { useEffect } from 'react';
import { ir } from './adapters/navegacion';
import { MarcoPagina } from './componentes/MarcoPagina';
import { useRuta } from './hooks/useRuta';
import { Cuenta } from './paginas/Cuenta';
import { Descargas } from './paginas/Descargas';
import { Entrar } from './paginas/Entrar';
import { Portada } from './paginas/Portada';
import { Recuperar } from './paginas/Recuperar';
import { Registrar } from './paginas/Registrar';
import { Verificar } from './paginas/Verificar';
import { AutorizarPlugin } from './paginas/AutorizarPlugin';

/**
 * Router mínimo sobre History API. Sin dependencias: son siete rutas y el backend ya sirve `index.html` para
 * cualquier camino que no sea de la API. Se usa `<a href>` en los enlaces para que la ruta siga siendo copiable;
 * aquí se interceptan los clics internos para no recargar la SPA.
 */
export function App() {
  const ruta = useRuta();

  useEffect(() => {
    if (ruta.camino === '/') {
      document.title = 'SORFELD';
    } else {
      document.title = 'SORFELD // Account';
    }
    window.scrollTo(0, 0);
  }, [ruta.camino]);

  return (
    <InterceptarEnlaces>
      {contenido(ruta)}
    </InterceptarEnlaces>
  );
}

function contenido(ruta: ReturnType<typeof useRuta>) {
  switch (ruta.camino) {
    case '/':
      return <Portada />;
    case '/login':
      return <Entrar ruta={ruta} />;
    case '/register':
      return <Registrar ruta={ruta} />;
    case '/verify':
      return <Verificar ruta={ruta} />;
    case '/forgot':
    case '/reset':
      return <Recuperar ruta={ruta} />;
    case '/account':
      return <Cuenta />;
    case '/downloads':
      return <Descargas />;
    case '/auth/plugin':
      return <AutorizarPlugin ruta={ruta} />;
    default:
      return (
        <MarcoPagina titulo="Page not found">
          <p className="dato-suave">
            There is nothing at <code>{ruta.camino}</code>.
          </p>
          <a className="btn-primario btn-enlace" href="/">
            Back to SORFELD
          </a>
        </MarcoPagina>
      );
  }
}

/** Un clic en un enlace interno con modificadores (nueva pestaña, descarga) se deja al navegador. */
function InterceptarEnlaces({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const alClic = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest('a');
      if (!a || a.target || a.hasAttribute('download')) return;
      const href = a.getAttribute('href');
      if (!href || !href.startsWith('/') || href.startsWith('//')) return;
      e.preventDefault();
      ir(href);
    };
    document.addEventListener('click', alClic);
    return () => document.removeEventListener('click', alClic);
  }, []);

  return <>{children}</>;
}
