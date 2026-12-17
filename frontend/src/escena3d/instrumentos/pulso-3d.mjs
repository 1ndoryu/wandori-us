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

function prepararLienzosPulso() {
  const lienzoFrontal = crearCanvas2d(ANCHO * DPR, ALTO * DPR);
  const fctx = lienzoFrontal.getContext('2d');
  const lienzoOnda = crearCanvas2d(ONDA_W * DPR, ONDA_H * DPR);
  const octx = lienzoOnda.getContext('2d');
  const lienzoPatron = crearCanvas2d(PATRON_W * DPR, PATRON_H * DPR);
  const pctx = lienzoPatron.getContext('2d');
  const lienzoOndaBase = crearCanvas2d(ONDA_W * DPR, ONDA_H * DPR);
  pintarOndaBasePulso(lienzoOndaBase.getContext('2d'), ONDA_W, ONDA_H, generarOndaPulso(1024));
  return { lienzoFrontal, fctx, lienzoOnda, octx, lienzoPatron, pctx, lienzoOndaBase };
}

function crearPantalla(THREE, caja, escala, x, y, anchoPx, altoPx, lienzo) {
  const pos = uiA3D(x + anchoPx / 2, y + altoPx / 2, ANCHO, ALTO, escala);
  const pantalla = crearPantalla3D(THREE, {
    xCentro: pos.x,
    zCentro: pos.z,
    anchoPx,
    altoPx,
    yBase: caja.placaY,
    escala,
    lienzo,
  });
  caja.raiz.add(pantalla.grupo);
  return pantalla;
}

function crearBotonesPulso(THREE, caja, escala, estado, botones) {
  const agregarBoton = (spec) => {
    const pos = uiA3D(spec.px, spec.py, ANCHO, ALTO, escala);
    const b = crearBoton3D(THREE, { ...spec, x: pos.x, z: pos.z, yBase: caja.placaY, escala });
    caja.raiz.add(b.grupo);
    botones.set(spec.id, b);
  };
  agregarBoton({ id: 'abrir', texto: 'ABRIR', px: 44, py: 46, anchoPx: 62, altoPx: 24, altura: 0.038, fuentePx: 24 });
  agregarBoton({ id: 'analizar', texto: 'ANALIZAR', px: 112, py: 46, anchoPx: 66, altoPx: 24, altura: 0.038, fuentePx: 24 });
  agregarBoton({ id: 'carpeta', texto: 'CARPETA', px: 184, py: 46, anchoPx: 66, altoPx: 24, altura: 0.038, fuentePx: 24 });
  agregarBoton({ id: 'play', texto: '■', px: 246, py: 46, anchoPx: 34, altoPx: 24, altura: 0.038, activo: true, fuentePx: 26 });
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
  agregarBoton({ id: 'exp_wav', texto: 'EXPORTAR WAV', px: 812, py: 730, anchoPx: 118, altoPx: 26, altura: 0.042, fuentePx: 24 });
  agregarBoton({ id: 'exp_midi', texto: 'MIDI', px: 892, py: 782, anchoPx: 52, altoPx: 26, altura: 0.042, fuentePx: 24 });
  agregarBoton({ id: 'aislar', texto: 'AISLAR BATERÍA', px: 968, py: 782, anchoPx: 104, altoPx: 26, altura: 0.042, fuentePx: 22 });
  agregarBoton({ id: 'neutro', texto: 'NEUTRO', px: 1046, py: 730, anchoPx: 62, altoPx: 26, altura: 0.042, fuentePx: 22 });
}

function crearPerillasPulso(THREE, caja, escala, perillas) {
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
}

function fijarPasoPulso(ui, estado, pantallas, indice) {
  const anterior = estado.pasoActivo;
  estado.pasoActivo = ((indice % 64) + 64) % 64;
  estado.rebanada = Math.floor(estado.pasoActivo / 4) % 16;
  if (anterior === estado.pasoActivo) return;
  ui.patronSucio = true;
  pintarOndaPulso(pantallas.octx, ONDA_W, ONDA_H, pantallas.lienzoOndaBase, estado);
  pantallas.pantallaOnda.actualizar();
}

