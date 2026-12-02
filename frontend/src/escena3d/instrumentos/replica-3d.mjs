/**
 * Modelo 3D procedural de REPLICA (replica-sonido) sobre `base-vst-3d.mjs`.
 */

import { crearCanvas2d } from '../../adapters/dom3d.mjs';
import {
  ESCALA_UI,
  uiA3D,
  construirCajaVst,
  crearPerilla3D,
  crearFader3D,
  crearBoton3D,
  crearTeclado3D,
  crearPantalla3D,
} from '../nucleo/base-vst-3d.mjs';
import {
  ANCHO,
  ALTO,
  DPR,
  PERILLAS_REPLICA,
  pintarPlacaReplica,
  pintarEspectroReplica,
  pintarFiltroReplica,
} from './replica-spec.mjs';

export function crearReplica3D(THREE, opciones = {}) {
  const escala = opciones.escala ?? ESCALA_UI;
  const estado = {
    vista: 0,
    demoActiva: true,
    valores: Object.fromEntries(PERILLAS_REPLICA.map((p) => [p.id, p.valor])),
    faders: {},
  };

  const lienzoFrontal = crearCanvas2d(ANCHO * DPR, ALTO * DPR);
  const fctx = lienzoFrontal.getContext('2d');

  const espW = 148;
  const espH = 144;
  const lienzoEsp = crearCanvas2d(espW * 2, espH * 2);
  const ectx = lienzoEsp.getContext('2d');

  const fltW = 176;
  const fltH = 92;
  const lienzoFlt = crearCanvas2d(fltW * 2, fltH * 2);
  const flctx = lienzoFlt.getContext('2d');

  pintarPlacaReplica(fctx);
  pintarEspectroReplica(ectx, lienzoEsp.width, lienzoEsp.height, estado, 0);
  pintarFiltroReplica(flctx, lienzoFlt.width, lienzoFlt.height, estado);

  const caja = construirCajaVst(THREE, {
    anchoPx: ANCHO,
    altoPx: ALTO,
    grosor: opciones.grosor,
    escala,
    nombre: 'Replica',
    serie: 'REPLICA // WANDORI.US // 02',
    subtituloTrasero: 'ADDITIVE HARMONIC SYNTHESIZER · 48 BANDS',
    lienzoFrontal,
  });

  const posEsp = uiA3D(750, 168, ANCHO, ALTO, escala);
  const pantallaEsp = crearPantalla3D(THREE, {
    xCentro: posEsp.x,
    zCentro: posEsp.z,
    anchoPx: espW,
    altoPx: espH,
    yBase: caja.placaY,
    escala,
    lienzo: lienzoEsp,
  });
  caja.raiz.add(pantallaEsp.grupo);

  const posFlt = uiA3D(712, 338, ANCHO, ALTO, escala);
  const pantallaFlt = crearPantalla3D(THREE, {
    xCentro: posFlt.x,
    zCentro: posFlt.z,
    anchoPx: fltW,
    altoPx: fltH,
    yBase: caja.placaY,
    escala,
    lienzo: lienzoFlt,
  });
  caja.raiz.add(pantallaFlt.grupo);

  const botones = new Map();
  const agregarBoton = (spec) => {
    const pos = uiA3D(spec.px, spec.py, ANCHO, ALTO, escala);
    const b = crearBoton3D(THREE, { ...spec, x: pos.x, z: pos.z, yBase: caja.placaY, escala });
    caja.raiz.add(b.grupo);
    botones.set(spec.id, b);
  };

  ['SYNTH', 'SHAPE', 'PROG', 'REPLICA', 'CFG'].forEach((txt, i) => {
    agregarBoton({ id: `vista_${i}`, texto: txt, px: 64 + i * 80, py: 46, anchoPx: 76, altoPx: 21, altura: 0.036, activo: i === estado.vista, fuentePx: 26 });
  });
  agregarBoton({ id: 'setup', texto: 'SETUP', px: 484, py: 46, anchoPx: 64, altoPx: 21, altura: 0.036, fuentePx: 26 });
  agregarBoton({ id: 'play', texto: 'PLAY', px: 794, py: 46, anchoPx: 46, altoPx: 21, altura: 0.036, activo: true, fuentePx: 24 });
  agregarBoton({ id: 'stop', texto: 'STOP', px: 844, py: 46, anchoPx: 46, altoPx: 21, altura: 0.036, fuentePx: 24 });
  ['MASKED', 'ALT', 'REL'].forEach((txt, i) => {
    agregarBoton({ id: `pluck_${i}`, texto: txt, px: 368, py: 94 + i * 24, anchoPx: 54, altoPx: 17, altura: 0.032, activo: i === 0, fuentePx: 24 });
  });
  agregarBoton({ id: 'legato', texto: 'LEGATO', px: 890, py: 94, anchoPx: 56, altoPx: 17, altura: 0.032, activo: true, fuentePx: 24 });
  agregarBoton({ id: 'flt_lp', texto: 'LOW PASS', px: 102, py: 376, anchoPx: 76, altoPx: 18, altura: 0.032, activo: true, fuentePx: 24 });
  agregarBoton({ id: 'flt_cl', texto: 'CLASSIC', px: 184, py: 376, anchoPx: 68, altoPx: 18, altura: 0.032, fuentePx: 24 });
  agregarBoton({ id: 'flt_mt', texto: 'MOTION T', px: 262, py: 376, anchoPx: 72, altoPx: 18, altura: 0.032, fuentePx: 24 });
  agregarBoton({ id: 'flt_ad', texto: 'ADAPTIVE', px: 344, py: 376, anchoPx: 74, altoPx: 18, altura: 0.032, fuentePx: 24 });
  agregarBoton({ id: 'flt_sc', texto: 'OCT', px: 408, py: 376, anchoPx: 40, altoPx: 18, altura: 0.032, activo: true, fuentePx: 24 });
  agregarBoton({ id: 'ph_cl', texto: 'CLASSIC', px: 96, py: 494, anchoPx: 66, altoPx: 18, altura: 0.032, fuentePx: 24 });
  agregarBoton({ id: 'ph_sp', texto: 'OCT/HZ', px: 168, py: 494, anchoPx: 62, altoPx: 18, altura: 0.032, activo: true, fuentePx: 24 });
  agregarBoton({ id: 'hm_oc', texto: 'OCT UP', px: 468, py: 494, anchoPx: 60, altoPx: 18, altura: 0.032, activo: true, fuentePx: 24 });
  agregarBoton({ id: 'hm_fn', texto: 'FINAL', px: 526, py: 494, anchoPx: 48, altoPx: 18, altura: 0.032, fuentePx: 24 });
  agregarBoton({ id: 'lfo_sh', texto: 'SINE', px: 838, py: 496, anchoPx: 54, altoPx: 18, altura: 0.032, activo: true, fuentePx: 24 });
  agregarBoton({ id: 'lfo_gl', texto: 'GLOBAL', px: 904, py: 496, anchoPx: 60, altoPx: 18, altura: 0.032, fuentePx: 24 });

  const faders = new Map();
  const agregarFader = (spec) => {
    const pos = uiA3D(spec.px, spec.py, ANCHO, ALTO, escala);
    const f = crearFader3D(THREE, { ...spec, x: pos.x, z: pos.z, yBase: caja.placaY, escala });
    caja.raiz.add(f.grupo);
    faders.set(spec.id, f);
    estado.faders[spec.id] = spec.valor;
  };

  agregarFader({ id: 'lhp', px: 58, py: 118, altoPx: 62, anchoPx: 8, fino: true, valor: 0.72 });
  [0.65, 0.44, 0.28].forEach((v, i) => agregarFader({ id: `sub_${i}`, px: 81 + i * 11, py: 118, altoPx: 62, anchoPx: 8, fino: true, valor: v }));
  [0.52, 0.58, 0.68, 0.74, 0.62, 0.55, 0.66, 0.72, 0.58, 0.46].forEach((v, i) => agregarFader({ id: `eq_${i}`, px: 144 + i * 13.5, py: 118, altoPx: 62, anchoPx: 8, fino: true, valor: v }));
  [0.95, 0.84, 0.76, 0.68, 0.62, 0.55, 0.48, 0.44, 0.36, 0.3, 0.24, 0.18].forEach((v, i) => agregarFader({ id: `hm_${i}`, px: 56 + i * 11.5, py: 212, altoPx: 60, anchoPx: 8, fino: true, valor: v }));
  agregarFader({ id: 'nivel', px: 654, py: 164, altoPx: 140, anchoPx: 13, valor: 0.74 });
  agregarFader({ id: 'bend', px: 878, py: 178, altoPx: 118, anchoPx: 11, fino: true, valor: 0.5 });
  agregarFader({ id: 'detune', px: 902, py: 178, altoPx: 118, anchoPx: 11, fino: true, valor: 0.58 });
  [0.68, 0.32, 0.48, 0.4].forEach((v, i) => agregarFader({ id: `uni_${i}`, px: 918 + i * 23, py: 338, altoPx: 66, anchoPx: 10, fino: true, valor: v }));

  const perillas = new Map();
  PERILLAS_REPLICA.forEach((p) => {
    const pos = uiA3D(p.px, p.py, ANCHO, ALTO, escala);
    const perilla = crearPerilla3D(THREE, { id: p.id, etiqueta: p.etiqueta, x: pos.x, z: pos.z, yBase: caja.placaY, diametroPx: p.tam, escala, valor: p.valor, hero: !!p.hero });
    caja.raiz.add(perilla.grupo);
    perillas.set(p.id, perilla);
  });

  const posTeclado = uiA3D(ANCHO / 2, 738, ANCHO, ALTO, escala);
  const teclado = crearTeclado3D(THREE, { xCentro: posTeclado.x, zCentro: posTeclado.z, anchoPx: 1072, altoPx: 92, yBase: caja.placaY, escala });
  caja.raiz.add(teclado.grupo);

  const acordes = [[50, 57, 60, 64, 69], [48, 55, 59, 62, 67], [53, 57, 60, 64, 67], [45, 52, 55, 59, 64]];
  let idxAcorde = 0;
  let acumAcorde = 0;
  let acumEsp = 0;
  let filtroSucio = false;

  const aplicarAcorde = (idx) => {
    teclado.limpiar();
    acordes[idx % acordes.length].forEach((m) => teclado.setNota(m, true));
  };
  aplicarAcorde(0);

  return {
    raiz: caja.raiz,
    W: caja.W,
    D: caja.D,
    H: caja.H,
    matPlaca: caja.matPlaca,
    estado,
    perillas,
    faders,
    botones,
    teclado,
    fijarPerilla: (id, valor) => {
      const p = perillas.get(id);
      if (!p) return;
      estado.valores[id] = Math.max(0, Math.min(1, valor));
      p.setValor(estado.valores[id]);
      if (id.startsWith('filtro_')) filtroSucio = true;
    },
    fijarFader: (id, valor) => {
      const f = faders.get(id);
      if (!f) return;
      estado.faders[id] = Math.max(0, Math.min(1, valor));
      f.setValor(estado.faders[id]);
    },
    manejarClick: (hit) => {
      const u = hit?.object?.userData;
      if (!u) return null;
      if (u.tipo === 'tecla') {
        teclado.setNota(u.midi, true);
        setTimeout(() => teclado.setNota(u.midi, false), 280);
        return { tipo: 'tecla', midi: u.midi };
      }
      if (u.tipo === 'boton') {
        if (u.id.startsWith('vista_')) {
          const k = Number(u.id.split('_')[1]);
          estado.vista = k;
          [0, 1, 2, 3, 4].forEach((i) => botones.get(`vista_${i}`)?.setActivo(i === k));
        } else if (u.id.startsWith('pluck_')) {
          const k = Number(u.id.split('_')[1]);
          [0, 1, 2].forEach((i) => botones.get(`pluck_${i}`)?.setActivo(i === k));
        } else {
          const b = botones.get(u.id);
          b?.setActivo(!b.isActivo());
        }
        return { tipo: 'boton', id: u.id };
      }
      return null;
    },
    setDemoActiva: (on) => {
      estado.demoActiva = !!on;
      if (!on) teclado.limpiar();
    },
    tick: (t, dt) => {
      for (const [, b] of botones) b.tick(dt);
      teclado.tick(dt);
      if (estado.demoActiva) {
        acumAcorde += dt;
        if (acumAcorde >= 2.2) {
          acumAcorde = 0;
          idxAcorde = (idxAcorde + 1) % acordes.length;
          aplicarAcorde(idxAcorde);
        }
      }
      acumEsp += dt;
      if (acumEsp >= 0.085) {
        acumEsp = 0;
        pintarEspectroReplica(ectx, lienzoEsp.width, lienzoEsp.height, estado, t);
        pantallaEsp.actualizar();
      }
      if (filtroSucio) {
        pintarFiltroReplica(flctx, lienzoFlt.width, lienzoFlt.height, estado);
        pantallaFlt.actualizar();
        filtroSucio = false;
      }
    },
  };
}
