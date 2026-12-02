import { useEffect } from 'react';
import { alPrincipio, fijarTitulo, interceptarEnlaces } from './adapters/navegacion';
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
import { Cambios } from './paginas/Cambios';
import { Legal } from './paginas/Legal';
import { Precio } from './paginas/Precio';

/**
 * Router mínimo sobre History API. Sin dependencias: son siete rutas y el backend ya sirve `index.html` para
 * cualquier camino que no sea de la API. Se usa `<a href>` en los enlaces para que la ruta siga siendo copiable;
 * aquí se interceptan los clics internos para no recargar la SPA.
 */
// Título de la pestaña por ruta: en una SPA que comparte `index.html`, si no se fija aquí todas las
// páginas interiores lucen «Account» en el historial y en las pestañas.
const TITULOS: Record<string, string> = {
  '/': 'SORFELD — Audio Instruments',
  '/price': 'SORFELD // Price',
  '/downloads': 'SORFELD // Downloads',
  '/account': 'SORFELD // Account',
  '/changelog': 'SORFELD // Changelog',
  '/login': 'SORFELD // Sign in',
  '/register': 'SORFELD // Create account',
  '/verify': 'SORFELD // Confirm email',
  '/auth/verify': 'SORFELD // Confirm email',
  '/forgot': 'SORFELD // Reset password',
  '/reset': 'SORFELD // Reset password',
  '/auth/reset': 'SORFELD // Reset password',
  '/reset-password': 'SORFELD // Reset password',
  '/auth/plugin': 'SORFELD // Activate device',
  '/legal/terms': 'SORFELD // Terms',
  '/legal/eula': 'SORFELD // Terms',
  '/legal/privacy': 'SORFELD // Privacy',
  '/legal/refunds': 'SORFELD // Refunds',
};

export function App() {
  const ruta = useRuta();

  useEffect(() => {
    fijarTitulo(TITULOS[ruta.camino] ?? 'SORFELD // Not found');
    alPrincipio();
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
    // El backend manda los enlaces del correo con `/auth/...` (src/rutas/auth.rs); los alias cortos se
    // mantienen porque hay enlaces ya enviados con ellos.
    case '/verify':
    case '/auth/verify':
      return <Verificar ruta={ruta} />;
    case '/forgot':
    case '/reset':
    case '/auth/reset':
    case '/reset-password':
      return <Recuperar ruta={ruta} />;
    case '/account':
      return <Cuenta />;
    case '/price':
      return <Precio />;
    case '/downloads':
      return <Descargas />;
    case '/auth/plugin':
      return <AutorizarPlugin ruta={ruta} />;
    case '/changelog':
      return <Cambios ruta={ruta} />;
    case '/legal/terms':
    case '/legal/eula':
    case '/legal/privacy':
    case '/legal/refunds':
      return <Legal ruta={ruta} />;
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

function InterceptarEnlaces({ children }: { children: React.ReactNode }) {
  useEffect(() => interceptarEnlaces(), []);
  return <>{children}</>;
}
