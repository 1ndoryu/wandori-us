import { useState } from 'react';
import { ir, type Ruta } from '../adapters/navegacion';
import { postApiAuthPluginAuthorize } from '../api/generated/licencias/licencias';
import type { Codigo, Usuario } from '../api/generated/model';
import { Aviso } from '../componentes/Aviso';
import { Guarda } from '../componentes/Guarda';
import { MarcoPagina } from '../componentes/MarcoPagina';
import { useSesion } from '../hooks/useSesion';
import { traducirErrorApi } from '../mensajes';

/** Parámetros que pone el plugin en la URL (ver `plugin-base/src/licencia/pkce.rs::url`). */
interface DatosPlugin {
  port: string;
  state: string;
  challenge: string;
  machine: string;
  device: string;
}

export function AutorizarPlugin({ ruta }: { ruta: Ruta }) {
  const { usuario } = useSesion();
  const datos = leerDatos(ruta);

  return (
    <MarcoPagina titulo="Activate a device" usuario={usuario}>
      {datos ? (
        <Guarda camino={ruta.camino + window.location.search}>
          {(u) => <Confirmacion datos={datos} usuario={u} />}
        </Guarda>
      ) : (
        <Aviso tono="error">
          This page only works when the plugin opens it. Open the plugin in your DAW and choose{' '}
          <b>Sign in with browser</b>.
        </Aviso>
      )}
    </MarcoPagina>
  );
}

function leerDatos(ruta: Ruta): DatosPlugin | null {
  const p = ruta.parametros;
  const port = p.get('port');
  const state = p.get('state');
  const challenge = p.get('challenge');
  const machine = p.get('machine');
  // El puerto es el único dato con forma fija; el resto son cadenas opacas que se devuelven tal cual.
  if (!port || !/^\d{1,5}$/.test(port) || !state || !challenge || !machine) return null;
  return { port, state, challenge, machine, device: p.get('device') ?? 'This computer' };
}

function Confirmacion({ datos, usuario }: { datos: DatosPlugin; usuario: Usuario }) {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [bloqueo, setBloqueo] = useState<'verificar' | 'dispositivos' | 'prueba' | null>(null);

  const volverAlPlugin = (codigo: Codigo) => {
    // El callback lo construye esta página, no el backend: el plugin escucha en su propio 127.0.0.1.
    const destino = `http://127.0.0.1:${datos.port}/callback?code=${encodeURIComponent(codigo.code)}&state=${encodeURIComponent(datos.state)}`;
    window.location.assign(destino);
  };

  const autorizar = async () => {
    setCargando(true);
    setError('');
    setBloqueo(null);
    try {
      const res = await postApiAuthPluginAuthorize({
        machine_hash: datos.machine,
        device_name: datos.device,
        os_info: navigator.userAgent,
        code_challenge: datos.challenge,
      });
      if (res.status === 200) volverAlPlugin(res.data);
    } catch (err) {
      const codigo = (err as { codigo?: string }).codigo;
      if (codigo === 'EMAIL_NOT_VERIFIED') setBloqueo('verificar');
      else if (codigo === 'DEVICE_LIMIT_REACHED') setBloqueo('dispositivos');
      else if (codigo === 'TRIAL_ALREADY_USED_ON_DEVICE') setBloqueo('prueba');
      else setError(traducirErrorApi(err));
    } finally {
      setCargando(false);
    }
  };

  if (bloqueo === 'verificar') {
    return (
      <div className="tarjeta">
        <Aviso tono="error">
          Confirm your email first. The plugin cannot be activated with an unconfirmed account.
        </Aviso>
        <p className="nota-peq">
          The link we sent to {usuario.email} brings you back here automatically. If it expired, register the
          same email again to get a new one.
        </p>
      </div>
    );
  }

  if (bloqueo === 'dispositivos') {
    return (
      <div className="tarjeta">
        <Aviso tono="error">
          You already have the maximum of 3 active devices. Remove one and try again.
        </Aviso>
        <button type="button" className="btn-primario" onClick={() => ir('/account')}>
          Manage devices
        </button>
      </div>
    );
  }

  if (bloqueo === 'prueba') {
    return (
      <div className="tarjeta">
        <Aviso tono="error">
          <b>{datos.device}</b> already used its free trial. A subscription is needed to activate it.
        </Aviso>
        <button type="button" className="btn-primario" onClick={() => ir('/account')}>
          Subscribe
        </button>
      </div>
    );
  }

  return (
    <div className="tarjeta">
      <p className="precio__sub">
        <b>{datos.device}</b> wants to use <b>{usuario.email}</b>. Approving links this computer to your account
        and starts (or continues) your trial.
      </p>
      <ul className="lista">
        <li>Counts toward the 3-device limit</li>
        <li>You can remove it any time from the account page</li>
      </ul>
      <button type="button" className="btn-primario" disabled={cargando} onClick={autorizar}>
        {cargando ? 'Approving…' : `Approve ${datos.device}`}
      </button>
      <p className="nota-peq">
        Not yours? Close this tab and run the plugin on your own computer, or change your password.
      </p>
      {error && <Aviso tono="error">{error}</Aviso>}
    </div>
  );
}
