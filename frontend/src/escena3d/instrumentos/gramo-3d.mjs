/**
 * Modelo 3D procedural de GRAMO (granulador-vst) sobre `base-vst-3d.mjs`.
 */

import { crearCanvas2d } from '../../adapters/dom3d.mjs';
import {
  ESCALA_UI,
  uiA3D,
  construirCajaVst,
  crearPerilla3D,
  crearBoton3D,
  crearTeclado3D,
  crearPantalla3D,
} from '../nucleo/base-vst-3d.mjs';
import {
  ANCHO,
  ALTO,
  DPR,
  PERILLAS_GRAMO,
  generarOndaDemo,
  pintarPlacaGramo,
  pintarPantallaOndaGramo,
} from './gramo-spec.mjs';

export function crearGramo3D(THREE, opciones = {}) {
  const escala = opciones.escala ?? ESCALA_UI;
  const estado = {
    modo: 1,
    sincro: 1,
    articulacion: 0,
    pasoActivo: 0,
    demoActiva: true,
    lectura: 0.25,
    valores: Object.fromEntries(PERILLAS_GRAMO.map((p) => [p.id, p.valor])),
    granosVivos: Array.from({ length: 10 }, (_, i) => ({
      x: (i * 0.11 + 0.08) % 0.92,
      w: 0.035 + (i % 3) * 0.018,
      fase: i * 0.63,
      vel: 0.18 + (i % 4) * 0.07,
    })),
  };

  const lienzoFrontal = crearCanvas2d(ANCHO * DPR, ALTO * DPR);
  const fctx = lienzoFrontal.getContext('2d');

  const ondaW = 1056;
  const ondaH = 196;
  const lienzoOnda = crearCanvas2d(ondaW, ondaH);
  const octx = lienzoOnda.getContext('2d');
  const ondaPts = generarOndaDemo(512);

  const lienzoOndaBase = crearCanvas2d(ondaW, ondaH);
  {
    const c = lienzoOndaBase.getContext('2d');
    const pad = 8;
    const uw = ondaW - pad * 2;
    const uh = ondaH - pad * 2;
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, ondaW, ondaH);
    c.strokeStyle = '#d4d4d4';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(pad, ondaH / 2);
    c.lineTo(ondaW - pad, ondaH / 2);
    c.stroke();
    c.fillStyle = '#1a1a1e';
    const pasoX = uw / ondaPts.length;
    for (let i = 0; i < ondaPts.length; i++) {
      const amp = ondaPts[i] * (uh * 0.44);
      c.fillRect(pad + i * pasoX, ondaH / 2 - amp, Math.max(1.3, pasoX * 0.78), amp * 2);
    }
  }

  pintarPlacaGramo(fctx, estado);
  pintarPantallaOndaGramo(octx, ondaW, ondaH, lienzoOndaBase, estado, 0);

  const caja = construirCajaVst(THREE, {
    anchoPx: ANCHO,
    altoPx: ALTO,
    grosor: opciones.grosor,
    escala,
    nombre: 'Gramo',
    serie: 'GRAMO // WANDORI.US // 01',
    subtituloTrasero: 'GRANULAR SYNTHESIS ENGINE · 16 CELLS',
    lienzoFrontal,
  });

  const posOnda = uiA3D(32 + ondaW / 2, 64 + ondaH / 2, ANCHO, ALTO, escala);
  const pantallaOnda = crearPantalla3D(THREE, {
    xCentro: posOnda.x,
    zCentro: posOnda.z,
    anchoPx: ondaW,
    altoPx: ondaH,
    yBase: caja.placaY,
    escala,
    lienzo: lienzoOnda,
  });
  caja.raiz.add(pantallaOnda.grupo);

  const botones = new Map();
  const agregarBoton = (spec) => {
    const pos = uiA3D(spec.px, spec.py, ANCHO, ALTO, escala);
    const b = crearBoton3D(THREE, { ...spec, x: pos.x, z: pos.z, yBase: caja.placaY, escala });
    caja.raiz.add(b.grupo);
    botones.set(spec.id, b);
    return b;
  };

  agregarBoton({ id: 'abrir', texto: 'ABRIR', px: 992, py: 43, anchoPx: 62, altoPx: 22, altura: 0.036, fuentePx: 24 });
  agregarBoton({ id: 'entera', texto: 'ENTERA', px: 1058, py: 43, anchoPx: 62, altoPx: 22, altura: 0.036, fuentePx: 24 });
  ['LIBRE', '1', '2', '4', '8'].forEach((txt, i) => {
    agregarBoton({ id: `compas_${i}`, texto: txt, px: 446 + i * 44, py: 43, anchoPx: 41, altoPx: 21, altura: 0.036, activo: i === 0, fuentePx: 22 });
  });
  ['HOLD', 'STEP', 'KEYS'].forEach((txt, i) => {
    agregarBoton({ id: `modo_${i}`, texto: txt, px: 339 + i * 82, py: 306, anchoPx: 79, altoPx: 23, altura: 0.044, activo: i === estado.modo, fuentePx: 24 });
  });
  ['LIBRE', 'SINCRO'].forEach((txt, i) => {
    agregarBoton({ id: `sincro_${i}`, texto: txt, px: 360 + i * 123, py: 337, anchoPx: 120, altoPx: 23, altura: 0.044, activo: i === estado.sincro, fuentePx: 24 });
  });

  const pads = [];
  for (let i = 0; i < 16; i++) {
    const pad = agregarBoton({
      id: `pad_${i}`,
      tipo: 'pad',
      texto: String(i + 1),
      px: 595 + (i % 8) * 66,
      py: 325 + Math.floor(i / 8) * 34,
      anchoPx: 60,
      altoPx: 27,
      altura: 0.056,
      activo: i === estado.pasoActivo,
      fuentePx: 36,
    });
    pads.push(pad);
  }

  agregarBoton({ id: 'mute', texto: 'MUTE', px: 775, py: 403, anchoPx: 54, altoPx: 21, altura: 0.042, fuentePx: 24 });
  agregarBoton({ id: 'inv', texto: 'INV', px: 834, py: 403, anchoPx: 50, altoPx: 21, altura: 0.042, fuentePx: 24 });
  ['LIBRE', 'MONO', 'CHOKE'].forEach((txt, i) => {
    agregarBoton({ id: `art_${i}`, texto: txt, px: 929 + i * 64, py: 538, anchoPx: 60, altoPx: 24, altura: 0.048, activo: i === estado.articulacion, fuentePx: 24 });
  });

  const perillas = new Map();
  PERILLAS_GRAMO.forEach((p) => {
    const pos = uiA3D(p.px, p.py, ANCHO, ALTO, escala);
    const perilla = crearPerilla3D(THREE, {
      id: p.id,
      etiqueta: p.etiqueta,
      x: pos.x,
      z: pos.z,
      yBase: caja.placaY,
      diametroPx: p.tam,
      escala,
      valor: p.valor,
      hero: !!p.hero,
    });
    caja.raiz.add(perilla.grupo);
    perillas.set(p.id, perilla);
  });

  const posTeclado = uiA3D(32 + 1056 / 2, 600 + 92 / 2, ANCHO, ALTO, escala);
  const teclado = crearTeclado3D(THREE, { xCentro: posTeclado.x, zCentro: posTeclado.z, anchoPx: 1056, altoPx: 92, yBase: caja.placaY, escala });
  caja.raiz.add(teclado.grupo);

  const notasDemo = [60, 64, 67, 71, 69, 64, 67, 72, 62, 65, 69, 72, 67, 71, 74, 76];
  let acumPaso = 0;
  let acumOnda = 0;
  let notaActivaDemo = -1;
  let sucioFrontal = false;

  const fijarPaso = (indice) => {
    const prev = estado.pasoActivo;
    estado.pasoActivo = ((indice % 16) + 16) % 16;
    pads[prev]?.setActivo(false);
    pads[estado.pasoActivo]?.setActivo(true);
    sucioFrontal = true;
  };

  return {
    raiz: caja.raiz,
    W: caja.W,
    D: caja.D,
    H: caja.H,
    matPlaca: caja.matPlaca,
    estado,
    perillas,
    botones,
    teclado,
    fijarPerilla: (id, valor) => {
      const p = perillas.get(id);
      if (!p) return;
      estado.valores[id] = Math.max(0, Math.min(1, valor));
      p.setValor(estado.valores[id]);
      sucioFrontal = true;
    },
    fijarPaso,
    manejarClick: (hit) => {
      const u = hit?.object?.userData;
      if (!u) return null;
      if (u.tipo === 'pad') {
        const idx = Number(u.id.replace('pad_', ''));
        fijarPaso(idx);
        return { tipo: 'pad', indice: idx, midi: notasDemo[idx] };
      }
      if (u.tipo === 'tecla') {
        teclado.setNota(u.midi, true);
        setTimeout(() => teclado.setNota(u.midi, false), 260);
        return { tipo: 'tecla', midi: u.midi };
      }
      if (u.tipo === 'boton') {
        if (u.id.startsWith('modo_')) {
          const k = Number(u.id.split('_')[1]);
          estado.modo = k;
          [0, 1, 2].forEach((i) => botones.get(`modo_${i}`)?.setActivo(i === k));
        } else if (u.id.startsWith('sincro_')) {
          const k = Number(u.id.split('_')[1]);
          estado.sincro = k;
          [0, 1].forEach((i) => botones.get(`sincro_${i}`)?.setActivo(i === k));
        } else if (u.id.startsWith('art_')) {
          const k = Number(u.id.split('_')[1]);
          estado.articulacion = k;
          [0, 1, 2].forEach((i) => botones.get(`art_${i}`)?.setActivo(i === k));
        } else {
          const b = botones.get(u.id);
          b?.setActivo(!b.isActivo());
        }
        sucioFrontal = true;
        return { tipo: 'boton', id: u.id };
      }
      return null;
    },
    setDemoActiva: (on) => {
      estado.demoActiva = !!on;
      if (!on && notaActivaDemo >= 0) {
        teclado.setNota(notaActivaDemo, false);
        notaActivaDemo = -1;
      }
    },
    tick: (t, dt, alDispararGrano) => {
      const velPasos = 1.6 + estado.valores.granos * 3.8;
      if (estado.demoActiva) {
        acumPaso += dt * velPasos;
        if (acumPaso >= 1) {
          acumPaso -= 1;
          fijarPaso(estado.pasoActivo + 1);
          const midi = notasDemo[estado.pasoActivo];
          if (notaActivaDemo >= 0) teclado.setNota(notaActivaDemo, false);
          teclado.setNota(midi, true);
          notaActivaDemo = midi;
          if (alDispararGrano) alDispararGrano(midi, estado.valores);
        }
        estado.lectura = ((estado.pasoActivo + acumPaso) / 16) % 1;
      }

      for (const [, b] of botones) b.tick(dt);
      teclado.tick(dt);
      acumOnda += dt;
      if (acumOnda >= 0.085) {
        acumOnda = 0;
        pintarPantallaOndaGramo(octx, ondaW, ondaH, lienzoOndaBase, estado, t);
        pantallaOnda.actualizar();
      }
      if (sucioFrontal) {
        pintarPlacaGramo(fctx, estado);
        caja.actualizarPlaca();
        sucioFrontal = false;
      }
    },
  };
}
