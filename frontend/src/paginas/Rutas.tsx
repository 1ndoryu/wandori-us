import type { Idioma } from '../adapters/idioma';
import { MarcoPagina } from '../componentes/MarcoPagina';
import type { useRuta } from '../hooks/useRuta';
import { AutorizarPlugin } from './AutorizarPlugin';
import { Cambios } from './Cambios';
import { Cuenta } from './Cuenta';
import { Descargas } from './Descargas';
import { Entrar } from './Entrar';
import { Legal } from './Legal';
import { Portada } from './Portada';
import { Precio } from './Precio';
import { Recuperar } from './Recuperar';
import { Registrar } from './Registrar';
import { Verificar } from './Verificar';

// Título de la pestaña por ruta: en una SPA que comparte `index.html`, si no se fija aquí todas las
// páginas interiores lucen «Account» en el historial y en las pestañas.
export const TITULOS: Record<string, Record<Idioma, string>> = {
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

/** Página que corresponde a la ruta actual; las desconocidas muestran el aviso de 404. */
export function contenido(ruta: ReturnType<typeof useRuta>, t: Record<string, string>) {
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
