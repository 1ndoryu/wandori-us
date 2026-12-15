# Wandorius

Plataforma web de Wandorius: registro/licencias de los plugins VST (Replica, Gramo, Pulso y Separador), descargas y suscripción. Backend en Rust (Axum + SQLx/Postgres) sobre el framework `glory-rs` (submódulo) y frontend React + Vite.

## Estado

Bloque 1.2 cerrado: backend completo de §3.2 (cuentas, licencias Ed25519, Stripe y catálogo), contrato OpenAPI con cliente TypeScript generado y 34 pruebas de integración y unidad en verde. El frontend sigue siendo la base mínima; la landing y la cuenta son `SF-141`.

## Estructura

- `src/main.rs` — arranque: configuración, migraciones y servidor.
- `src/rutas/` — un módulo por trozo del contrato: `auth` (cuentas), `plugin` (PKCE, leases, dispositivos), `billing` (Stripe) y `catalogo` (plugins, releases, descargas).
- `src/licencia.rs` — lease firmado con Ed25519 y la regla de estado (activa, prueba, sin licencia).
- `src/sesion.rs`, `src/limite.rs`, `src/correo.rs`, `src/stripe.rs`, `src/almacen.rs` — sesión con cookie HMAC, límite por IP, correo (`log`/SMTP), Stripe y almacenamiento de artefactos (local/S3).
- `migrations/` — esquema inicial y catálogo de plugins.
- `openapi/openapi.yaml` — contrato del que se genera el cliente TypeScript.
- `scripts/codegen.mjs` — Orval en el taller: genera `frontend/src/api/generated/` y refresca el lock (`--lock`).
- `tests/` — integración sobre el router montado en memoria, con una base por prueba (`#[sqlx::test]`).
- `frontend/` — React + TypeScript (Vite); el cliente HTTP vive en `frontend/src/api/`.
- `glory-rs/` — submódulo `https://github.com/1ndoryu/glory-rs-framework.git` (rama `main`).

## Puesta en marcha

1. Copiar `.env.example` a `.env` y rellenar los valores del entorno (nunca versionar `.env`).
2. Crear la base PostgreSQL: las migraciones se aplican al arrancar (y `#[sqlx::test]` crea una base efímera por prueba).
3. Arrancar el servicio con `HOST`/`PORT` configurados; `GET /api/health` devuelve `{"status":"ok","db":"ok"}` o `503` si la BD no responde.

Según `AGENTS.md`, compilación, tests y análisis se ejecutan en el taller, nunca en el portátil. La ficha de taller, el alta en workspace-manager y el túnel de staging se registran aparte (`SF-121`).

## Contratos

El esquema SQL y los endpoints previstos están especificados en `../Agente/planes/plan-wandorius-2026-12-01.md` (§3.1 y §3.2).
