CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Usuarios
CREATE TABLE users (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email             TEXT NOT NULL UNIQUE,
    password_hash     TEXT, -- Argon2id; nullable para Google OAuth en Fase 2
    email_verified_at TIMESTAMPTZ,
    preferred_locale  TEXT NOT NULL DEFAULT 'en' CHECK (preferred_locale IN ('en','es')),
    role              TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tokens de verificación de email y reset de contraseña (guardar SOLO sha256 hex)
CREATE TABLE email_tokens (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose     TEXT NOT NULL CHECK (purpose IN ('verify_email','reset_password')),
    token_hash  TEXT NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ NOT NULL,
    used_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Códigos temporales PKCE para autenticar plugins VST desde el navegador (TTL 2 min)
CREATE TABLE plugin_auth_codes (
    code_hash      TEXT PRIMARY KEY,
    user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    machine_hash   TEXT NOT NULL,
    device_name    TEXT NOT NULL,
    os_info        TEXT NOT NULL,
    code_challenge TEXT NOT NULL, -- BASE64URL(SHA256(code_verifier))
    expires_at     TIMESTAMPTZ NOT NULL,
    used_at        TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Pruebas gratuitas de 14 días (1 trial por máquina y 1 por usuario)
CREATE TABLE trials (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    machine_hash TEXT NOT NULL UNIQUE,
    started_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ends_at      TIMESTAMPTZ NOT NULL, -- started_at + INTERVAL '14 days'
    revoked_at   TIMESTAMPTZ
);

-- 5. Suscripciones Stripe (plan único 10 USD/mes)
CREATE TABLE subscriptions (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    stripe_customer_id     TEXT NOT NULL UNIQUE,
    stripe_subscription_id TEXT UNIQUE,
    status                 TEXT NOT NULL CHECK (status IN ('incomplete','active','past_due','canceled','unpaid')),
    current_period_end     TIMESTAMPTZ,
    cancel_at_period_end   BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Idempotencia estricta de webhooks Stripe
CREATE TABLE stripe_events (
    stripe_event_id TEXT PRIMARY KEY,
    event_type      TEXT NOT NULL,
    processed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Dispositivos autorizados (máximo 3 activos con revoked_at IS NULL por usuario)
CREATE TABLE devices (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    machine_hash       TEXT NOT NULL,
    device_name        TEXT NOT NULL,
    os_info            TEXT NOT NULL,
    refresh_token_hash TEXT NOT NULL UNIQUE,
    last_seen_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at         TIMESTAMPTZ,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, machine_hash)
);
CREATE INDEX idx_devices_user_active ON devices (user_id) WHERE revoked_at IS NULL;

-- 8. Catálogo de plugins Wandori.US
CREATE TABLE plugins (
    slug          TEXT PRIMARY KEY, -- 'replica','gramo','pulso','separador'
    name          TEXT NOT NULL,
    tagline_en    TEXT NOT NULL,
    tagline_es    TEXT NOT NULL,
    vst3_class_id TEXT NOT NULL UNIQUE,
    status        TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','coming_soon','hidden')),
    sort_order    INT NOT NULL DEFAULT 0
);

-- 9. Versiones y changelogs
CREATE TABLE releases (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plugin_slug   TEXT NOT NULL REFERENCES plugins(slug) ON DELETE CASCADE,
    version       TEXT NOT NULL, -- SemVer ej. '1.0.0'
    channel       TEXT NOT NULL DEFAULT 'stable' CHECK (channel IN ('stable','beta')),
    changelog_en  TEXT NOT NULL,
    changelog_es  TEXT NOT NULL,
    min_supported TEXT,
    published_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (plugin_slug, version, channel)
);

-- 10. Artefactos descargables (instaladores Windows)
CREATE TABLE release_artifacts (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    release_id   UUID NOT NULL REFERENCES releases(id) ON DELETE CASCADE,
    os_arch      TEXT NOT NULL DEFAULT 'win-x64',
    format       TEXT NOT NULL CHECK (format IN ('installer_exe','suite_exe','vst3_zip')),
    filename     TEXT NOT NULL,
    storage_key  TEXT NOT NULL,
    size_bytes   BIGINT NOT NULL,
    sha256       TEXT NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (release_id, os_arch, format)
);
