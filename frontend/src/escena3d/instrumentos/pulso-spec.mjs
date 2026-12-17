/**
 * Especificación visual, serigrafía y pantallas de PULSO (1120×820).
 *
 * [por que] Usa la rejilla real de `pulso-vst/interfaz/src/pulso.css`: barra de acciones, pantalla de
 * onda (1096×132) y rack del patrón (1096×480) con 10 canales × 64 pasos. Todos los pintores reciben
 * un `ctx` y dibujan en coordenadas CSS con `scale(DPR, DPR)` propio: así la placa queda nítida al
 * acercar la cámara sin que el montaje 3D tenga que saber nada del canvas.
 */

export const ANCHO = 1120;
export const ALTO = 820;
export const DPR = 2;
export const TINTA = '#1a1a1d';
export const SUAVE = '#c4c4c8';

export const ONDA_W = 1096;
export const ONDA_H = 132;
export const PATRON_W = 1096;
export const PATRON_H = 480;

// Las diez pistas del motor (`pulso-motor/src/catalogo.rs`): el índice es contrato, el nombre el del rack.
export const PISTAS = ['KICK', '808/SUB', 'SNARE', 'CLAP/RIM', 'HAT C.', 'HAT A.', 'COWBELL', 'SHAKER', 'PERC', 'CYM/FX'];

/** Golpes de la demo: `[pista, paso dentro del compás, velocidad]`, repetidos en los cuatro compases. */
const GOLPES = [
  [0, 0, 1], [0, 6, 0.8], [0, 10, 0.6],
  [1, 3, 0.8], [1, 11, 0.7],
  [2, 4, 1], [2, 12, 1],
  [3, 12, 0.7],
  [4, 0, 0.5], [4, 2, 0.35], [4, 4, 0.5], [4, 6, 0.35], [4, 8, 0.5], [4, 10, 0.35], [4, 12, 0.5], [4, 14, 0.35],
  [5, 6, 0.8], [5, 14, 0.8],
  [6, 7, 0.6],
  [7, 1, 0.3], [7, 3, 0.3], [7, 5, 0.3], [7, 7, 0.3], [7, 9, 0.3], [7, 11, 0.3], [7, 13, 0.3], [7, 15, 0.3],
  [8, 5, 0.7], [8, 13, 0.7],
  [9, 0, 0.9],
];
// Cuatro compases fijos de la demo: la colección nace llena y no crece después.
export const EVENTOS = Object.freeze(
  [0, 1, 2, 3].flatMap((c) => GOLPES.map(([pi, paso, vel]) => [pi, c * 16 + paso, vel])),
);

/** Perillas de la banda de globales, en píxeles de 1120×820. */
export const PERILLAS_PULSO = [
  { id: 'mezcla', etiqueta: 'MEZCLA', px: 56, py: 738, tam: 56, valor: 0.72, hero: true },
  { id: 'groove', etiqueta: 'GROOVE', px: 140, py: 738, tam: 46, valor: 0.35 },
  { id: 'volumen', etiqueta: 'VOLUMEN', px: 210, py: 738, tam: 46, valor: 0.8 },
  { id: 'bpm', etiqueta: 'TEMPO', px: 280, py: 738, tam: 34, valor: 0 },
];

export const COMPASES = ['AUTO', '2', '4', '1'];
const NOTAS_16 = ['C3', 'C#', 'D3', 'D#', 'E3', 'F3', 'F#', 'G3', 'G#', 'A3', 'A#', 'B3', 'C4', 'C#', 'D4', 'D#'];

/** Onda de la demo: un golpe por tiempo, para que el recorte y el cabezal tengan algo que recorrer. */
export function generarOndaPulso(n = 1024) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const fase = (t * 16) % 1;
    const golpe = Math.exp(-fase * 9);
    const cuerpo =
      Math.sin(t * Math.PI * 2 * 47) * 0.42 +
      Math.sin(t * Math.PI * 2 * 113 + 1.2) * 0.28 +
      Math.sin(t * Math.PI * 2 * 211) * 0.18;
    pts.push(Math.min(0.96, 0.08 + golpe * (0.55 + Math.abs(cuerpo) * 0.45)));
  }
  return pts;
}

/** Etiqueta de valor de una perilla, con el mismo texto que el plugin. */
export function valorTextoPulso(estado, p) {
  const v = estado.valores[p.id];
  if (p.id === 'bpm') return v < 0.04 ? 'AUTO' : String(Math.round(20 + v * 280));
  if (p.id === 'mezcla' || p.id === 'volumen') return `${Math.round(v * 100)} %`;
  return v.toFixed(2);
}

export function compasesReales(estado) {
  if (estado.compases === 0) return 4;
  return [2, 4, 1][estado.compases - 1];
}

