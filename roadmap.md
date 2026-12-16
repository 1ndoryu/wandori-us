# Roadmap — Wandorius

**Renombrado 2026-12-02:** este proyecto (antes «Sorfeld», carpeta `SORFELD`) pasa a **Wandorius**; el proyecto de escritorio que ocupaba ese nombre es ahora **Wandori.OS**. Crate, binario, base de datos y migraciones usan `wandorius`. Los `VST3_CLASS_ID` de los cuatro plugins conservan el prefijo `Sorfeld`: son identificadores que las DAW ya tienen guardados y cambiarlos rompería sus proyectos.

**Contexto.** Plataforma web de Wandorius (backend Axum/SQLx sobre `glory-rs` y frontend React) para licencias, descargas y suscripción de los plugins VST. Corre en staging en la VPS 89 (puerto 3108) y se publica en la VPS 66; el portátil solo edita y versiona. Meta abierta: MVP promocionable de Fase 1 del plan maestro.

## Siguiente bloque

- [ ] `SF-135` — **Prueba real E2E contra staging (FL Studio + Reaper + `pluginval`).** La prueba automática `#[ignore]` de `plugin-base/src/licencia/e2e.rs` ya pasó contra el staging (2026-12-02); falta el recorrido a mano en las dos DAW y `pluginval`. Depende solo de la usuaria: el resto del bloque 1.3 está cerrado y `SF-141` también.

## Pendientes

- [ ] `12CA-12b` — **Test de integración de dos renovaciones.** En `tests/licencias.rs`: activar, renovar, guardar el `refresh_token` nuevo que devuelve el servidor y renovar otra vez. Hecho cuando la segunda renovación no da `401 DEVICE_UNKNOWN` contra una base real.
- [ ] `12CA-10b` — **Lectura de los reportes desde administración.** `POST /api/reports` ya guarda en `error_reports` con tope de 8 KiB (`Agente/completados/tareas-2026-12-12-reportes.md`); falta `GET /api/admin/reports` y `PATCH` para marcar estado con `X-Admin-Token`, la vista `/admin/reports`, el `openapi` y el cliente regenerado. Hecho cuando un reporte enviado por el plugin se lee desde la web.
- [ ] `12CA-13` — **Pruebas de trial y suscripción por admin.** `POST /api/admin/test-license` con `X-Admin-Token` y allowlist `TEST_LICENSE_EMAILS`: `reset_trial`, `set_subscription` y `revoke_devices`; más `scripts/prueba-licencia.mjs`. Hecho cuando alternar trial vencido, suscripción activa y revocada se hace en segundos.
- [ ] `12CA-14` — **Stripe correcto y E2E.** `current_period_end` con respaldo en `items.data[0]`, `invoice.paid` actualizando el periodo, y recorrido real en Test Mode (checkout, webhooks, portal, cancelación y `past_due`). Hecho con la prueba de extremo a extremo y las credenciales live son de la usuaria.
- [ ] `12CA-17` — **Prueba E2E de actualización real.** Subir `0.1.1`, ver el aviso, descargar con cuenta verificada, instalar en `C:\Program Files\Common Files\VST3` y comprobar que FL Studio carga la versión nueva. Hecho con el recorrido completo anotado.
- [ ] `SF-150` — **Verificar `wandori.us` en el proveedor de correo y fijar el remitente del dominio.** Hoy Brevo manda como `noreply@nakomi.studio` porque Resend rechaza `wandori.us` con 550. Criterio: un alta en producción llega a un buzón real con `From: Wandorius <noreply@wandori.us>`.
- [ ] `SF-149` — **Migrar los 8 `sqlx::query_as` restantes a `query_as!`.** `catalogo.rs` ya lo está y `.sqlx/` se versiona; quedan `auth.rs`, `mod.rs` y `plugin.rs`. Sentinel los marca en cuanto se toque uno de esos archivos. Criterio: `cargo check` offline con `SQLX_OFFLINE=true` en verde tras regenerar la caché en la 89.

- [ ] `16CA-1` — **Bajar a cero los 142 hallazgos de `sentinela check --all`.** Plan: `../Agente/planes/plan-hallazgos-productos-2026-12-16.md` (ola 3). Bloques en orden: seguridad (10), async/red/BD (51), estructura (31), CSS (48), front (2). Hecho cuando `sentinela check --all` da 0, la compilación o el type-check pasan y las pruebas de lo tocado están en verde. · prioridad: media · urgencia: normal

## Bloqueos

- `SF-142` (credenciales de lanzamiento) y `SF-143` (tag `v1.0.0`) son de la usuaria por §3 de `AGENTS.md`: dominio verificado en el proveedor de correo, Stripe live, R2 y par Ed25519 definitivo.
- **Pendiente de correo:** `wandori.us` no está verificado ni en Resend ni en Brevo; hoy `MAIL_MODE=smtp` sale por Brevo con remitente `noreply@nakomi.studio`. Verificar el dominio y poner `MAIL_FROM=Wandorius <noreply@wandori.us>`.
- El túnel público `wandorius-dev.wandori.us` no está configurado: publicar es de la usuaria. Mientras tanto el staging responde en `127.0.0.1:3108` por el túnel SSH del taller.
- **Producción publicada:** https://wandori.us sirve `sha-c8291c8` (sitio Coolify `wandorius`, `nkcsww0koc08kos40csc08gs`). Cada push a `main` que toque código publica un tag nuevo y `deploy-service --image` lo pone en marcha. Smoke E2E y límites en `Agente/completados/tareas-2026-12-03.md` (`SF-144`).
- **R2 listo de código, pendiente de un bucket real:** `STORAGE_MODE=s3` hace PUT y entrega por URL prefirmada de 5 minutos en `src/almacen.rs`; firmas y recorrido HTTP probados contra `botocore` (`SF-147`). Para usarlo en producción falta el bucket y sus claves (`SF-142`).
- Runbook, envs y rollback: `Agente/documentacion/despliegue/despliegue-produccion-wandori-us-2026-12-03.md`.

## Planes activos

- `../Agente/planes/plan-vst-estabilidad-rendimiento-telemetria-2026-12-12.md` — fase 3 y 4: `12CA-12` (servidor) y el enlace de descargas de `12CA-16` cerrados el 2026-12-12 (evidencia en `Agente/completados/tareas-2026-12-12.md`); abiertos `12CA-10`, `12CA-12b`, `12CA-13`, `12CA-14` y `12CA-17`.
- `Agente/planes/plan-wandori-us-2026-12-01.md` — plan maestro de Wandorius, Fase 1 (bloques 1.1 a 1.4). Bloques 1.1 y 1.2 cerrados (evidencia en `Agente/completados/tareas-2026-12-01.md` y en los `Agente/completados/` de cada proyecto de plugin); bloques 1.3 y 1.4 (salvo lo reservado a la usuaria) cerrados; queda `SF-135`.

- `../Agente/planes/plan-hallazgos-productos-2026-12-16.md` — `16CA-1` — bajar a cero los hallazgos del gate; ola 3.
