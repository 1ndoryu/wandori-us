import { ir } from '../adapters/navegacion';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { useSesion } from '../hooks/useSesion';
import { useTextos } from '../hooks/useIdioma';

/**
 * `/price`. La landing aprobada enseñaba el precio en un modal; aquí es una página para que el enlace de la barra
 * siga siendo copiable. El precio vive en la web y no en el backend: Stripe fija el importe real y esto solo lo
 * anuncia, así que si cambia, cambia en un sitio (`PRECIO`).
 */
const PRECIO = '$10 / mo';

const TEXTOS = {
  en: {
    titulo: 'All Access',
    cifra: PRECIO,
    sub: '14-day free trial. No credit card required. One subscription unlocks every Wandori.US instrument.',
    puntos: [
      'Gramo + Replica + upcoming instruments',
      'Windows 10/11 (VST3 64-bit & Standalone)',
      'Up to 3 devices · 14 days offline grace',
      'Cancel anytime · projects stay intact',
    ],
    cuenta: 'Manage your account',
    probar: 'Start 14-day free trial',
    verDescargas: 'See downloads',
    letra: 'Audio produced with Wandori.US instruments is 100% royalty free. Prices may change with notice before the next billing period.',
  },
  es: {
    titulo: 'Todo incluido',
    cifra: PRECIO,
    sub: 'Prueba gratis de 14 días. Sin tarjeta. Una suscripción abre todos los instrumentos de Wandori.US.',
    puntos: [
      'Gramo + Replica + próximos instrumentos',
      'Windows 10/11 (VST3 de 64 bits y programa independiente)',
      'Hasta 3 equipos · 14 días de gracia sin conexión',
      'Cancela cuando quieras · tus proyectos quedan intactos',
    ],
    cuenta: 'Gestionar tu cuenta',
    probar: 'Empezar prueba gratis de 14 días',
    verDescargas: 'Ver descargas',
    letra: 'El audio hecho con instrumentos de Wandori.US está libre de royalties al 100 %. Los precios pueden cambiar con aviso antes del siguiente periodo de cobro.',
  },
} as const;

export function Precio() {
  const { usuario } = useSesion();
  const t = useTextos(TEXTOS);

  return (
    <MarcoPagina titulo={t.titulo} usuario={usuario}>
      <p className="precio__cifra">{t.cifra}</p>
      <p className="precio__sub">{t.sub}</p>
      <ul className="lista">
        {t.puntos.map((punto) => (
          <li key={punto}>{punto}</li>
        ))}
      </ul>

      <div className="acciones">
        {usuario ? (
          <a className="btn-primario btn-enlace" href="/account">
            {t.cuenta}
          </a>
        ) : (
          <a className="btn-primario btn-enlace" href="/register">
            {t.probar}
          </a>
        )}
        <button type="button" className="btn-secundario" onClick={() => ir('/downloads')}>
          {t.verDescargas}
        </button>
      </div>

      <p className="dato-suave precio__letra-peq">{t.letra}</p>
    </MarcoPagina>
  );
}
