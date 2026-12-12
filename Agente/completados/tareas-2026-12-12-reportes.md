# Ingesta de reportes de error — 2026-12-12

`12CA-10`, parte del servidor: el destino de `POST /api/reports`.

## Qué cambió

- Migración `0004_error_reports.sql`: tabla `error_reports` (`tipo`, `mensaje`, `producto`, `slug`, `version`,
  `so`, `recibido_at`) con tope de 2000 en `mensaje` y lista cerrada de tipos. Sin relación con `users`: un
  plugin sin licencia también reporta.
- `rutas/reportes.rs`: `POST /api/reports` sin sesión, cuerpo máximo de 8 KiB (`DefaultBodyLimit`), mensaje
  saneado en el servidor (caracteres de control fuera y `C:\Users\<x>` → `<usuario>`), tipo por defecto
  `error`, textos opcionales acotados. Responde `201 {"id": …}` o `400 {error, detalle}`.
- Ruta montada en `rutas/mod.rs` sin tocar las existentes.

## Prueba

- `node scripts/run-cargo.mjs test --test reportes --env=DATABASE_URL=…`: **4 pasan, 0 fallan** (válido guardado
  y saneado, sin tipo, cuatro cuerpos inválidos con sus 400/413, y `/api/plugins` + `/api/health` en pie).
- Servidor real en la 89 sobre `127.0.0.1:4399` con la base de desarrollo: `curl` válido `201` y fila en la
  tabla; `400` para mensaje vacío, tipo desconocido y 2001 caracteres; `413` para 9 KiB; `GET /api/plugins`
  seguía en `200`.

## Lo que falta (`12CA-10b`)

`GET /api/admin/reports` y `PATCH` para marcar estado, con `X-Admin-Token`, más la vista de administración y el
OpenAPI. No entra en este bloque.
