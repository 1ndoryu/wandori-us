/**
 * Escena unificada de la página de inicio de Wandorius (`escena-wandorius-3d.mjs`).
 */

import {
  dprSeguro,
  fijarFondoDocumento,
  medidasVentana,
  pestanaOculta,
  suscribirVentana,
} from '../adapters/dom3d.mjs';
import {
  APARIENCIA_DEFECTO,
  aplicarAparienciaMateriales,
  crearEntornoEstudio,
  crearSombraFlotante,
} from './nucleo/base-vst-3d.mjs';

const TECLAS_BAJA = 'zsxdcvgbhnjm,'.split('');
const TECLAS_ALTA = 'q2w3er5t6y7ui'.split('');

export function crearEscenaWandorius(THREE, OrbitControls, opciones) {
  const { canvas, catalogo, bancoAudio, apariencia = {}, alCambiarVst } = opciones;

  const ap = { ...APARIENCIA_DEFECTO, ...apariencia };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'default' });
  const winInit = medidasVentana();
  renderer.setPixelRatio(dprSeguro(ap.dprMax));
  renderer.setSize(winInit.ancho, winInit.alto);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = ap.exposicion;

  const scene = new THREE.Scene();
  scene.environment = crearEntornoEstudio(THREE, renderer);

  const camera = new THREE.PerspectiveCamera(34, winInit.aspecto, 0.1, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 5.0;
  controls.maxDistance = 30;
  controls.maxPolarAngle = Math.PI * 0.86;
  controls.enablePan = false;

  scene.add(new THREE.HemisphereLight(0xffffff, 0xc8c8ce, 0.78));

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.55);
  keyLight.position.set(5.2, 10.5, 5.8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 26;
  const d = 5.8;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0003;
  keyLight.shadow.normalBias = 0.015;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xeef3ff, 0.7);
  rimLight.position.set(-7.5, 5.5, -6.5);
  scene.add(rimLight);

  const pivoteFlotar = new THREE.Group();
  scene.add(pivoteFlotar);

  const instancias = new Map();
  let indice = 0;
  let activo = null;
  let sombra = null;
  let desplazamientoX = 0;

  function obtenerOInstanciar(idx) {
    const meta = catalogo[idx];
    if (instancias.has(meta.slug)) return instancias.get(meta.slug);
    const vst = meta.crearVst(THREE, { grosor: ap.grosorCaja });
    vst.setDemoActiva?.(false);
    vst.teclado?.limpiar();
    aplicarAparienciaMateriales(THREE, ap, vst.matPlaca);
    vst.raiz.visible = false;
    pivoteFlotar.add(vst.raiz);
    instancias.set(meta.slug, vst);
    return vst;
  }

  function encuadreHero(vst) {
    if (!vst) return;
    const { aspecto } = medidasVentana();
    const factorTam = Math.max(vst.W / 8.0, vst.D / 5.15);
    const k = Math.max(1, 1.48 / aspecto) * ap.distanciaCamara * factorTam;
    camera.position.set(0.35 * k, 7.5 * k, 8.2 * k);
    controls.target.set(0, -0.08, 0.12);
  }

  function mostrar(nuevoIdx, direccion = 1) {
    const n = catalogo.length;
    const siguienteIdx = ((nuevoIdx % n) + n) % n;
    if (activo) activo.raiz.visible = false;
    indice = siguienteIdx;
    activo = obtenerOInstanciar(indice);
    activo.raiz.visible = true;

    if (!sombra) {
      sombra = crearSombraFlotante(THREE, activo.W, activo.D);
      scene.add(sombra.plano);
    }

    desplazamientoX = direccion * 2.4;
    pivoteFlotar.position.x = desplazamientoX;
    encuadreHero(activo);
    renderer.shadowMap.needsUpdate = true;
    alCambiarVst?.(catalogo[indice], indice, n);
  }

  mostrar(0, 0);

  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let controlArrastrado = null;
  let ultimoY = 0;
  const punteroNdc = { x: 0, y: 0 };

  let activoHasta = performance.now() + 1400;
  const despertar = () => { activoHasta = performance.now() + 800; };

  function actualizarMouse(e) {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    punteroNdc.x = mouse.x;
    punteroNdc.y = mouse.y;
  }

  function dispararTecla(midi) {
    if (!activo) return;
    const slug = catalogo[indice].slug;
    activo.teclado?.setNota(midi, true);
    bancoAudio?.tocarNota(slug, midi, 0.85);
    despertar();
    renderer.shadowMap.needsUpdate = true;
    setTimeout(() => {
      activo?.teclado?.setNota(midi, false);
      renderer.shadowMap.needsUpdate = true;
    }, 260);
  }

  canvas.addEventListener('pointerdown', (e) => {
    despertar();
    actualizarMouse(e);
    if (!activo) return;
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(activo.raiz.children, true);
    const hit = hits.find((h) => h.object.userData?.tipo);
    if (!hit) return;

    const { tipo, id, midi } = hit.object.userData;
    if (tipo === 'tecla' && midi !== undefined) {
      dispararTecla(midi);
      return;
    }
    if (tipo === 'perilla' && activo.perillas?.has(id)) {
      const obj = activo.perillas.get(id);
      obj.setActivo(true);
      controlArrastrado = { tipo: 'perilla', obj };
      ultimoY = e.clientY;
      controls.enabled = false;
      renderer.shadowMap.needsUpdate = true;
      return;
    }
    if (tipo === 'fader' && activo.faders?.has(id)) {
      const obj = activo.faders.get(id);
      obj.setActivo(true);
      controlArrastrado = { tipo: 'fader', obj };
      ultimoY = e.clientY;
      controls.enabled = false;
      renderer.shadowMap.needsUpdate = true;
      return;
    }
    const ev = activo.manejarClick?.(hit);
    if (ev) {
      if (ev.midi !== undefined) bancoAudio?.tocarNota(catalogo[indice].slug, ev.midi, 0.8);
      renderer.shadowMap.needsUpdate = true;
    }
  });

  const mapaTeclas = {};
  TECLAS_BAJA.forEach((k, i) => { mapaTeclas[k] = 48 + i; });
  TECLAS_ALTA.forEach((k, i) => { mapaTeclas[k] = 60 + i; });

  const limpiarSuscripciones = [
    suscribirVentana('pointermove', (e) => {
      actualizarMouse(e);
      despertar();
      if (!controlArrastrado || !activo) return;
      const dy = ultimoY - e.clientY;
      ultimoY = e.clientY;
      const nv = controlArrastrado.obj.getValor() + dy * 0.0055;
      if (controlArrastrado.tipo === 'perilla') activo.fijarPerilla?.(controlArrastrado.obj.id, nv);
      else activo.fijarFader?.(controlArrastrado.obj.id, nv);
      renderer.shadowMap.needsUpdate = true;
    }),
    suscribirVentana('pointerup', () => {
      if (!controlArrastrado) return;
      controlArrastrado.obj.setActivo(false);
      controlArrastrado = null;
      controls.enabled = true;
    }),
    suscribirVentana('keydown', (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (['INPUT', 'TEXTAREA'].includes(e.target?.tagName)) return;
      if (e.key === 'ArrowRight') { mostrar(indice + 1, 1); despertar(); return; }
      if (e.key === 'ArrowLeft') { mostrar(indice - 1, -1); despertar(); return; }
      const midi = mapaTeclas[e.key.toLowerCase()];
      if (midi !== undefined) dispararTecla(midi);
    }),
    suscribirVentana('wheel', despertar, { passive: true }),
    suscribirVentana('resize', () => {
      const m = medidasVentana();
      camera.aspect = m.aspecto;
      camera.updateProjectionMatrix();
      renderer.setSize(m.ancho, m.alto);
      encuadreHero(activo);
    }),
  ];

  let ultimoRender = 0;
  let tiempoSim = 0;
  let acumSombra = 0;
  let rafId = 0;
  let destruida = false;

  function animar(ahora) {
    if (destruida) return;
    rafId = requestAnimationFrame(animar);
    if (pestanaOculta() || !activo) {
      ultimoRender = ahora;
      return;
    }
    const interactivo = ahora < activoHasta || !!controlArrastrado || Math.abs(desplazamientoX) > 0.02;
    const intervaloMin = interactivo ? 16 : Math.round(1000 / Math.max(12, ap.fpsReposo));
    if (ultimoRender && ahora - ultimoRender < intervaloMin) return;
    const dt = ultimoRender ? Math.min(0.05, (ahora - ultimoRender) / 1000) : 0.016;
    ultimoRender = ahora;
    tiempoSim += dt;
    const t = tiempoSim;

    desplazamientoX += (0 - desplazamientoX) * Math.min(1, dt * 10);
    pivoteFlotar.position.x = desplazamientoX;

    const ampF = ap.flotar;
    const yFloat = Math.sin(t * 1.15) * 0.13 * ampF;
    pivoteFlotar.position.y += (yFloat - pivoteFlotar.position.y) * Math.min(1, dt * 6);
    const rx = (0.05 * Math.sin(t * 0.82) - punteroNdc.y * 0.07) * ampF;
    const rz = (0.04 * Math.cos(t * 0.71) - punteroNdc.x * 0.07) * ampF;
    pivoteFlotar.rotation.x += (rx - pivoteFlotar.rotation.x) * Math.min(1, dt * 4);
    pivoteFlotar.rotation.z += (rz - pivoteFlotar.rotation.z) * Math.min(1, dt * 4);

    if (sombra) {
      const s = 1 - yFloat * 0.28;
      sombra.plano.scale.set(s, s, 1);
      sombra.plano.position.x = desplazamientoX * 0.7;
    }

    acumSombra += dt;
    if (acumSombra >= 0.125) {
      acumSombra = 0;
      renderer.shadowMap.needsUpdate = true;
    }

    activo.tick?.(t, dt);
    controls.update();
    renderer.render(scene, camera);
  }
  rafId = requestAnimationFrame(animar);

  return {
    siguiente: () => { mostrar(indice + 1, 1); despertar(); },
    anterior: () => { mostrar(indice - 1, -1); despertar(); },
    irA: (i) => { mostrar(i, i >= indice ? 1 : -1); despertar(); },
    actual: () => catalogo[indice],
    destruir: () => {
      destruida = true;
      cancelAnimationFrame(rafId);
      limpiarSuscripciones.forEach((fn) => fn());
      controls.dispose();
      renderer.dispose();
    },
    setApariencia: (parcial = {}) => {
      Object.assign(ap, parcial);
      if (parcial.fondo) fijarFondoDocumento(ap.fondo);
      if (parcial.exposicion !== undefined) renderer.toneMappingExposure = ap.exposicion;
      if (parcial.distanciaCamara !== undefined) encuadreHero(activo);
      for (const [, v] of instancias) aplicarAparienciaMateriales(THREE, ap, v.matPlaca);
      renderer.shadowMap.needsUpdate = true;
    },
  };
}
