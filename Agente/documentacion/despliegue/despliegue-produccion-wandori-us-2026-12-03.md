# Despliegue de Wandorius en `wandori.us` (VPS 66, Coolify)

Preparado el 2026-12-03. **Nada de esto está desplegado**: `SF-144` (deploy) y
`SF-142` (credenciales reales) siguen reservados a la usuaria por `AGENTS.md` §3.

## Ruta elegida y por qué

`ghcr.io/1ndoryu/wandori-us:sha-<short>` (GitHub Actions) → Coolify hace `pull`
del tag fijo con el template `rust-image-stack`. Es el patrón de `pulse`.

Descartado el `buildMode: builder` del manager: sus plantillas
`Dockerfile.rust*` son para proyectos glory-rs (clonan el framework, compilan
`glory-backend`, esperan `content/` y parten de `rust:1.87`, por debajo del
mínimo 1.89 que exigen `uuid`/`chrono` de este `Cargo.lock`). Wandorius no
declara `glory-rs` en `Cargo.toml` y su binario es `wandorius`. Tampoco se
toca el manager: el camino por imagen ya existe (`new --image`,
`deploy-service --image`).

## Artefactos del repo

| Archivo | Para qué |
|---|---|
| `Dockerfile` | 3 etapas: `node:20-slim` (`npm ci` + `npm run build`, que incluye `tsc --noEmit`) → `rust:1.99-bookworm` (`cargo build --release --locked --bin wandorius`, migraciones copiadas porque van **embebidas** por `sqlx::migrate!`) → `debian:bookworm-slim` con `curl` (healthcheck), usuario sin shell, `STATIC_DIR=/app/dist`, `HOST=0.0.0.0`, `PORT=3000`. |
| `.dockerignore` | Deja fuera `.env*`, `target`, `node_modules`, `dist`, `glory-rs`, `Agente`, `uploads`. |
| `.github/workflows/docker.yml` | Push a `main` que toque código → build `linux/amd64` → `ghcr.io/1ndoryu/wandori-us:sha-<short>`. |

Validación ya hecha en la 89: `cargo build --release --locked --bin wandorius`
en verde y `docker build` de la imagen completa (etapas de Node y Rust).

**Publicado el 2026-12-03:** push a `main` (`5edacf6`) → workflow `docker` en
verde (2m07s) → `ghcr.io/1ndoryu/wandori-us:sha-c8291c8`, y el paquete de GHCR
(`wandori-us`) quedó **público** (comprobado con la API), así que la 66 lo
descarga sin login. Si algún día se hiciera privado, haría falta
`registry-login` del manager en la VPS.

En el ensayo, `docker run --rm` sin entorno falla con «falta la variable de
entorno SESSION_SECRET»: es el contrato de `src/config.rs`, no un defecto de la
imagen.

## Entorno (contrato de `src/config.rs`)

Obligatorias, sin default:
`DATABASE_URL`, `SESSION_SECRET` (≥ 32; producción ≥ 64), `ED25519_PRIVATE_KEY_B64`
(base64 de la semilla de 32 bytes), `ADMIN_RELEASE_TOKEN` (≥ 32).

Con default: `HOST`, `PORT`, `PUBLIC_BASE_URL`, `STATIC_DIR`, `UPLOADS_DIR`,
`ED25519_KEY_ID`, `MAIL_MODE`, `STORAGE_MODE`, `STRIPE_MODE`.