export function bpmReal(estado) {
  return estado.valores.bpm < 0.04 ? 96 : 20 + estado.valores.bpm * 280;
}

/** Onda de fondo cacheada: la misma para todas las repintadas, solo cambia encima el cabezal. */
export function pintarOndaBasePulso(c, W, H, puntos) {
  c.save();
  c.scale(DPR, DPR);
  const pad = 10;
  const uw = W - pad * 2;
  const uh = H - pad * 2;
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, W, H);
  c.strokeStyle = SUAVE;
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(pad, H / 2);
  c.lineTo(W - pad, H / 2);
  c.stroke();

  c.fillStyle = TINTA;
  const pasoX = uw / puntos.length;
  for (let i = 0; i < puntos.length; i++) {
    const amp = puntos[i] * (uh * 0.46);
    c.fillRect(pad + i * pasoX, H / 2 - amp, Math.max(1.2, pasoX * 0.8), amp * 2);
  }

  // Las 16 rebanadas con su nota: el mismo contrato que la pantalla del plugin.
  for (let i = 0; i < 16; i++) {
    const x = pad + (i / 16) * uw;
    c.strokeStyle = SUAVE;
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(x, pad);
    c.lineTo(x, H - pad);
    c.stroke();
    c.fillStyle = '#666666';
    c.font = 'bold 9.5px "Departure Mono", monospace';
    c.textAlign = 'left';
    c.textBaseline = 'top';
    c.fillText(NOTAS_16[i], x + 3, pad + 2);
  }
  c.restore();
}

/** Pantalla de onda: rebanada teñida, cabezal del bucle y chip de zoom. */
export function pintarOndaPulso(c, W, H, lienzoOndaBase, estado) {
  c.save();
  c.scale(DPR, DPR);
  c.drawImage(lienzoOndaBase, 0, 0, W, H);
  const pad = 10;
  const uw = W - pad * 2;

  const sx = pad + (estado.pasoActivo / 64) * uw;
  c.fillStyle = 'rgba(0, 0, 0, 0.06)';
  c.fillRect(sx, pad, uw / 16, H - pad * 2);

  const px = pad + estado.lectura * uw;
  c.strokeStyle = '#000000';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(px, pad);
  c.lineTo(px, H - pad);
  c.stroke();

  // Chip de zoom, como `.onda__zoom`.
  c.fillStyle = '#ffffff';
  c.fillRect(W - 96, H - 26, 84, 18);
  c.strokeStyle = '#000000';
  c.lineWidth = 1.1;
  c.strokeRect(W - 96, H - 26, 84, 18);
  c.fillStyle = '#000000';
  c.font = 'bold 9.5px "Departure Mono", monospace';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('1× · ENTERA', W - 54, H - 17);
  c.restore();
}

/** Rack del patrón: 10 canales × 64 pasos con la columna que suena y los tres niveles de golpe. */
export function pintarPatronPulso(c, W, H, estado) {
  c.save();
  c.scale(DPR, DPR);
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, W, H);

  const ETIQ = 92;
  const CABECERA = 20;
  const MARGEN = 12;
  const pasos = 64;
  const anchoCelda = (W - ETIQ - MARGEN) / pasos;
  const fila = (H - CABECERA - 8) / PISTAS.length;

  // Cabecera con el número de compás encima de cada bloque de 16.
  c.fillStyle = '#595959';
  c.font = 'bold 9.5px "Departure Mono", monospace';
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  for (let p = 0; p < pasos; p += 16) c.fillText(String(p / 16 + 1), ETIQ + p * anchoCelda + 3, CABECERA / 2);

  // La columna que suena, de fondo: se ve el pulso sin mirar el cabezal de la onda.
  if (estado.sonando) {
    c.fillStyle = 'rgba(0, 0, 0, 0.1)';
    c.fillRect(ETIQ + estado.pasoActivo * anchoCelda, CABECERA, anchoCelda, H - CABECERA - 4);
  }

  const anchoCaja = Math.max(3, Math.min(anchoCelda - 3, 16));
  const altoCasilla = Math.min(fila - 8, anchoCaja * 1.6);

  PISTAS.forEach((nombre, pi) => {
    const y = CABECERA + pi * fila;
    c.fillStyle = 'rgba(0, 0, 0, 0.1)';
    c.fillRect(0, y + fila - 1, W, 1);
    c.fillStyle = pi === 0 ? '#000000' : '#595959';
    c.textAlign = 'right';
    c.font = `${pi === 0 ? 'bold ' : ''}9.5px "Departure Mono", monospace`;
    c.fillText(pi === 0 ? `▸ ${nombre}` : nombre, ETIQ - 6, y + fila / 2, ETIQ - 12);

    const cy = y + (fila - altoCasilla) / 2;
    // El pulso se lee por contraste (cuatro pasos de un tono, cuatro del otro), sin rejilla de fondo.
    for (let p = 0; p < pasos; p++) {
      const cx = ETIQ + p * anchoCelda + (anchoCelda - anchoCaja) / 2;
      const fuerte = Math.floor(p / 4) % 2 === 0;
      c.fillStyle = fuerte ? 'rgba(0, 0, 0, 0.07)' : 'rgba(0, 0, 0, 0.02)';
      c.fillRect(cx, cy, anchoCaja, altoCasilla);
      c.strokeStyle = fuerte ? 'rgba(0, 0, 0, 0.34)' : 'rgba(0, 0, 0, 0.14)';
      c.lineWidth = 1;
      c.strokeRect(cx + 0.5, cy + 0.5, anchoCaja - 1, altoCasilla - 1);
    }

    // Los golpes: maciza entera, media o fantasma, según la velocidad.
    for (const [pista, paso, vel] of estado.eventos) {
      if (pista !== pi) continue;
      const nivel = vel >= 0.67 ? 0 : vel >= 0.34 ? 1 : 2;
      const altoBarra = nivel === 0 ? altoCasilla : nivel === 1 ? altoCasilla * 0.58 : Math.max(2, altoCasilla * 0.22);
      const cx = ETIQ + paso * anchoCelda + (anchoCelda - anchoCaja) / 2;
      c.fillStyle = '#000000';
      c.fillRect(cx, cy + altoCasilla - altoBarra, anchoCaja, altoBarra);
    }
  });

  c.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  c.lineWidth = 1;
  c.strokeRect(0.5, 0.5, W - 1, H - 1);
  c.restore();
}

