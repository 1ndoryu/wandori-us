# Roadmap — SORFELD

**Contexto.** Plataforma web de Sorfeld (backend Axum/SQLx sobre `glory-rs` y frontend React) para licencias, descargas y suscripción de los plugins VST. Corre en staging en la VPS 89 (puerto 3108) y se publica en la VPS 66; el portátil solo edita y versiona. Meta abierta: MVP promocionable de Fase 1 del plan maestro.

## Siguiente bloque

- [ ] `SF-111` — **Migrar `nih-plug` a bindings VST3 MIT + `cargo-deny`.** Bloque 1.1 del plan maestro: `plugin-base/deny.toml` y los 4 `Cargo.lock` sin `vst3-sys` GPLv3.

## Pendientes

- [ ] `SF-112` — **Eliminar ventanas shell en los 4 standalone y en la plantilla.** `windows_subsystem = "windows"` en release y auditoría de `Command::new`.
- [ ] `SF-113` — **Dejar `Pulso` 100 % local (módulo `ssh` tras feature apagada).**
- [ ] `SF-114` — **Unificar metadatos Sorfeld, SemVer y `CHANGELOG.md` en los 4 plugins.**
- [ ] `SF-115` — **`plugin-base/scripts/probar-plugin.mjs` + `pluginval`.**
- [ ] `SF-131` — **`plugin-base/src/licencia.rs` + overlay React y bypass limpio en los 3 plugins de Fase 1.**
      · depende-de: SF-111, SF-124
- [ ] `SF-132` — **Endurecimiento release en `editor.rs` (sin DevTools, `[profile.release]`).**
      · depende-de: SF-131
- [ ] `SF-133` — **`actualizador.rs` + badge en `BarraVentana`.**
      · depende-de: SF-127
- [ ] `SF-134` — **`release-plugin.mjs` + instalador Windows por plugin.**
      · depende-de: SF-115, SF-133
- [ ] `SF-135` — **Prueba real E2E contra staging (FL Studio + Reaper + `pluginval`).**
      · depende-de: SF-134
- [ ] `SF-141` — **Frontend minimalista EN/ES con la escena 3D.** Páginas `/`, `/login`, `/register`, `/verify`, `/reset-password`, `/auth/plugin`, `/account`, `/downloads`, `/changelog`, `/legal/*`. La landing 3D ya está escrita en `frontend/src/`; faltan las páginas de cuenta y los enlaces con el cliente generado.
      · depende-de: SF-127

## Bloqueos

- `SF-142` (credenciales de lanzamiento), `SF-143` (tag `v1.0.0`) y `SF-144` (deploy a producción) son de la usuaria por §3 de `AGENTS.md`: dominio, Stripe live, R2, SMTP y par Ed25519 definitivo.
- El túnel público `sorfeld-dev.wandori.us` no está configurado: publicar es de la usuaria. Mientras tanto el staging responde en `127.0.0.1:3108` por el túnel SSH del taller.

## Planes activos

- `Agente/planes/plan-sorfeld-2026-12-01.md` — `SF-121` — plan maestro de Sorfeld, Fase 1 (bloques 1.1 a 1.4).
