/**
 * Modelo 3D procedural de PULSO (pulso-vst).
 *
 * [por que] Monta la placa serigrafiada y dos pantallas vivas: la onda con su cabezal y el rack del
 * patrón de 10 × 64. Pulso no tiene teclado de piano: su transporte y el rack mandan, y así se ve.
 * La serigrafía y los pintores viven en `pulso-spec.mjs`; aquí solo se construye la caja 3D.
 */

import { crearCanvas2d } from '../../adapters/dom3d.mjs';
import {
  ESCALA_UI,
  uiA3D,
  construirCajaVst,
  crearPerilla3D,
  crearBoton3D,
  crearPantalla3D,
} from '../nucleo/base-vst-3d.mjs';
import {
  ANCHO,
  ALTO,
  DPR,
  ONDA_W,
  ONDA_H,
  PATRON_W,
  PATRON_H,
  PERILLAS_PULSO,
  COMPASES,
  EVENTOS,
  generarOndaPulso,
  pintarOndaBasePulso,
  pintarOndaPulso,
  pintarPatronPulso,
  pintarPlacaPulso,
  bpmReal,
} from './pulso-spec.mjs';

export function crearPulso3D(THREE, opciones = {}) {
  const escala = opciones.escala ?? ESCALA_UI;
  const estado = {
    sonando: true,
    compases: 0,
    sincro: 0,
    pasoActivo: 0,
    rebanada: 0,
    lectura: 0,
    valores: Object.fromEntries(PERILLAS_PULSO.map((p) => [p.id, p.valor])),
    eventos: EVENTOS,
  };

  // Placa, onda y rack en 2×: los rótulos de 10 px quedan nítidos al acercar la cámara.
  const lienzoFrontal = crearCanvas2d(ANCHO * DPR, ALTO * DPR);
  const fctx = lienzoFrontal.getContext('2d');

  const lienzoOnda = crearCanvas2d(ONDA_W * DPR, ONDA_H * DPR);
  const octx = lienzoOnda.getContext('2d');

  const lienzoPatron = crearCanvas2d(PATRON_W * DPR, PATRON_H * DPR);
  const pctx = lienzoPatron.getContext('2d');

  // La onda de fondo se cachea una vez: cada tick solo mueve el cabezal y la rebanada activa.
  const lienzoOndaBase = crearCanvas2d(ONDA_W * DPR, ONDA_H * DPR);
  pintarOndaBasePulso(lienzoOndaBase.getContext('2d'), ONDA_W, ONDA_H, generarOndaPulso(1024));

  pintarPlacaPulso(fctx, estado);
  pintarOndaPulso(octx, ONDA_W, ONDA_H, lienzoOndaBase, estado);
  pintarPatronPulso(pctx, PATRON_W, PATRON_H, estado);

  // 1. Carcasa blanca ABS con el frontal serigrafiado.
  const caja = construirCajaVst(THREE, {
    anchoPx: ANCHO,
    altoPx: ALTO,
    grosor: opciones.grosor,
    escala,
    nombre: 'Pulso',
    serie: 'PULSO // WANDORI.US // 03',
    subtituloTrasero: 'RHYTHMIC PULSE & GROOVE ENGINE · 10 CHANNELS',
    lienzoFrontal,
  });

  // 2. Las dos pantallas empotradas: onda y rack.
  const posOnda = uiA3D(12 + ONDA_W / 2, 74 + ONDA_H / 2, ANCHO, ALTO, escala);
  const pantallaOnda = crearPantalla3D(THREE, {
    xCentro: posOnda.x,
    zCentro: posOnda.z,
    anchoPx: ONDA_W,
    altoPx: ONDA_H,
    yBase: caja.placaY,
    escala,
    lienzo: lienzoOnda,
  });
  caja.raiz.add(pantallaOnda.grupo);

  const posPatron = uiA3D(12 + PATRON_W / 2, 214 + PATRON_H / 2, ANCHO, ALTO, escala);
  const pantallaPatron = crearPantalla3D(THREE, {
    xCentro: posPatron.x,
    zCentro: posPatron.z,
    anchoPx: PATRON_W,
    altoPx: PATRON_H,
    yBase: caja.placaY,
    escala,
    lienzo: lienzoPatron,
  });
  caja.raiz.add(pantallaPatron.grupo);

  // 3. Botones táctiles 3D.
  const botones = new Map();
  const agregarBoton = (spec) => {
    const pos = uiA3D(spec.px, spec.py, ANCHO, ALTO, escala);
    const b = crearBoton3D(THREE, { ...spec, x: pos.x, z: pos.z, yBase: caja.placaY, escala });
    caja.raiz.add(b.grupo);
    botones.set(spec.id, b);
    return b;
  };

  // Barra: archivo, transporte.
  agregarBoton({ id: 'abrir', texto: 'ABRIR', px: 44, py: 46, anchoPx: 62, altoPx: 24, altura: 0.038, fuentePx: 24 });
  agregarBoton({ id: 'analizar', texto: 'ANALIZAR', px: 112, py: 46, anchoPx: 66, altoPx: 24, altura: 0.038, fuentePx: 24 });
  agregarBoton({ id: 'carpeta', texto: 'CARPETA', px: 184, py: 46, anchoPx: 66, altoPx: 24, altura: 0.038, fuentePx: 24 });
  agregarBoton({ id: 'play', texto: '■', px: 246, py: 46, anchoPx: 34, altoPx: 24, altura: 0.038, activo: true, fuentePx: 26 });

  // Compases (Auto, 2, 4, 1) y sincro (Libre, Sincro).
  COMPASES.forEach((txt, i) => {
    agregarBoton({
      id: `compas_${i}`,
      texto: txt,
      px: 340 + i * 58,
      py: 730,
      anchoPx: 52,
      altoPx: 26,
      altura: 0.042,
      activo: i === estado.compases,
      fuentePx: 24,
    });
  });
  ['LIBRE', 'SINCRO'].forEach((txt, i) => {
    agregarBoton({
      id: `sincro_${i}`,
      texto: txt,
      px: 606 + i * 66,
      py: 730,
      anchoPx: 60,
      altoPx: 26,
      altura: 0.042,
      activo: i === estado.sincro,
      fuentePx: 24,
    });
  });

  // Trabajo: exportar, MIDI, aislar y neutralizar.
  agregarBoton({ id: 'exp_wav', texto: 'EXPORTAR WAV', px: 812, py: 730, anchoPx: 118, altoPx: 26, altura: 0.042, fuentePx: 24 });
  agregarBoton({ id: 'exp_midi', texto: 'MIDI', px: 892, py: 782, anchoPx: 52, altoPx: 26, altura: 0.042, fuentePx: 24 });
  agregarBoton({ id: 'aislar', texto: 'AISLAR BATERÍA', px: 968, py: 782, anchoPx: 104, altoPx: 26, altura: 0.042, fuentePx: 22 });
  agregarBoton({ id: 'neutro', texto: 'NEUTRO', px: 1046, py: 730, anchoPx: 62, altoPx: 26, altura: 0.042, fuentePx: 22 });

  // 4. Las cuatro perillas de globales.
  const perillas = new Map();
  PERILLAS_PULSO.forEach((p) => {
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

  // El bucle visual: el paso avanza con el tempo real del mando (Auto = 96 BPM).
  let acumPaso = 0;
  let acumOnda = 0;
  let patronSucio = false;
  let placaSucio = false;

  function fijarPaso(indice) {
    const anterior = estado.pasoActivo;
    estado.pasoActivo = ((indice % 64) + 64) % 64;
    estado.rebanada = Math.floor(estado.pasoActivo / 4) % 16;
    // Solo se repinta cuando cambia el paso visible; el resto del tiempo el lienzo no se toca.
    if (anterior !== estado.pasoActivo) {
      patronSucio = true;
      pintarOndaPulso(octx, ONDA_W, ONDA_H, lienzoOndaBase, estado);
      pantallaOnda.actualizar();
    }
  }

  function fijarPerilla(id, valor) {
    const p = perillas.get(id);
    if (!p) return;
    const v = Math.max(0, Math.min(1, valor));
    estado.valores[id] = v;
    p.setValor(v);
    placaSucio = true;
  }

  function manejarClick(hit) {
    const u = hit?.object?.userData;
    if (!u) return null;
    if (u.tipo !== 'boton') return null;
    if (u.id.startsWith('compas_')) {
      const k = Number(u.id.split('_')[1]);
      estado.compases = k;
      COMPASES.forEach((_, i) => botones.get(`compas_${i}`)?.setActivo(i === k));
      placaSucio = true;
    } else if (u.id.startsWith('sincro_')) {
      const k = Number(u.id.split('_')[1]);
      estado.sincro = k;
      [0, 1].forEach((i) => botones.get(`sincro_${i}`)?.setActivo(i === k));
    } else if (u.id === 'play') {
      estado.sonando = !estado.sonando;
      botones.get('play')?.setActivo(estado.sonando);
      patronSucio = true;
    } else {
      const b = botones.get(u.id);
      b?.setActivo(true);
      setTimeout(() => b?.setActivo(false), 180);
    }
    return { tipo: 'boton', id: u.id };
  }

  return {
    raiz: caja.raiz,
    W: caja.W,
    D: caja.D,
    H: caja.H,
    matPlaca: caja.matPlaca,
    estado,
    perillas,
    botones,
    fijarPerilla,
    manejarClick,
    // Pulso no dispara notas de piano: su transporte es el que «suena», así que la demo es el propio bucle.
    setDemoActiva: (on) => {
      estado.sonando = !!on;
      botones.get('play')?.setActivo(!!on);
      patronSucio = true;
    },
    tick: (t, dt) => {
      for (const [, b] of botones) b.tick(dt);

      if (estado.sonando) {
        acumPaso += dt / (60_000 / bpmReal(estado) / 4 / 1000);
        if (acumPaso >= 1) {
          const saltos = Math.floor(acumPaso);
          acumPaso -= saltos;
          fijarPaso(estado.pasoActivo + saltos);
        }
        estado.lectura = ((estado.pasoActivo + acumPaso) / 64) % 1;
      }

      acumOnda += dt;
      if (acumOnda >= 0.085) {
        acumOnda = 0;
        if (estado.sonando) {
          pintarOndaPulso(octx, ONDA_W, ONDA_H, lienzoOndaBase, estado);
          pantallaOnda.actualizar();
        }
      }
      if (patronSucio) {
        pintarPatronPulso(pctx, PATRON_W, PATRON_H, estado);
        pantallaPatron.actualizar();
        patronSucio = false;
      }
      if (placaSucio) {
        pintarPlacaPulso(fctx, estado);
        caja.actualizarPlaca();
        placaSucio = false;
      }
    },
  };
}
