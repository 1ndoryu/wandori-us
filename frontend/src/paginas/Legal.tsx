import type { ReactNode } from 'react';
import type { Ruta } from '../adapters/navegacion';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { useIdioma } from '../hooks/useIdioma';
import { useSesion } from '../hooks/useSesion';

const TEXTOS = {
  en: {
    terms: 'Terms of use',
    privacy: 'Privacy',
    refunds: 'Refunds',
    sujecion: (
      <>
        <p>
          Wandori.US sells licences for audio plugins. An account with a confirmed email is required to download and
          activate them.
        </p>
        <h3 className="legal__titulo">Licence</h3>
        <p>
          A subscription is personal and covers up to 3 devices activated from the plugin. The free trial lasts 14
          days and is granted once per account and once per computer.
        </p>
        <h3 className="legal__titulo">Offline use</h3>
        <p>
          The plugin keeps working offline for up to 14 days after the last successful activation. Removing a device
          from the account makes its next renewal fail.
        </p>
        <h3 className="legal__titulo">Changes</h3>
        <p>Prices and features may change with notice before the next billing period.</p>
      </>
    ),
    privacidad: (
      <>
        <p>What is stored, and why:</p>
        <ul className="lista">
          <li>Email and a salted password hash: to sign you in and send licence mail.</li>
          <li>A hash of each activated computer, its name and OS: to enforce the 3-device limit.</li>
          <li>Subscription state from the payment provider: to know whether the licence is paid.</li>
        </ul>
        <p>
          Passwords are never stored in clear text. Confirmation and reset links are single-use and expire. Payments
          are processed by Stripe; card data never reaches this service.
        </p>
        <p>
          There are no advertising trackers on this site and no data is sold. Write to the account email on your
          invoice to request deletion of your account.
        </p>
      </>
    ),
    reembolsos: (
      <>
        <p>
          The 14-day trial needs no card. A paid subscription can be cancelled at any time from the account page and
          runs until the end of the period already paid.
        </p>
        <p>
          If a plugin does not work on your system and support cannot solve it within 14 days of the first payment,
          the charge for that period is refunded.
        </p>
      </>
    ),
  },
  es: {
    terms: 'Términos de uso',
    privacy: 'Privacidad',
    refunds: 'Reembolsos',
    sujecion: (
      <>
        <p>
          Wandori.US vende licencias de plugins de audio. Para descargarlos y activarlos hace falta una cuenta con el
          correo confirmado.
        </p>
        <h3 className="legal__titulo">Licencia</h3>
        <p>
          La suscripción es personal y cubre hasta 3 equipos activados desde el plugin. La prueba gratuita dura 14
          días y se concede una vez por cuenta y una vez por equipo.
        </p>
        <h3 className="legal__titulo">Uso sin conexión</h3>
        <p>
          El plugin sigue funcionando sin conexión hasta 14 días después de la última activación correcta. Quitar un
          equipo de la cuenta hace que su siguiente renovación falle.
        </p>
        <h3 className="legal__titulo">Cambios</h3>
        <p>Los precios y las funciones pueden cambiar, con aviso, antes del siguiente periodo de facturación.</p>
      </>
    ),
    privacidad: (
      <>
        <p>Qué se guarda y para qué:</p>
        <ul className="lista">
          <li>El correo y un hash salado de la contraseña: para entrar y enviarte correo de la licencia.</li>
          <li>Un hash de cada equipo activado, su nombre y su sistema: para hacer cumplir el límite de 3 equipos.</li>
          <li>El estado de la suscripción que da el proveedor de pagos: para saber si la licencia está pagada.</li>
        </ul>
        <p>
          Las contraseñas nunca se guardan en claro. Los enlaces de confirmación y de restablecimiento son de un solo
          uso y caducan. Los pagos los procesa Stripe; los datos de la tarjeta no llegan nunca a este servicio.
        </p>
        <p>
          En este sitio no hay rastreadores publicitarios y no se vende ningún dato. Escribe al correo de la cuenta
          que figura en tu factura para pedir el borrado de tu cuenta.
        </p>
      </>
    ),
    reembolsos: (
      <>
        <p>
          La prueba de 14 días no pide tarjeta. Una suscripción de pago se puede cancelar cuando quieras desde la
          página de la cuenta y sigue hasta el final del periodo ya pagado.
        </p>
        <p>
          Si un plugin no funciona en tu sistema y el soporte no lo resuelve en los 14 días siguientes al primer pago,
          se devuelve el cobro de ese periodo.
        </p>
      </>
    ),
  },
} as const;

/**
 * `/legal/terms` (y su alias `/legal/eula`), `/legal/privacy` y `/legal/refunds`. El texto definitivo depende del
 * titular y la jurisdicción (SF-142, de la usuaria): aquí va un resumen honesto de lo que el producto hace hoy,
 * sin prometer nada que el código no cumpla.
 */
export function Legal({ ruta }: { ruta: Ruta }) {
  const { usuario } = useSesion();
  const idioma = useIdioma();
  // `/legal/eula` y `/legal/terms` son el mismo texto: el plan nombra uno y la portada el otro.
  const tema = ruta.camino.split('/')[2] === 'eula' ? 'terms' : (ruta.camino.split('/')[2] ?? 'terms');

  const propio = TEXTOS[idioma];
  const textos: Record<string, { titulo: string; cuerpo: ReactNode }> = {
    terms: { titulo: propio.terms, cuerpo: propio.sujecion },
    privacy: { titulo: propio.privacy, cuerpo: propio.privacidad },
    refunds: { titulo: propio.refunds, cuerpo: propio.reembolsos },
  };
  const texto = textos[tema] ?? textos.terms;

  return (
    <MarcoPagina titulo={texto.titulo} usuario={usuario}>
      <div className="legal">{texto.cuerpo}</div>
    </MarcoPagina>
  );
}
