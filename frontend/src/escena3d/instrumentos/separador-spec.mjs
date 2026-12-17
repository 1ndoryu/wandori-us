/**
 * Especificación visual, serigrafía y pantalla de ondas de SEPARADOR (1120×860).
 *
 * [por que] Usa la rejilla real de `separador-vst/interfaz/src/separador.css`: barra de estado, cabecera
 * del audio abierto, transporte y seis pistas con su canal (fila de 104 px y hueco de 8, columna de
 * 262 px). Los pintores reciben un `ctx` y dibujan en coordenadas CSS con su propio `scale(DPR, DPR)`.
 */

export const ANCHO = 1120;
export const ALTO = 860;
export const DPR = 2;
export const TINTA = '#1a1a1d';
export const SUAVE = '#c4c4c8';

export const FILA = 104;
export const HUECO = 8;

/** Ondas: el rectángulo donde se dibujan las seis pistas, dentro del frontal. */
export const ONDAS = { x: 12, y: 150, w: 1108, h: 694 };

/** Las seis pistas de una separación, en el orden del panel del plugin. */
export const PISTAS_SEPARADOR = [
  { clave: 'original', nombre: 'Original', volumen: 0.88, entrada: 0.02, largo: 0.98 },
  { clave: 'vocales', nombre: 'Vocales', volumen: 0.72, entrada: 0.18, largo: 0.62 },
  { clave: 'bateria', nombre: 'Batería', volumen: 0.8, entrada: 0.02, largo: 0.98 },
  { clave: 'bajo', nombre: 'Bajo', volumen: 0.66, entrada: 0.06, largo: 0.94 },
  { clave: 'guitarra', nombre: 'Guitarra', volumen: 0.54, entrada: 0.24, largo: 0.55 },
  { clave: 'piano', nombre: 'Piano', volumen: 0.48, entrada: 0.34, largo: 0.44 },
];

/** Onda de una pista: un patrón periódico con la envolvente de su tramo, para que cada fila se distinga. */
function ondaDePista(seeds) {
  const pts = [];
  const n = 220;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const a = Math.sin(t * Math.PI * 2 * 23 + seeds) * 0.5;
    const b = Math.sin(t * Math.PI * 2 * 61 + seeds * 2.1) * 0.32;
    const c = Math.sin(t * Math.PI * 2 * 137 + seeds * 0.7) * 0.18;
    // Envolvente lenta: la música respira, no es una barra plana.
    const env = 0.45 + 0.55 * Math.abs(Math.sin(t * Math.PI * 3.7 + seeds));
    pts.push(Math.min(1, Math.abs(a + b + c) * env));
  }
  return pts;
}

export const ONDAS_PISTA = PISTAS_SEPARADOR.map((_, i) => ondaDePista(i * 1.7));

/** Minutos y segundos, como `reloj` del plugin: `2:31`. */
export function reloj(s) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

/** Pantalla de ondas: las seis pistas, su clip y el cabezal de escucha común. */
export function pintarOndasSeparador(c, W, H, estado) {
  c.save();
  c.scale(DPR, DPR);
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, W, H);

  const x0 = 10;
  const anchoUso = W - 20;

  PISTAS_SEPARADOR.forEach((p, i) => {
    const y = i * (FILA + HUECO) + 10;
    const alto = FILA - 20;
    const xa = x0 + p.entrada * anchoUso;
    const xb = x0 + p.largo * anchoUso;

    // El clip ocupa el tramo donde la pista suena; fuera de él, el fondo queda limpio.
    c.fillStyle = 'rgba(0, 0, 0, 0.035)';
    c.fillRect(xa, y, Math.max(2, xb - xa), alto);
    c.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    c.lineWidth = 1;
    c.strokeRect(xa + 0.5, y + 0.5, Math.max(2, xb - xa) - 1, alto - 1);

    const onda = ONDAS_PISTA[i];
    const pasoX = (xb - xa) / onda.length;
    const muteado = estado.canales[i].mudo;
    for (let k = 0; k < onda.length; k++) {
      const amp = onda[k] * alto * 0.44;
      c.fillStyle = muteado ? 'rgba(0, 0, 0, 0.14)' : 'rgba(0, 0, 0, 0.62)';
      c.fillRect(xa + k * pasoX, y + alto / 2 - amp, Math.max(1, pasoX * 0.72), amp * 2);
    }

    // El nombre de la pista se lee sobre el clip, arriba a la izquierda.
    c.fillStyle = TINTA;
    c.font = 'bold 9.5px "Departure Mono", monospace';
    c.textAlign = 'left';
    c.textBaseline = 'top';
    c.fillText(p.nombre.toUpperCase(), xa + 6, y + 5);
  });

  // El cabezal de escucha: una sola línea para las seis pistas.
  const x = x0 + estado.posicion * anchoUso;
  c.strokeStyle = '#000000';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(x, 4);
  c.lineTo(x, H - 4);
  c.stroke();
  c.restore();
}

