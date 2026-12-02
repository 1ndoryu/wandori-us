#!/usr/bin/env node

/* Genera `frontend/src/api/wandorius.ts` desde `openapi/openapi.yaml` con Orval, y
 * refresca `frontend/package-lock.json` cuando cambian las dependencias.
 *
 * [por que en la VPS] El portátil no instala ni ejecuta node_modules pesados
 * (AGENTS §1): instalar Orval, generar y volver es trabajo de la 89. Pero la
 * réplica es unidireccional (Mutagen laptop→89), así que lo generado allí se
 * borraría en segundos si la sesión sigue viva. El viaje es el mismo que ya usa
 * `rcargo` para `Cargo.lock`: pausar la sesión, ejecutar, traer el archivo y
 * reanudar siempre (finally).
 *
 * Los dos archivos se versionan. `frontend/src/api/cliente.ts` (el mutador) se
 * escribe a mano y Orval no lo toca.
 *
 * Uso:
 *   node scripts/codegen.mjs            genera el cliente Tipado
 *   node scripts/codegen.mjs --lock     refresca package-lock.json desde package.json
 *   node scripts/codegen.mjs --seco     enseña qué se ejecutaría, sin tocar nada
 */

import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RCARGO_DIR = path.resolve(RAIZ, '..', 'workspace-manager', 'scripts', 'remoto');
const rcargo = await import(pathToFileURL(path.join(RCARGO_DIR, 'rcargo.mjs')).href);

const seco = process.argv.includes('--seco');
const modoLock = process.argv.includes('--lock');
const CONTRATO = 'openapi/openapi.yaml';
const LOCK = 'frontend/package-lock.json';
// `tags-split` escribe un directorio entero (un archivo por tag y `model/`).
const GENERADO = 'frontend/src/api/generated';

if (!modoLock && !existsSync(path.join(RAIZ, CONTRATO))) {
  console.error(`codegen: falta ${CONTRATO}`);
  process.exit(1);
}
if (!modoLock && !existsSync(path.join(RAIZ, LOCK))) {
  // [por que] Sin lock, `npm ci` no existe y cada corrida resolvería otra versión
  // de Orval: el cliente cambiaría sin que cambie el contrato.
  console.error(`codegen: falta ${LOCK}; ejecuta antes: node scripts/codegen.mjs --lock`);
  process.exit(1);
}

const config = rcargo.cargarConfig();
const proyecto = rcargo.detectarProyecto(RAIZ);
const sesion = rcargo.nombreSesion(proyecto);
const mutagen = config.sync?.binario || 'mutagen';
const dirRemoto = path.posix.join(config.dirRemotoBase, proyecto);
const correr = (bin, args) => spawnSync(bin, args, { cwd: RAIZ, stdio: 'inherit' }).status ?? 1;

// fnm no entra en un ssh no interactivo: sin este PATH, `npm` da 127 en la 89.
const PATH_NODE = 'export PATH="$HOME/.local/share/fnm/aliases/default/bin:$PATH"; ';

function plan() {
  if (modoLock) {
    // Solo el lock: no se toca node_modules, no hace falta `npm ci`.
    return {
      orden: `${PATH_NODE}cd ${dirRemoto} && npm --prefix frontend install --package-lock-only --no-audit --no-fund`,
      traer: [LOCK],
    };
  }
  // `npm ci` una sola vez por lock; la marca (su sha256) vive en node_modules, que no viaja.
  const orden = [
    `${PATH_NODE}cd ${dirRemoto}`,
    `h=$(sha256sum ${LOCK} | cut -d' ' -f1)`,
    `if [ "$(cat frontend/node_modules/.taller-lock-sha256 2>/dev/null)" != "$h" ]; then ` +
      `npm --prefix frontend ci && echo "$h" > frontend/node_modules/.taller-lock-sha256; fi`,
    'npm --prefix frontend run codegen',
  ].join(' && ');
  return { orden, traer: [GENERADO] };
}

const { orden, traer } = plan();

if (seco) {
  console.log(`codegen --seco: se ejecutaría en ${config.host}:${dirRemoto}\n  ${orden}\n  y se traería: ${traer.join(', ')}`);
  process.exit(0);
}

if (correr(mutagen, ['sync', 'flush', sesion]) !== 0) {
  console.error(`codegen: no se pudo sincronizar la sesión ${sesion}`);
  process.exit(1);
}
if (correr(mutagen, ['sync', 'pause', sesion]) !== 0) {
  console.error(`codegen: no se pudo pausar la sesión ${sesion}`);
  process.exit(1);
}

let estado = 1;
try {
  estado = correr('ssh', rcargo.argsSsh(config, ['bash', '-lc', rcargo.shQuote(orden)]));
  if (estado !== 0) {
    console.error('codegen: la orden falló en la VPS; el portátil no cambia');
  } else {
    for (const archivo of traer) {
      const origen = `${config.host}:${dirRemoto}/${archivo}`;
      const destino = path.join(RAIZ, archivo);
      // `scp -r` sobre un destino que ya existe anida la carpeta
      // (`generated/generated`), así que se borra antes. Solo cae dentro lo
      // generado; `src/api/cliente.ts` está un nivel arriba y no se toca.
      rmSync(destino, { recursive: true, force: true });
      if (correr('scp', ['-r', '-o', 'BatchMode=yes', origen, destino]) !== 0) {
        console.error(`codegen: no se pudo traer ${archivo} de la VPS`);
        estado = 1;
      }
    }
  }
} finally {
  correr(mutagen, ['sync', 'resume', sesion]);
}
process.exit(estado);
