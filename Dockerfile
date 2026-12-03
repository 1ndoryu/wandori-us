# syntax=docker/dockerfile:1
# Producción de Wandorius: se compila FUERA de la VPS 66 (GitHub Actions → GHCR)
# y Coolify solo hace pull del tag fijo `sha-<short>` (patrón `rust-image-stack`).
# Compilar en la VPS productiva reinició dockerd el 2026-09-20 (11 sitios caídos).
#
# No usa las plantillas `Dockerfile.rust*` del manager: Wandorius no es un
# proyecto glory-rs (Cargo.toml no declara el submódulo, no hay `glory-backend`
# ni `content/`, y las dependencias piden Rust ≥ 1.89 mientras el template fija
# 1.87). Por eso tampoco pasa por `build-laptop`.
#
# Contexto de build: la raíz de este repo. Imagen final: linux/amd64.

# ── Front ──────────────────────────────────────────────────────────────────
FROM node:20-slim AS front

WORKDIR /build
# Lockfile primero: la capa de dependencias solo se rehace si cambia.
COPY frontend/package.json frontend/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY frontend/ ./
# `npm run build` = `tsc --noEmit && vite build`; un error de tipos rompe el
# build, que es justo lo que se quiere antes de publicar.
RUN npm run build

# ── Backend ────────────────────────────────────────────────────────────────
# 1.99 = la misma versión con la que compila el taller; uuid/chrono exigen ≥ 1.89.
FROM rust:1.99-bookworm AS back

WORKDIR /build
# Sin `pkg-config`/`libssl-dev`: todo el TLS es rustls y Cargo.lock no tiene openssl.
COPY Cargo.toml Cargo.lock ./
COPY .sqlx/ .sqlx/
# Las consultas usan `query_as!`, que valida el SQL al compilar contra una base de
# datos. En la imagen no hay ninguna: se compila con la caché `.sqlx/` versionada
# (`cargo sqlx prepare`, regenerada desde la 89 cuando cambia una consulta).
ENV SQLX_OFFLINE=true
# Precompilar dependencias con un main vacío acelera los rebuilds del código propio.
RUN mkdir -p src \
    && printf 'fn main() {}' > src/main.rs \
    && touch src/lib.rs \
    && cargo build --release --locked \
    && rm -rf src
COPY src ./src
COPY migrations ./migrations
# Las migraciones van EMBEBIDAS por `sqlx::migrate!("./migrations")`: deben estar
# en /build cuando compila rust/estado.rs, no solo en la imagen final.
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/build/target \
    cargo build --release --locked --bin wandorius \
    && mkdir -p /binaries \
    && cp target/release/wandorius /binaries/wandorius

# ── Runtime ────────────────────────────────────────────────────────────────
FROM debian:bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

# appuser sin shell: el servicio no necesita escribir fuera de /app/uploads.
RUN useradd -r -s /bin/false appuser
WORKDIR /app
COPY --from=back /binaries/wandorius /app/wandorius
COPY --from=front /build/dist /app/dist
# Coolify monta en este punto /data/uploads/wandorius (chmod 777 ya desde el host;
# el entrypoint del manager lo rehace). Se crea aquí para que el contenedor pueda
# subir releases aunque el volumen no esté montado.
RUN mkdir -p /app/uploads/releases && chown -R appuser:appuser /app

USER appuser
# HOST/PORT/DATABASE_URL los inyecta el compose; STATIC_DIR apunta al front copiado.
ENV HOST=0.0.0.0 \
    PORT=3000 \
    STATIC_DIR=/app/dist \
    UPLOADS_DIR=/app/uploads/releases \
    RUST_LOG=info

EXPOSE 3000
# HEALTHCHECK en el compose (rust-image-stack), no aquí: el manager ya exige curl.
CMD ["/app/wandorius"]