| Clave | Valor de producción | Nota |
|---|---|---|
| `HOST`, `PORT` | `0.0.0.0`, `3000` | Los inyecta el compose (están en la lista bloqueada de `sync-env push`). |
| `DATABASE_URL` | `postgres://rust_app:$SERVICE_PASSWORD_POSTGRES@postgres-<uuid>:5432/rust_db` | Idem, ya viene en el template. |
| `STATIC_DIR` | `/app/dist` | Ya en el template. |
| `UPLOADS_DIR` | `/app/uploads/releases` | Ya en la imagen (`ENV`); el deploy lo reinyecta desde Coolify. |
| `PUBLIC_BASE_URL` | `https://wandori.us` | **De él depende la cookie `Secure`** (`starts_with("https://")`). |
| `SESSION_SECRET` | 64+ bytes aleatorios | |
| `ED25519_PRIVATE_KEY_B64` | par definitivo | La pública se publica en `/.well-known/wandorius-keys.json`. |
| `ADMIN_RELEASE_TOKEN` | 32+ bytes aleatorios | `POST /api/admin/releases`. |
| `MAIL_MODE` | `smtp` | Vacío o desconocido cae en `log` **en silencio** (no manda correo). Con `smtp` exige `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS`/`MAIL_FROM`. |
| `STORAGE_MODE` | `s3` (o `local`) | `s3` con bucket R2: PUT al bucket y descarga por URL prefirmada de 5 min. Con `local`, en `/data/uploads/wandorius/releases`. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID`, `STRIPE_MODE=live` | claves live | `STRIPE_MODE=mock` solo en tests. |

`sync-env push` sin `--only` **no sube** estas claves: la lista blanca del
template rust no las incluye. Hay que nombrarlas:

```powershell
.\coolify-manager.exe sync-env push --name wandorius --only SESSION_SECRET,ED25519_PRIVATE_KEY_B64,ED25519_KEY_ID,ADMIN_RELEASE_TOKEN,MAIL_MODE,SMTP_HOST,SMTP_USER,SMTP_PASS,MAIL_FROM,STORAGE_MODE,S3_BUCKET,S3_ENDPOINT,S3_ACCESS_KEY,S3_SECRET_KEY,S3_REGION,PUBLIC_BASE_URL,STRIPE_SECRET_KEY,STRIPE_WEBHOOK_SECRET,STRIPE_PRICE_ID,STRIPE_MODE
```
(el `.env` con esos valores va por `--env-file`; nunca en el repo ni en el chat.)

## Bloqueos conocidos antes de publicar

1. **R2 implementado, sin probar contra el bucket real.** `src/almacen.rs`
   firma con SigV4 (contrastado contra `botocore`) y hace PUT y URL prefirmada;
   el recorrido HTTP completo está en `tests/r2_real.rs` contra el verificador
   de la 89. Falta el bucket y sus claves (`SF-142`). Sin ellas, `local` sobre
   `/data/uploads/wandorius/releases` (el manager ya crea `/data/uploads/<sitio>`
   con `chmod 777` y lo monta en `/app/uploads`); con `local`, los instaladores
   no sobreviven a un cambio de host.
2. **Pago real sin probar**: sin las claves live de Stripe no se puede verificar
   el checkout; queda para `SF-144`.
3. **`Cargo.lock` estaba desfasado** (le faltaban las dev-deps `tower` y
   `http-body-util` de la entrada `wandorius`): `--locked` fallaba. Corregido el
   2026-12-03 con `cargo metadata` de la 89; la etapa Rust del Dockerfile usa
   `--locked` y ya compila.

## Runbook (ejecutado el 2026-12-03; resultado en `Agente/completados/tareas-2026-12-03.md`)

1. **Credenciales** (`SF-142`): `.env` de producción con las claves de arriba. El del 2026-12-03 vive en `C:/tmp/wandorius-prod/.env`, fuera del repo y de Mutagen; `MAIL_MODE=smtp` con Brevo y remitente `noreply@nakomi.studio` mientras `wandori.us` no esté verificado (`SF-150`).
2. **Imagen**: ya publicada, `ghcr.io/1ndoryu/wandori-us:sha-c8291c8`
   (paquete público). Cada push a `main` que toque código publica un tag nuevo.
3. **Sitio** (una vez):
   ```powershell
   .\coolify-manager.exe new --name wandorius --domain https://wandori.us --template rust --image ghcr.io/1ndoryu/wandori-us:sha-c8291c8 --repo-url https://github.com/1ndoryu/wandori-us.git --app-bin wandorius --frontend-dir frontend --skip-theme
   ```
   `new` guarda `repoLocal: null` y no hace deploy: el flujo sigue con
   `deploy-service`, que sube el compose y arranca.
4. **Envs**: `sync-env push --only …` (arriba) desde el `.env` de producción.
5. **Deploy**:
   ```powershell
   .\coolify-manager.exe deploy-service --name wandorius
   ```
   Este comando re-sincroniza el compose desde `rust-image-stack.yaml` (con
   `imageRef`, `HEALTH_PATH=/api/health`), fuerza el bind mount de uploads,
   reinyecta las envs de Coolify, desplegará y esperará el health.
6. **DNS**: comprobado el 2026-12-03 — `wandori.us` ya es `A 66.94.100.241` y
   **proxied** en Cloudflare; hoy da `526` porque no hay origen con certificado
   válido (nada sirve ese host). Con el deploy, Traefik emite el certificado y
   deja de dar 526. Ojo: `api.wandori.us` (también proxied) es el WordPress
   viejo (`sitio "wandori"` del manager, stack `csoc88c0gw8kc4cwcwosc48s`) y no
   se toca; no mezclarlo con el sitio nuevo.
7. **Smoke**: `certbot`/Traefik emite el certificado al primer hit HTTPS;
   `GET /api/health` debe dar `db: "ok"`; registro → email → login; subida de un
   release con `POST /api/admin/releases`; descarga por `/api/downloads/:id`.

## Rollback

Fijar `imageRef` en settings.json al tag anterior y `deploy-service --name
wandorius --image ghcr.io/1ndoryu/wandori-us:sha-anterior` (la imagen previa
sigue en caché de la 66; el swap es de segundos). Nunca `:latest`.
