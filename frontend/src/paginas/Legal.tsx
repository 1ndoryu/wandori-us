import type { Ruta } from '../adapters/navegacion';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { useSesion } from '../hooks/useSesion';

/**
 * `/legal/terms` (y su alias `/legal/eula`), `/legal/privacy` y `/legal/refunds`. El texto definitivo depende del
 * titular y la jurisdicción (SF-142, de la usuaria): aquí va un resumen honesto de lo que el producto hace hoy,
 * sin prometer nada que el código no cumpla.
 */
export function Legal({ ruta }: { ruta: Ruta }) {
  const { usuario } = useSesion();
  // `/legal/eula` y `/legal/terms` son el mismo texto: el plan nombra uno y la portada el otro.
  const tema = ruta.camino.split('/')[2] === 'eula' ? 'terms' : (ruta.camino.split('/')[2] ?? 'terms');

  const textos: Record<string, { titulo: string; cuerpo: React.ReactNode }> = {
    terms: {
      titulo: 'Terms of use',
      cuerpo: (
        <>
          <p>
            Sorfeld sells licences for audio plugins. An account with a confirmed email is required to download
            and activate them.
          </p>
          <h3 className="legal__titulo">Licence</h3>
          <p>
            A subscription is personal and covers up to 3 devices activated from the plugin. The free trial lasts
            14 days and is granted once per account and once per computer.
          </p>
          <h3 className="legal__titulo">Offline use</h3>
          <p>
            The plugin keeps working offline for up to 14 days after the last successful activation. Removing a
            device from the account makes its next renewal fail.
          </p>
          <h3 className="legal__titulo">Changes</h3>
          <p>Prices and features may change with notice before the next billing period.</p>
        </>
      ),
    },
    privacy: {
      titulo: 'Privacy',
      cuerpo: (
        <>
          <p>What is stored, and why:</p>
          <ul className="lista">
            <li>Email and a salted password hash: to sign you in and send licence mail.</li>
            <li>A hash of each activated computer, its name and OS: to enforce the 3-device limit.</li>
            <li>Subscription state from the payment provider: to know whether the licence is paid.</li>
          </ul>
          <p>
            Passwords are never stored in clear text. Confirmation and reset links are single-use and expire.
            Payments are processed by Stripe; card data never reaches this service.
          </p>
          <p>
            There are no advertising trackers on this site and no data is sold. Write to the account email on
            your invoice to request deletion of your account.
          </p>
        </>
      ),
    },
    refunds: {
      titulo: 'Refunds',
      cuerpo: (
        <>
          <p>
            The 14-day trial needs no card. A paid subscription can be cancelled at any time from the account
            page and runs until the end of the period already paid.
          </p>
          <p>
            If a plugin does not work on your system and support cannot solve it within 14 days of the first
            payment, the charge for that period is refunded.
          </p>
        </>
      ),
    },
  };

  const texto = textos[tema] ?? textos.terms;

  return (
    <MarcoPagina titulo={texto.titulo} usuario={usuario}>
      <div className="legal">{texto.cuerpo}</div>
    </MarcoPagina>
  );
}
