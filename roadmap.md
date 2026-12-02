# Roadmap — SORFELD

**Contexto.** Plataforma web de Sorfeld (backend Axum/SQLx sobre `glory-rs` y frontend React) para licencias, descargas y suscripción de los plugins VST. Corre en staging en la VPS 89 (puerto 3108) y se publica en la VPS 66; el portátil solo edita y versiona. Meta abierta: MVP promocionable de Fase 1 del plan maestro.

## Siguiente bloque

- [ ] `SF-131` — **`plugin-base/src/licencia.rs` + overlay React y bypass limpio en los 3 plugins de Fase 1.** Bloque 1.3 del plan maestro; sus dependencias (`SF-111`, `SF-124`) ya están cerradas.

## Pendientes

- [ ] `SF-112` — **Eliminar ventanas shell en los 4 standalone y en la plantilla.** `windows_subsystem = "windows"` en release y auditoría de `Command::new`.
- [ ] `SF-113` — **Dejar `Pulso` 100 % local (módulo `ssh` tras feature apagada).**
- [ ] `SF-114` — **Unificar metadatos Sorfeld, SemVer y `CHANGELOG.md` en los 4 plugins.**
- [ ] `SF-132` — **Endurecimiento release en `editor.rs` (sin DevTools, `[profile.release]`).**
      · depende-de: SF-131
- [ ] `SF-133` — **`actualizador.rs` + badge en `BarraVentana`.**
      · depende-de: SF-127
- [ ] `SF-134` — **`release-plugin.mjs` + instalador Windows por plugin.**
      · depende-de: SF-115, SF-133
- [ ] `SF-135` — **Prueba real E2E contra staging (FL Studio + Reaper + `pluginval`).** La prueba automática `#[ignore]` de `plugin-base/src/licencia/e2e.rs` ya pasó contra el staging (2026-12-02); falta el recorrido a mano en las dos DAW y `pluginval`.
      · depende-de: SF-134
- [ ] `SF-145` — **Conmutador EN/ES en el frontend.** Las páginas van solo en inglés; el correo y el changelog ya traen los dos idiomas. Cerrado `SF-141` (router y páginas reales, ver `Agente/completados/tareas-2026-12-02.md`).
      · depende-de: SF-141

## Bloqueos

- `SF-142` (credenciales de lanzamiento), `SF-143` (tag `v1.0.0`) y `SF-144` (deploy a producción) son de la usuaria por §3 de `AGENTS.md`: dominio, Stripe live, R2, SMTP y par Ed25519 definitivo.
- El túnel público `sorfeld-dev.wandori.us` no está configurado: publicar es de la usuaria. Mientras tanto el staging responde en `127.0.0.1:3108` por el túnel SSH del taller.

## Planes activos

- `Agente/planes/plan-sorfeld-2026-12-01.md` — plan maestro de Sorfeld, Fase 1 (bloques 1.1 a 1.4). Bloques 1.1 y 1.2 cerrados (evidencia en `Agente/completados/tareas-2026-12-01.md` y en los `Agente/completados/` de cada proyecto de plugin); sigue el bloque 1.3.