/** Serigrafía del frontal: barra de estado, cabecera del audio, transporte y canales. */
export function pintarPlacaSeparador(c, estado) {
  c.save();
  c.scale(DPR, DPR);
  pintarBarraSeparador(c);
  pintarCabeceraSeparador(c, estado);
  pintarCanalesSeparador(c);
  c.restore();
}

function pintarBarraSeparador(c) {
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, ANCHO, ALTO);
  c.strokeStyle = TINTA;
  c.lineWidth = 1.6;
  c.strokeRect(1, 1, ANCHO - 2, ALTO - 2);
  // Barra de ventana (26 px).
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(0, 26);
  c.lineTo(ANCHO, 26);
  c.stroke();
  c.fillStyle = TINTA;
  c.font = 'bold 11.5px "Departure Mono", monospace';
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.fillText('SEPARADOR  //  WANDORIUS  v0.1.0', 14, 13.5);
  c.textAlign = 'right';
  c.fillText('—    ×', ANCHO - 18, 13.5);
  // Barra de estado (34 px): el aviso de dónde se guardan los WAV, a la izquierda.
  c.strokeStyle = TINTA;
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(0, 60);
  c.lineTo(ANCHO, 60);
  c.stroke();
  c.textAlign = 'left';
  c.font = '9.5px "Departure Mono", monospace';
  c.fillStyle = '#8a8a90';
  c.fillText('LOS WAV SE GUARDAN EN AUDIOS\SEPARADOS', 14, 43.5);
  c.fillStyle = TINTA;
}

function pintarCabeceraSeparador(c, estado) {
  // Cabecera del audio abierto: carátula cuadrada de 34 px y el nombre con su carpeta.
  c.strokeStyle = TINTA;
  c.lineWidth = 1.1;
  c.strokeRect(64, 70, 34, 34);
  c.beginPath();
  c.moveTo(64, 104);
  c.lineTo(98, 70);
  c.stroke();
  c.font = 'bold 11px "Departure Mono", monospace';
  c.textAlign = 'left';
  c.fillText('NOCHE EN LA ORILLA', 108, 82);
  c.font = '9.5px "Departure Mono", monospace';
  c.fillStyle = '#8a8a90';
  c.fillText('AUDIOS\SEPARADOS\NOCHE EN LA ORILLA', 108, 96);
  c.fillStyle = TINTA;
  // Barra de transporte: tiempo y línea de tiempo rellena, separada por su filete.
  c.beginPath();
  c.moveTo(0, 126);
  c.lineTo(ANCHO, 126);
  c.stroke();
  c.font = 'bold 10px "Departure Mono", monospace';
  c.fillText(`${reloj(estado.posicion * estado.largo)} / ${reloj(estado.largo)}`, 120, 116);
  const carrilX = 220;
  const carrilW = 876;
  c.strokeStyle = SUAVE;
  c.lineWidth = 1;
  c.strokeRect(carrilX, 111, carrilW, 10);
  c.fillStyle = TINTA;
  c.fillRect(carrilX, 111, carrilW * estado.posicion, 10);
}

function pintarCanalesSeparador(c) {
  // Columna de los canales: su filete vertical y las pistas que se muestran.
  c.strokeStyle = TINTA;
  c.lineWidth = 1.1;
  c.beginPath();
  c.moveTo(822, 150);
  c.lineTo(822, 840);
  c.stroke();
  PISTAS_SEPARADOR.forEach((p, i) => {
    const y = 150 + i * (FILA + HUECO);
    c.strokeStyle = SUAVE;
    c.lineWidth = 1;
    c.strokeRect(834, y, 262, FILA);
    c.fillStyle = TINTA;
    c.font = 'bold 10.5px "Departure Mono", monospace';
    c.textAlign = 'left';
    c.fillText(p.nombre.toUpperCase(), 844, y + 16);
  });
}
