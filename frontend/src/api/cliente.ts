/* Cliente HTTP que Orval usa como mutador para todas las llamadas generadas.
 *
 * Tres decisiones que el cliente generado no puede tomar por sí solo:
 *  - `credentials: 'include'`: la sesión es una cookie HttpOnly; sin esto toda
 *    llamada autenticada llegaría como anónima y el 401 parecería un bug de login.
 *  - Un error del contrato (`{error, detalle}`) se convierte en `ErrorApi` con el
 *    código, que es lo que la UI mira para decidir (pedir verificación, comprar,
 *    revocar). El mensaje nunca se muestra tal cual sin traducirlo.
 *  - Devuelve `{ data, status, headers }`, que es exactamente la forma que Orval
 *    declara para el retorno. Con un mutador propio, Orval NO reescribe esa forma:
 *    si aquí devolviéramos solo el cuerpo, `res.data` compilaría y sería
 *    `undefined` en ejecución.
 */

export class ErrorApi extends Error {
  constructor(
    public readonly estado: number,
    public readonly codigo: string,
    public readonly detalle: string,
  ) {
    super(detalle);
    this.name = 'ErrorApi';
  }
}

export interface Respuesta<T> {
  data: T;
  status: number;
  headers: Headers;
}

export const peticion = async <T>(url: string, opciones: RequestInit = {}): Promise<T> => {
  // `Headers` compara sin distinguir mayúsculas: así el `Content-Type` que ya pone el cliente generado no
  // queda duplicado al fusionarlo con el de aquí (un objeto literal los habría mandado como
  // «application/json, application/json» y el backend respondería 415).
  const cabeceras = new Headers(opciones.headers);
  if (!cabeceras.has('content-type')) cabeceras.set('content-type', 'application/json');

  const respuesta = await fetch(url, {
    ...opciones,
    credentials: 'include',
    headers: cabeceras,
    signal: opciones.signal ?? AbortSignal.timeout(15000),
  });

  // 204 (logout, revocar equipo) no trae cuerpo: `JSON.parse('')` lanzaría.
  const texto = respuesta.status === 204 ? '' : await respuesta.text();
  const cuerpo = texto ? JSON.parse(texto) : undefined;

  if (!respuesta.ok) {
    throw new ErrorApi(respuesta.status, cuerpo?.error ?? 'HTTP_ERROR', cuerpo?.detalle ?? respuesta.statusText);
  }
  return { data: cuerpo, status: respuesta.status, headers: respuesta.headers } as T;
};