/** Serigrafía del frontal: barra, paneles, grupos y rótulos de las perillas. */
export function pintarPlacaPulso(c, estado) {
  c.save();
  c.scale(DPR, DPR);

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
  c.fillText('PULSO  //  WANDORIUS  v0.1.0', 14, 13.5);
  c.textAlign = 'right';
  c.fillText('—    ×', ANCHO - 18, 13.5);

  // Presets: el mismo `< NOMBRE >` de la barra real.
  c.strokeStyle = TINTA;
  c.lineWidth = 1;
  c.strokeRect(840, 4, 196, 18);
  c.textAlign = 'center';
  c.font = 'bold 9.5px "Departure Mono", monospace';
  c.fillText('<   NEON GRID   >', 938, 13.5);

  // Línea de ayuda a la derecha de la barra de acciones.
  c.textAlign = 'right';
  c.font = '9.5px "Departure Mono", monospace';
  c.fillStyle = '#8a8a90';
  c.fillText('SUELTA UN WAV SOBRE UNA PISTA PARA CARGARLO', 1108, 46);

  // Tempo a la derecha del transporte.
  c.textAlign = 'left';
  c.fillStyle = TINTA;
  c.font = 'bold 10.5px "Departure Mono", monospace';
  const compases = compasesReales(estado);
  c.fillText(`${Math.round(bpmReal(estado))} BPM · ${compases} ${compases === 1 ? 'COMPÁS' : 'COMPASES'}`, 292, 46);

  // Los dos paneles: onda y rack, con su cabecera escrita en la placa.
  c.strokeStyle = TINTA;
  c.lineWidth = 1.3;
  c.strokeRect(12, 74, ONDA_W, ONDA_H);
  c.strokeRect(12, 214, PATRON_W, PATRON_H);

  c.font = 'bold 9.5px "Departure Mono", monospace';
  c.fillStyle = TINTA;
  c.fillText('ORIGINAL', 20, 82);
  c.textAlign = 'right';
  c.fillText('16 REBANADAS · AUTO', 1100, 82);

  // Cabecera del rack.
  c.textAlign = 'left';
  c.fillText('PATRÓN', 116, 706);

  // Rótulos de los grupos de la banda de globales.
  c.fillText('COMPASES', 340, 712);
  c.fillText('SINCRO', 604, 712);
  c.fillText('TRABAJO', 760, 712);

  // Etiquetas y valores de las cuatro perillas.
  c.textAlign = 'center';
  PERILLAS_PULSO.forEach((p) => {
    const offY = p.hero ? 41 : 33;
    c.font = `bold ${p.hero ? 11.5 : 10.5}px "Departure Mono", monospace`;
    c.fillText(p.etiqueta, p.px, p.py + offY);
    c.font = '9.5px "Departure Mono", monospace';
    c.fillStyle = '#8a8a90';
    c.fillText(valorTextoPulso(estado, p), p.px, p.py + offY + 13);
    c.fillStyle = TINTA;
  });

  c.restore();
}