function manejarClickPulso(hit, ctx) {
  const { estado, botones, ui } = ctx;
  const u = hit?.object?.userData;
  if (!u || u.tipo !== 'boton') return null;
  if (u.id.startsWith('compas_')) {
    const k = Number(u.id.split('_')[1]);
    estado.compases = k;
    COMPASES.forEach((_, i) => botones.get(`compas_${i}`)?.setActivo(i === k));
    ui.placaSucio = true;
  } else if (u.id.startsWith('sincro_')) {
    const k = Number(u.id.split('_')[1]);
    estado.sincro = k;
    [0, 1].forEach((i) => botones.get(`sincro_${i}`)?.setActivo(i === k));
  } else if (u.id === 'play') {
    estado.sonando = !estado.sonando;
    botones.get('play')?.setActivo(estado.sonando);
    ui.patronSucio = true;
  } else {
    const b = botones.get(u.id);
    b?.setActivo(true);
    setTimeout(() => b?.setActivo(false), 180);
  }
  return { tipo: 'boton', id: u.id };
}

function tickPulso(ctx, dt) {
  const { ui, estado, botones, pantallas, pintores, fijarPaso } = ctx;
  for (const [, b] of botones) b.tick(dt);
  if (estado.sonando) {
    ui.acumPaso += dt / (60_000 / bpmReal(estado) / 4 / 1000);
    if (ui.acumPaso >= 1) {
      const saltos = Math.floor(ui.acumPaso);
      ui.acumPaso -= saltos;
      fijarPaso(estado.pasoActivo + saltos);
    }
    estado.lectura = ((estado.pasoActivo + ui.acumPaso) / 64) % 1;
  }
  ui.acumOnda += dt;
  if (ui.acumOnda >= 0.085) {
    ui.acumOnda = 0;
    if (estado.sonando) {
      pintarOndaPulso(pantallas.octx, ONDA_W, ONDA_H, pantallas.lienzoOndaBase, estado);
      pantallas.pantallaOnda.actualizar();
    }
  }
  if (ui.patronSucio) {
    pintarPatronPulso(pintores.pctx, PATRON_W, PATRON_H, estado);
    pantallas.pantallaPatron.actualizar();
    ui.patronSucio = false;
  }
  if (ui.placaSucio) {
    pintarPlacaPulso(pintores.fctx, estado);
    pintores.caja.actualizarPlaca();
    ui.placaSucio = false;
  }
}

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

  const lienzos = prepararLienzosPulso();
  pintarPlacaPulso(lienzos.fctx, estado);
  pintarOndaPulso(lienzos.octx, ONDA_W, ONDA_H, lienzos.lienzoOndaBase, estado);
  pintarPatronPulso(lienzos.pctx, PATRON_W, PATRON_H, estado);

  const caja = construirCajaVst(THREE, {
    anchoPx: ANCHO,
    altoPx: ALTO,
    grosor: opciones.grosor,
    escala,
    nombre: 'Pulso',
    serie: 'PULSO // WANDORIUS // 03',
    subtituloTrasero: 'RHYTHMIC PULSE & GROOVE ENGINE · 10 CHANNELS',
    lienzoFrontal: lienzos.lienzoFrontal,
  });

  const pantallaOnda = crearPantalla(THREE, caja, escala, 12, 74, ONDA_W, ONDA_H, lienzos.lienzoOnda);
  const pantallaPatron = crearPantalla(THREE, caja, escala, 12, 214, PATRON_W, PATRON_H, lienzos.lienzoPatron);
  const botones = new Map();
  crearBotonesPulso(THREE, caja, escala, estado, botones);

  const perillas = new Map();
  crearPerillasPulso(THREE, caja, escala, perillas);

  const ui = { acumPaso: 0, acumOnda: 0, patronSucio: false, placaSucio: false };
  const pantallas = { pantallaOnda, pantallaPatron, octx: lienzos.octx, lienzoOndaBase: lienzos.lienzoOndaBase };
  const pintores = { fctx: lienzos.fctx, pctx: lienzos.pctx, caja };
  const ctx = { ui, estado, botones, pantallas, pintores };
  const fijarPaso = (indice) => fijarPasoPulso(ui, estado, pantallas, indice);
  ctx.fijarPaso = fijarPaso;

  return {
    raiz: caja.raiz,
    W: caja.W,
    D: caja.D,
    H: caja.H,
    matPlaca: caja.matPlaca,
    estado,
    perillas,
    botones,
    fijarPerilla: (id, valor) => {
      const p = perillas.get(id);
      if (!p) return;
      const v = Math.max(0, Math.min(1, valor));
      estado.valores[id] = v;
      p.setValor(v);
      ui.placaSucio = true;
    },
    manejarClick: (hit) => manejarClickPulso(hit, ctx),
    // Pulso no dispara notas de piano: su transporte es el que «suena», así que la demo es el propio bucle.
    setDemoActiva: (on) => {
      estado.sonando = !!on;
      botones.get('play')?.setActivo(!!on);
      ui.patronSucio = true;
    },
    tick: (_t, dt) => tickPulso(ctx, dt),
  };
}
