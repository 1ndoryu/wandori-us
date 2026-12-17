/**
 * Modelo 3D procedural de SEPARADOR (separador-vst).
 *
 * [por que] Se muestra el audio abierto y no la rejilla de carátulas: es la pantalla que se entiende de
 * un vistazo. Ondas de las seis pistas a la izquierda y su canal enfrente (volumen, `M`, `S`, porcentaje
 * y WAV). La serigrafía y los pintores viven en `separador-spec.mjs`; aquí solo se construye la caja 3D.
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
  FILA,
  HUECO,
  ONDAS,
  PISTAS_SEPARADOR,
  pintarOndasSeparador,
  pintarPlacaSeparador,
} from './separador-spec.mjs';

function crearLienzosSeparador(estado) {
  const lienzoFrontal = crearCanvas2d(ANCHO * DPR, ALTO * DPR);
  const fctx = lienzoFrontal.getContext('2d');
  const lienzoOndas = crearCanvas2d(ONDAS.w * DPR, ONDAS.h * DPR);
  const octx = lienzoOndas.getContext('2d');
  pintarPlacaSeparador(fctx, estado);
  pintarOndasSeparador(octx, ONDAS.w, ONDAS.h, estado);
  return { lienzoFrontal, fctx, lienzoOndas, octx };
}

function crearBotonesSeparador(THREE, caja, escala, botones) {
  const agregarBoton = (spec) => {
    const pos = uiA3D(spec.px, spec.py, ANCHO, ALTO, escala);
    const b = crearBoton3D(THREE, { ...spec, x: pos.x, z: pos.z, yBase: caja.placaY, escala });
    caja.raiz.add(b.grupo);
    botones.set(spec.id, b);
  };
  agregarBoton({ id: 'separar', texto: '+ SEPARAR', px: 1032, py: 43, anchoPx: 92, altoPx: 22, altura: 0.036, fuentePx: 22 });
  agregarBoton({ id: 'refrescar', texto: '↻', px: 1094, py: 43, anchoPx: 26, altoPx: 22, altura: 0.036, fuentePx: 26 });
  agregarBoton({ id: 'biblioteca', texto: '← BIBLIOTECA', px: 44, py: 87, anchoPx: 90, altoPx: 22, altura: 0.036, fuentePx: 20 });
  agregarBoton({ id: 'play', texto: '❚❚', px: 44, py: 116, anchoPx: 50, altoPx: 22, altura: 0.036, activo: true, fuentePx: 22 });
  PISTAS_SEPARADOR.forEach((_p, i) => {
    const y = 150 + i * (FILA + HUECO);
    agregarBoton({ id: `mudo_${i}`, texto: 'M', px: 900, py: y + 62, anchoPx: 26, altoPx: 22, altura: 0.034, fuentePx: 26 });
    agregarBoton({ id: `solo_${i}`, texto: 'S', px: 932, py: y + 62, anchoPx: 26, altoPx: 22, altura: 0.034, fuentePx: 26 });
  });
}

function crearPerillasSeparador(THREE, caja, escala, perillas) {
  PISTAS_SEPARADOR.forEach((p, i) => {
    const y = 150 + i * (FILA + HUECO);
    const pos = uiA3D(1070, y + 52, ANCHO, ALTO, escala);
    const perilla = crearPerilla3D(THREE, {
      id: `vol_${i}`,
      etiqueta: 'VOL',
      x: pos.x,
      z: pos.z,
      yBase: caja.placaY,
      diametroPx: 34,
      escala,
      valor: p.volumen,
    });
    caja.raiz.add(perilla.grupo);
    perillas.set(`vol_${i}`, perilla);
  });
}

function manejarClickSeparador(hit, ctx) {
  const { estado, botones, pintarOndas } = ctx;
  const u = hit?.object?.userData;
  if (!u || u.tipo !== 'boton') return null;
  if (u.id === 'play') {
    estado.sonando = !estado.sonando;
    botones.get('play')?.setActivo(estado.sonando);
    return { tipo: 'boton', id: u.id };
  }
  if (u.id.startsWith('mudo_') || u.id.startsWith('solo_')) {
    const [que, n] = u.id.split('_');
    const canal = estado.canales[Number(n)];
    if (que === 'mudo') canal.mudo = !canal.mudo;
    else canal.solo = !canal.solo;
    botones.get(u.id)?.setActivo(que === 'mudo' ? canal.mudo : canal.solo);
    pintarOndas();
    return { tipo: 'boton', id: u.id };
  }
  const b = botones.get(u.id);
  b?.setActivo(true);
  setTimeout(() => b?.setActivo(false), 180);
  return { tipo: 'boton', id: u.id };
}

function crearPantallaOndas(THREE, caja, escala, lienzo) {
  const pos = uiA3D(ONDAS.x + ONDAS.w / 2, ONDAS.y + ONDAS.h / 2, ANCHO, ALTO, escala);
  const pantalla = crearPantalla3D(THREE, {
    xCentro: pos.x,
    zCentro: pos.z,
    anchoPx: ONDAS.w,
    altoPx: ONDAS.h,
    yBase: caja.placaY,
    escala,
    lienzo,
  });
  caja.raiz.add(pantalla.grupo);
  return pantalla;
}

export function crearSeparador3D(THREE, opciones = {}) {
  const escala = opciones.escala ?? ESCALA_UI;
  const estado = {
    sonando: true,
    posicion: 0.34,
    largo: 214,
    demoActiva: true,
    canales: PISTAS_SEPARADOR.map((p) => ({ clave: p.clave, volumen: p.volumen, mudo: false, solo: false })),
  };

  const lienzos = crearLienzosSeparador(estado);
  const caja = construirCajaVst(THREE, {
    anchoPx: ANCHO,
    altoPx: ALTO,
    grosor: opciones.grosor,
    escala,
    nombre: 'Separador',
    serie: 'SEPARADOR // WANDORIUS // 04',
    subtituloTrasero: 'STEM SEPARATION · 6 TRACKS',
    lienzoFrontal: lienzos.lienzoFrontal,
  });

  const pantallaOndas = crearPantallaOndas(THREE, caja, escala, lienzos.lienzoOndas);
  const botones = new Map();
  crearBotonesSeparador(THREE, caja, escala, botones);
  const perillas = new Map();
  crearPerillasSeparador(THREE, caja, escala, perillas);

  const ui = { acumOnda: 0 };

  const fijarPerilla = (id, valor) => {
    const p = perillas.get(id);
    if (!p) return;
    const v = Math.max(0, Math.min(1, valor));
    p.setValor(v);
    const i = Number(id.split('_')[1]);
    estado.canales[i].volumen = v;
  };

  const pintarOndas = () => {
    pintarOndasSeparador(lienzos.octx, ONDAS.w, ONDAS.h, estado);
    pantallaOndas.actualizar();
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
    fijarPerilla,
    manejarClick: (hit) => manejarClickSeparador(hit, { estado, botones, pintarOndas }),
    // Sin teclado de piano: la demo es la propia escucha avanzando por las seis pistas.
    setDemoActiva: (on) => {
      estado.demoActiva = !!on;
      estado.sonando = !!on && estado.sonando;
      botones.get('play')?.setActivo(estado.sonando);
    },
    tick: (_t, dt) => {
      for (const [, b] of botones) b.tick(dt);
      if (!estado.sonando) return;
      estado.posicion = (estado.posicion + dt / estado.largo) % 1;
      ui.acumOnda += dt;
      // La pantalla de ondas a ~12 Hz: fluida y muy barata de subir a la GPU.
      if (ui.acumOnda >= 0.085) {
        ui.acumOnda = 0;
        pintarOndas();
      }
    },
  };
}
