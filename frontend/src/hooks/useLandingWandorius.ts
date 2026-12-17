import { useEffect, useReducer, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { escucharVentana, esperarFuentes } from '../adapters/dom';
import { getApiPlugins } from '../api/generated/catalogo/catalogo';
import type { Plugin } from '../api/generated/model';
import { crearBancoAudio } from '../escena3d/audio-preview.mjs';
import type { EscenaWandorius, ItemCatalogoVst } from '../escena3d/escena';
import { crearEscenaWandorius } from '../escena3d/escena-wandorius-3d.mjs';
import { crearGramo3D } from '../escena3d/instrumentos/gramo-3d.mjs';
import { crearPulso3D } from '../escena3d/instrumentos/pulso-3d.mjs';
import { crearReplica3D } from '../escena3d/instrumentos/replica-3d.mjs';
import { crearSeparador3D } from '../escena3d/instrumentos/separador-3d.mjs';

export const CATALOGO: ItemCatalogoVst[] = [
  {
    slug: 'gramo',
    nombre: 'GRAMO',
    subtitulo: 'GRANULAR INSTRUMENT · CLICK KEYS TO PLAY',
    crearVst: crearGramo3D,
  },
  {
    slug: 'replica',
    nombre: 'REPLICA',
    subtitulo: 'ADDITIVE SYNTHESIZER · CLICK KEYS TO PLAY',
    crearVst: crearReplica3D,
  },
];

/**
 * Instrumentos terminados pero aún no publicados (2026-12-02): no se muestran en el catálogo
 * (ni en la portada ni en descargas) hasta que estén listos. Para publicarlos, mueve su entrada
 * a `CATALOGO` y pon su `status` en `available` (migración nueva).
 */
export const CATALOGO_PENDIENTE: ItemCatalogoVst[] = [
  {
    slug: 'pulso',
    nombre: 'PULSO',
    subtitulo: 'RHYTHMIC GROOVE ENGINE · PRESS PLAY',
    crearVst: crearPulso3D,
  },
  {
    slug: 'separador',
    nombre: 'SEPARADOR',
    subtitulo: 'STEM SEPARATION · PRESS PLAY',
    crearVst: crearSeparador3D,
  },
];

interface EstadoLanding {
  indice: number;
  errorWebGL: boolean;
  plugins: Plugin[];
}

const ESTADO_INICIAL: EstadoLanding = { indice: 0, errorWebGL: false, plugins: [] };

/**
 * Estado de la portada: qué instrumento se está viendo y si la escena 3D arrancó. La sesión y las acciones de
 * cuenta viven en las páginas (`/login`, `/account`…): la portada ya no abre modales.
 */
function montarEscena(
  canvas: HTMLCanvasElement | null,
  bancoAudio: ReturnType<typeof crearBancoAudio>,
  cancelado: () => boolean,
  alCambiarIndice: (i: number) => void,
  alFallar: () => void,
): EscenaWandorius | null {
  if (!canvas || cancelado()) return null;
  try {
    return crearEscenaWandorius(THREE, OrbitControls, {
      canvas,
      catalogo: CATALOGO,
      bancoAudio,
      alCambiarVst: (_meta: ItemCatalogoVst, i: number) => alCambiarIndice(i),
    });
  } catch (err) {
    console.warn('no se pudo montar la escena 3D', err);
    alFallar();
    return null;
  }
}

export function useLandingWandorius() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const escenaRef = useRef<EscenaWandorius | null>(null);

  const [estado, actualizar] = useReducer(
    (prev: EstadoLanding, parche: Partial<EstadoLanding>) => ({ ...prev, ...parche }),
    ESTADO_INICIAL,
  );

  useEffect(() => {
    let cancelado = false;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const bancoAudio = crearBancoAudio();
    const desbloquear = () => bancoAudio.precargar();
    const quitarPointer = escucharVentana('pointerdown', desbloquear, { once: true });
    const quitarKey = escucharVentana('keydown', desbloquear, { once: true });

    const montar = () => {
      escenaRef.current = montarEscena(
        canvasRef.current,
        bancoAudio,
        () => cancelado,
        (i) => actualizar({ indice: i }),
        () => actualizar({ errorWebGL: true }),
      );
    };
    esperarFuentes()
      .then(montar)
      .catch((err) => {
        console.warn('no se pudieron cargar las fuentes', err);
        if (!cancelado) actualizar({ errorWebGL: true });
      });

    return () => {
      cancelado = true;
      quitarPointer();
      quitarKey();
      escenaRef.current?.destruir();
      escenaRef.current = null;
    };
  }, []);

  useEffect(() => {
    getApiPlugins()
      .then((res) => {
        if (res.status === 200) actualizar({ plugins: res.data.plugins ?? [] });
      })
      .catch((err) => console.warn('no se pudo cargar el catálogo de plugins', err));
  }, []);

  const vstActual = CATALOGO[estado.indice];
  const pluginApi = estado.plugins.find((p) => p.slug === vstActual.slug);

  return { canvasRef, escenaRef, estado, vstActual, pluginApi };
}
