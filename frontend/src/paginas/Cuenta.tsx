import { useEffect, useState } from 'react';
import { ir, salirA } from '../adapters/navegacion';
import { deleteApiDevicesId, getApiDevices } from '../api/generated/licencias/licencias';
import type { Cuenta as CuentaApi, Dispositivo } from '../api/generated/model';
import { postApiBillingCheckout, postApiBillingPortal } from '../api/generated/suscripcion/suscripcion';
import { getApiMe } from '../api/generated/cuentas/cuentas';
import { Aviso } from '../componentes/Aviso';
import { Guarda } from '../componentes/Guarda';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { useSesion } from '../hooks/useSesion';
import { traducirErrorApi } from '../mensajes';

/** Fecha corta y en el idioma del navegador: la cuenta es la misma para todas las zonas. */
function fecha(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function Cuenta() {
  const { usuario } = useSesion();
  return (
    <MarcoPagina titulo="Account" usuario={usuario}>
      <Guarda camino="/account">
        {(u) => <Contenido email={u.email} verificado={Boolean(u.email_verified_at)} />}
      </Guarda>
    </MarcoPagina>
  );
}

function Contenido({ email, verificado }: { email: string; verificado: boolean }) {
  const [cuenta, setCuenta] = useState<CuentaApi | null>(null);
  const [dispositivos, setDispositivos] = useState<Dispositivo[]>([]);
  const [maximo, setMaximo] = useState(3);
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    let vivo = true;
    Promise.all([getApiMe(), getApiDevices()])
      .then(([me, dev]) => {
        if (!vivo) return;
        if (me.status === 200) setCuenta(me.data);
        if (dev.status === 200) {
          setDispositivos(dev.data.devices);
          setMaximo(dev.data.max_devices);
        }
      })
      .catch((err) => vivo && setError(traducirErrorApi(err)))
      .finally(() => vivo && setCargando(false));
    return () => {
      vivo = false;
    };
  }, []);

  const suscribirse = async () => {
    setOcupado(true);
    setError('');
    try {
      const res = await postApiBillingCheckout({ locale: 'en' });
      if (res.status === 200) salirA(res.data.url);
    } catch (err) {
      setError(traducirErrorApi(err));
    } finally {
      setOcupado(false);
    }
  };

  const gestionar = async () => {
    setOcupado(true);
    setError('');
    try {
      const res = await postApiBillingPortal();
      if (res.status === 200) salirA(res.data.url);
    } catch (err) {
      setError(traducirErrorApi(err));
    } finally {
      setOcupado(false);
    }
  };

  const revocar = async (d: Dispositivo) => {
    setOcupado(true);
    setError('');
    setAviso('');
    try {
      await deleteApiDevicesId(d.id);
      setDispositivos((prev) => prev.filter((x) => x.id !== d.id));
      setAviso(`${d.device_name} was removed. Its next license renewal will fail.`);
    } catch (err) {
      setError(traducirErrorApi(err));
    } finally {
      setOcupado(false);
    }
  };

  if (cargando) return <Aviso>Loading your account…</Aviso>;

  const suscripcion = cuenta?.subscription ?? null;
  const trial = cuenta?.trial ?? null;
  const suscrito = suscripcion && (suscripcion.status === 'active' || suscripcion.status === 'past_due');
  const pruebaVigente = trial && !trial.revoked_at && new Date(trial.ends_at) > new Date();

  return (
    <div className="secciones">
      {!verificado && (
        <Aviso tono="error">
          Your email is not confirmed. Downloads and plugin activation need a confirmed email. Check your inbox
          for the link we sent to {email}.
        </Aviso>
      )}

      <section className="seccion">
        <h2 className="seccion__titulo">Plan</h2>
        {suscrito ? (
          <div className="fila-dato">
            <span>
              <b>Subscribed</b> · {suscripcion.status === 'past_due' ? 'payment failed' : 'active'}
              {suscripcion.cancel_at_period_end ? ' · cancels at the end of the period' : ''}
            </span>
            <span className="dato-suave">Renews {fecha(suscripcion.current_period_end)}</span>
          </div>
        ) : pruebaVigente ? (
          <div className="fila-dato">
            <span>
              <b>Free trial</b> · {Math.max(0, Math.ceil((new Date(trial.ends_at).getTime() - Date.now()) / 86400000))} days
              left
            </span>
            <span className="dato-suave">Ends {fecha(trial.ends_at)}</span>
          </div>
        ) : (
          <div className="fila-dato">
            <span>{trial ? <b>Your trial has ended.</b> : <b>No trial yet.</b>}</span>
            <span className="dato-suave">Subscribe to keep every plugin working.</span>
          </div>
        )}
        <div className="acciones">
          {suscrito ? (
            <button type="button" className="btn-primario" disabled={ocupado} onClick={gestionar}>
              {ocupado ? 'Opening…' : 'Manage subscription'}
            </button>
          ) : (
            <button type="button" className="btn-primario" disabled={ocupado} onClick={suscribirse}>
              {ocupado ? 'Opening…' : 'Subscribe $10 / mo'}
            </button>
          )}
        </div>
        {aviso && <Aviso tono="ok">{aviso}</Aviso>}
        {error && <Aviso tono="error">{error}</Aviso>}
      </section>

      <section className="seccion">
        <h2 className="seccion__titulo">
          Devices <span className="dato-suave">{dispositivos.length} of {maximo}</span>
        </h2>
        {dispositivos.length === 0 ? (
          <p className="dato-suave">
            No device activated yet. Open the plugin and choose <em>Sign in with browser</em> to activate this
            computer.
          </p>
        ) : (
          <ul className="lista-dispositivos">
            {dispositivos.map((d) => (
              <li key={d.id} className="dispositivo">
                <div>
                  <span className="dispositivo__nombre">{d.device_name}</span>
                  <span className="dato-suave">{d.os_info}</span>
                </div>
                <span className="dato-suave">Last seen {fecha(d.last_seen_at)}</span>
                <button
                  type="button"
                  className="btn-secundario"
                  disabled={ocupado}
                  onClick={() => revocar(d)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="nota-peq">
          Removing a device frees a slot immediately. The plugin on it stops renewing its license within 14 days.
        </p>
      </section>

      <section className="seccion">
        <h2 className="seccion__titulo">Downloads</h2>
        <p className="dato-suave">Installers for every instrument, with checksums.</p>
        <div className="acciones">
          <button type="button" className="btn-secundario" onClick={() => ir('/downloads')}>
            Go to downloads
          </button>
        </div>
      </section>
    </div>
  );
}
