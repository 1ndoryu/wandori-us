import { ir } from '../adapters/navegacion';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { useSesion } from '../hooks/useSesion';

/**
 * `/price`. La landing aprobada enseñaba el precio en un modal; aquí es una página para que el enlace de la barra
 * siga siendo copiable. El precio vive en la web y no en el backend: Stripe fija el importe real y esto solo lo
 * anuncia, así que si cambia, cambia en un sitio (`PRECIO`).
 */
const PRECIO = '$10 / mo';

export function Precio() {
  const { usuario } = useSesion();

  return (
    <MarcoPagina titulo="All Access" usuario={usuario}>
      <p className="precio__cifra">{PRECIO}</p>
      <p className="precio__sub">
        14-day free trial. No credit card required. One subscription unlocks every Sorfeld instrument.
      </p>
      <ul className="lista">
        <li>Gramo + Replica + upcoming instruments</li>
        <li>Windows 10/11 (VST3 64-bit &amp; Standalone)</li>
        <li>Up to 3 devices · 14 days offline grace</li>
        <li>Cancel anytime · projects stay intact</li>
      </ul>

      <div className="acciones">
        {usuario ? (
          <a className="btn-primario btn-enlace" href="/account">
            Manage your account
          </a>
        ) : (
          <a className="btn-primario btn-enlace" href="/register">
            Start 14-day free trial
          </a>
        )}
        <button type="button" className="btn-secundario" onClick={() => ir('/downloads')}>
          See downloads
        </button>
      </div>

      <p className="dato-suave precio__letra-peq">
        Audio produced with Sorfeld instruments is 100% royalty free. Prices may change with notice before the next
        billing period.
      </p>
    </MarcoPagina>
  );
}
