import { useEffect } from 'react';
import { alPrincipio, fijarTitulo, interceptarEnlaces } from './adapters/navegacion';
import { MarcoPagina } from './componentes/MarcoPagina';
import { useRuta } from './hooks/useRuta';
import type { Idioma } from './adapters/idioma';
import { Cuenta } from './paginas/Cuenta';
import { Descargas } from './paginas/Descargas';
import { Entrar } from './paginas/Entrar';
import { Portada } from './paginas/Portada';
import { useIdioma, useTextos } from './hooks/useIdioma';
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
const TITULOS: Record<string, Record<Idioma, string>> = {
  '/': { en: 'WANDORIUS — Audio Instruments', es: 'WANDORIUS — Instrumentos de audio' },
  '/price': { en: 'WANDORIUS // Price', es: 'WANDORIUS // Precio' },
  '/downloads': { en: 'WANDORIUS // Downloads', es: 'WANDORIUS // Descargas' },
  '/account': { en: 'WANDORIUS // Account', es: 'WANDORIUS // Cuenta' },
  '/changelog': { en: 'WANDORIUS // Changelog', es: 'WANDORIUS // Cambios' },
  '/login': { en: 'WANDORIUS // Sign in', es: 'WANDORIUS // Entrar' },
  '/register': { en: 'WANDORIUS // Create account', es: 'WANDORIUS // Crear cuenta' },
  '/verify': { en: 'WANDORIUS // Confirm email', es: 'WANDORIUS // Confirmar correo' },
  '/auth/verify': { en: 'WANDORIUS // Confirm email', es: 'WANDORIUS // Confirmar correo' },
  '/forgot': { en: 'WANDORIUS // Reset password', es: 'WANDORIUS // Restablecer contraseña' },
  '/reset': { en: 'WANDORIUS // Reset password', es: 'WANDORIUS // Restablecer contraseña' },
  '/auth/reset': { en: 'WANDORIUS // Reset password', es: 'WANDORIUS // Restablecer contraseña' },
  '/reset-password': { en: 'WANDORIUS // Reset password', es: 'WANDORIUS // Restablecer contraseña' },
  '/auth/plugin': { en: 'WANDORIUS // Activate device', es: 'WANDORIUS // Activar equipo' },
  '/legal/terms': { en: 'WANDORIUS // Terms', es: 'WANDORIUS // Términos' },
  '/legal/eula': { en: 'WANDORIUS // Terms', es: 'WANDORIUS // Términos' },
  '/legal/privacy': { en: 'WANDORIUS // Privacy', es: 'WANDORIUS // Privacidad' },
  '/legal/refunds': { en: 'WANDORIUS // Refunds', es: 'WANDORIUS // Reembolsos' },
};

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

function contenido(ruta: ReturnType<typeof useRuta>, t: Record<string, string>) {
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
        <MarcoPagina titulo={t.noEncontrada}>
          <p className="dato-suave">
            {t.noHayNada} <code>{ruta.camino}</code>.
          </p>
          <a className="btn-primario btn-enlace" href="/">
            {t.volverAlInicio}
          </a>
        </MarcoPagina>
      );
  }
}

function InterceptarEnlaces({ children }: { children: React.ReactNode }) {
  useEffect(() => interceptarEnlaces(), []);
  return <>{children}</>;
}
