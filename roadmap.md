# Roadmap — Wandorius

**Renombrado 2026-12-02:** este proyecto (antes «Sorfeld», carpeta `SORFELD`) pasa a **Wandorius**; el proyecto de escritorio que ocupaba ese nombre es ahora **Wandori.OS**. Crate, binario, base de datos y migraciones usan `wandorius`. Los `VST3_CLASS_ID` de los cuatro plugins conservan el prefijo `Sorfeld`: son identificadores que las DAW ya tienen guardados y cambiarlos rompería sus proyectos.

**Contexto.** Plataforma web de Wandorius (backend Axum/SQLx sobre `glory-rs` y frontend React) para licencias, descargas y suscripción de los plugins VST. Corre en staging en la VPS 89 (puerto 3108) y se publica en la VPS 66; el portátil solo edita y versiona. Meta abierta: MVP promocionable de Fase 1 del plan maestro.

## Siguiente bloque

- [ ] `SF-135` — **Prueba real E2E contra staging (FL Studio + Reaper + `pluginval`).** La prueba automática `#[ignore]` de `plugin-base/src/licencia/e2e.rs` ya pasó contra el staging (2026-12-02); falta el recorrido a mano en las dos DAW y `pluginval`. Depende solo de la usuaria: el resto del bloque 1.3 está cerrado y `SF-141` también.

## Pendientes

- [ ] `SF-148` — **Migrar los 12 `sqlx::query_as` a `query_as!` con caché offline.** Sentinel marca `sqlx-query-as-sin-macro` en cada archivo que se toca (4 en `catalogo.rs`, heredados de la base). La macro exige BD en compilación y la imagen Docker compila sin ella, así que el criterio de hecho incluye `cargo sqlx prepare` versionado en `.sqlx/` y el build de la imagen en verde.

## Bloqueos

- `SF-142` (credenciales de lanzamiento), `SF-143` (tag `v1.0.0`) y `SF-144` (deploy a producción) son de la usuaria por §3 de `AGENTS.md`: dominio, Stripe live, R2, SMTP y par Ed25519 definitivo.
- El túnel público `wandorius-dev.wandori.us` no está configurado: publicar es de la usuaria. Mientras tanto el staging responde en `127.0.0.1:3108` por el túnel SSH del taller.
- **Modo imagen de producción, ya preparado:** `Dockerfile` + `.github/workflows/docker.yml` publican `ghcr.io/1ndoryu/wandori-us:sha-<short>` (ya publicado `sha-5edacf6`, paquete público) y Coolify hace pull (`rust-image-stack`).
- **R2 listo de código, pendiente de un bucket real:** `STORAGE_MODE=s3` hace PUT y entrega por URL prefirmada de 5 minutos en `src/almacen.rs`; firmas y recorrido HTTP probados contra `botocore` (`SF-147`). Para usarlo en producción falta el bucket y sus claves (`SF-142`).
- Runbook, envs y rollback: `Agente/documentacion/despliegue/despliegue-produccion-wandori-us-2026-12-03.md`.

## Planes activos

- `Agente/planes/plan-wandori-us-2026-12-01.md` — plan maestro de Wandorius, Fase 1 (bloques 1.1 a 1.4). Bloques 1.1 y 1.2 cerrados (evidencia en `Agente/completados/tareas-2026-12-01.md` y en los `Agente/completados/` de cada proyecto de plugin); bloques 1.3 y 1.4 (salvo lo reservado a la usuaria) cerrados; queda `SF-135`.
