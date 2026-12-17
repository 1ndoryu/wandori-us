// Router y utilidades compartidas por los manejadores. Cada submodulo agrupa un
// trozo del contrato §3.2: `auth` (cuentas), `plugin` (licencias), `billing`
// (Stripe) y `catalogo` (plugins, releases y descargas).

pub mod auth;
pub mod billing;
pub mod catalogo;
pub mod plugin;
pub mod reportes;

use crate::error::{Api, Resultado};
use crate::estado::Estado;
use crate::licencia;
use crate::sesion;
use axum::extract::{DefaultBodyLimit, Request, State};
use axum::http::{HeaderMap, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, post};
use axum::{Json, Router};
use axum_extra::extract::cookie::CookieJar;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use chrono::{DateTime, Utc};
use rand::RngCore;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::net::IpAddr;
use tower_http::services::{ServeDir, ServeFile};
use tower_http::trace::TraceLayer;
use uuid::Uuid;

/// Cupo del plan: tres equipos activos por cuenta.
pub const MAX_DISPOSITIVOS: i64 = 3;

pub fn router(estado: Estado) -> Router {
    // El front se sirve desde el mismo puerto que la API; cualquier ruta que no
    // sea un archivo cae en `index.html` para que el router de React funcione.
    let dir = estado.cfg.static_dir.trim_end_matches('/').to_string();
    let estaticos = ServeDir::new(&dir)
        .append_index_html_on_directories(true)
        .fallback(ServeFile::new(format!("{dir}/index.html")));

    // Las escrituras pasan por `rate_limit`; las lecturas y las cuentas quedan
    // fuera porque las cuentas ya llaman a `limitar` en cada manejador.
    let escrituras = Router::new()
        // Licencias y dispositivos
        .route("/api/auth/plugin/authorize", post(plugin::autorizar))
        .route("/api/auth/plugin/exchange", post(plugin::canjear))
        .route("/api/licenses/refresh", post(plugin::renovar))
        // Suscripción
        .route("/api/billing/checkout", post(billing::checkout))
        .route("/api/billing/portal", post(billing::portal))
        .route("/api/webhooks/stripe", post(billing::webhook))
        // Reportes de error de los plugins (12CA-10): cuerpo pequeño y sin sesión.
        .route(
            "/api/reports",
            post(reportes::recibir).layer(DefaultBodyLimit::max(8 * 1024)),
        )
        .route(
            "/api/admin/releases",
            // Un instalador de 30 MB en base64 pasa de los 2 MB por defecto.
            post(catalogo::subir_release).layer(DefaultBodyLimit::max(80 * 1024 * 1024)),
        )
        .route_layer(middleware::from_fn_with_state(estado.clone(), rate_limit));

    Router::new()
        .route("/api/health", get(salud))
        .route("/.well-known/wandorius-keys.json", get(plugin::claves))
        // Cuentas
        .route("/api/auth/register", post(auth::registro))
        .route("/api/auth/verify-email", post(auth::verificar_correo))
        .route("/api/auth/login", post(auth::entrar))
        .route("/api/auth/logout", post(auth::salir))
        .route("/api/auth/forgot-password", post(auth::olvide))
        .route("/api/auth/reset-password", post(auth::nueva_clave))
        .route("/api/me", get(auth::yo))
        // Dispositivos (lectura y revocación)
        .route("/api/devices", get(plugin::dispositivos))
        .route("/api/devices/:id", delete(plugin::revocar))
        // Catálogo y descargas
        .route("/api/plugins", get(catalogo::plugins))
        .route("/api/releases/latest", get(catalogo::ultima))
        .route("/api/plugins/:slug/changelog", get(catalogo::changelog))
        .route("/api/downloads/:artifact_id", get(catalogo::descargar))
        .merge(escrituras)
        .fallback_service(estaticos)
        .layer(TraceLayer::new_for_http())
        .with_state(estado)
}

/// Limitador de peticiones de escritura: mismas reglas por IP que `limitar`.
async fn rate_limit(State(e): State<Estado>, peticion: Request, siguiente: Next) -> Response {
    if let Err(err) = limitar(&e, peticion.headers()) {
        return err.into_response();
    }
    siguiente.run(peticion).await
}

/// Health del plan: `db: "ok"` solo si Postgres responde. Nunca devuelve 500:
/// con la BD caída la respuesta útil sigue siendo 503 + JSON de estado.
async fn salud(State(e): State<Estado>) -> (StatusCode, Json<Value>) {
    let consulta = sqlx::query_scalar::<_, i32>("SELECT 1").fetch_one(&e.bd);
    match tokio::time::timeout(std::time::Duration::from_secs(3), consulta).await {
        Ok(Ok(_)) => (StatusCode::OK, Json(json!({ "status": "ok", "db": "ok" }))),
        Ok(Err(err)) => {
            tracing::error!("health: la BD no responde: {err}");
            (StatusCode::SERVICE_UNAVAILABLE, Json(json!({ "status": "degraded", "db": "error" })))
        }
        Err(_) => (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "status": "degraded", "db": "timeout" })),
        ),
    }
}

// ─── Utilidades compartidas ──────────────────────────────────────────────────

/// Cuenta de la sesión, tal y como la ve el cliente. `password_hash` no se
/// selecciona: no debe poder salir por un `SELECT *` descuidado.
#[derive(sqlx::FromRow, serde::Serialize, Clone)]
pub struct Usuario {
    pub id: Uuid,
    pub email: String,
    pub email_verified_at: Option<DateTime<Utc>>,
    pub preferred_locale: String,
    pub role: String,
}

pub async fn usuario_actual(e: &Estado, jar: &CookieJar) -> Resultado<Usuario> {
    let id = sesion::exigir(&e.cfg.session_secret, jar)?;
    sqlx::query_as::<_, Usuario>(
        "SELECT id, email, email_verified_at, preferred_locale, role FROM users WHERE id = $1",
    )
    .bind(id)
    .fetch_optional(&e.bd)
    .await?
    .ok_or_else(|| Api::no_autorizado("NO_SESSION", "la cuenta ya no existe"))
}

/// Estado de licencia del usuario ahora mismo, con el fin del trial para
/// rellenar `trial_until` en el lease.
pub struct Licencia {
    pub estado: licencia::Estado,
    pub hasta: Option<DateTime<Utc>>,
    pub fin_trial: Option<DateTime<Utc>>,
}

pub async fn evaluar_licencia(e: &Estado, usuario: Uuid) -> Resultado<Licencia> {
    let sub = sqlx::query_as::<_, (String, Option<DateTime<Utc>>)>(
        "SELECT status, current_period_end FROM subscriptions WHERE user_id = $1",
    )
    .bind(usuario)
    .fetch_optional(&e.bd)
    .await?;
    let activa = matches!(&sub, Some((s, _)) if s == "active");
    let fin_periodo = sub.and_then(|(_, fin)| fin);
    let fin_trial = sqlx::query_scalar::<_, DateTime<Utc>>(
        "SELECT ends_at FROM trials WHERE user_id = $1 AND revoked_at IS NULL",
    )
    .bind(usuario)
    .fetch_optional(&e.bd)
    .await?;

    let (estado, hasta) = licencia::calcular(activa, fin_periodo, fin_trial, Utc::now());
    Ok(Licencia { estado, hasta, fin_trial })
}

/// IP para el contador de intentos. Se lee de las cabeceras que ponen el túnel y
/// Cloudflare; el backend escucha en 127.0.0.1, así que no llega tráfico directo
/// que pueda falsificarlas.
pub fn ip_cliente(cabeceras: &HeaderMap) -> IpAddr {
    for nombre in ["cf-connecting-ip", "x-real-ip", "x-forwarded-for"] {
        if let Some(valor) = cabeceras.get(nombre).and_then(|v| v.to_str().ok()) {
            let primero = valor.split(',').next().unwrap_or("").trim();
            if let Ok(ip) = primero.parse() {
                return ip;
            }
        }
    }
    IpAddr::from([0, 0, 0, 0])
}

pub fn limitar(e: &Estado, cabeceras: &HeaderMap) -> Resultado<()> {
    if e.limite.permite(ip_cliente(cabeceras)) {
        return Ok(());
    }
    Err(Api::nueva(
        StatusCode::TOO_MANY_REQUESTS,
        "RATE_LIMITED",
        "demasiados intentos seguidos; espera unos minutos",
    ))
}

/// Dominios desechables básicos del plan. No es una lista exhaustiva: se puede
/// ampliar con la que mantiene cualquier proveedor de bloqueo sin tocar el código.
const DESECHABLES: &[&str] = &[
    "mailinator.com",
    "10minutemail.com",
    "guerrillamail.com",
    "tempmail.com",
    "yopmail.com",
    "trashmail.com",
    "sharklasers.com",
    "getnada.com",
    "dispostable.com",
    "maildrop.cc",
    "temp-mail.org",
    "throwawaymail.com",
    "mailnesia.com",
    "spam4.me",
];

/// Normaliza y valida el correo: minúsculas, sin espacios, con dominio real y
/// fuera de la lista de temporales.
pub fn correo_valido(bruto: &str) -> Resultado<String> {
    let correo = bruto.trim().to_lowercase();
    let (local, dominio) = correo
        .split_once('@')
        .ok_or_else(|| Api::mala_peticion("correo no válido"))?;
    let forma_ok = !local.is_empty()
        && dominio.contains('.')
        && !dominio.starts_with('.')
        && !dominio.ends_with('.')
        && correo.len() <= 254
        && !correo.contains(char::is_whitespace);
    if !forma_ok {
        return Err(Api::mala_peticion("correo no válido"));
    }
    if DESECHABLES.contains(&dominio) {
        return Err(Api::mala_peticion("no se admiten correos temporales"));
    }
    Ok(correo)
}

pub fn token_aleatorio() -> String {
    let mut bytes = [0u8; 32];
    rand::rngs::OsRng.fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

pub fn sha256_hex(datos: &[u8]) -> String {
    hex::encode(Sha256::digest(datos))
}

pub fn base64url_sha256(datos: &[u8]) -> String {
    URL_SAFE_NO_PAD.encode(Sha256::digest(datos))
}

/// Comparación en tiempo constante para tokens y firmas cortas.
pub fn constante_igual(a: &str, b: &str) -> bool {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

/// La cookie lleva `Secure` solo cuando el sitio público es https; en
/// `http://127.0.0.1` el navegador descartaría una cookie `Secure`.
pub fn cookie_segura(e: &Estado) -> bool {
    e.cfg.public_base_url.starts_with("https://")
}

/// Enlace absoluto para los correos.
pub fn enlace(e: &Estado, ruta: &str) -> String {
    format!("{}{ruta}", e.cfg.public_base_url)
}

// ─── Contraseñas (Argon2id) ─────────────────────────────────────────────────

use argon2::password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::Argon2;

/// Argon2id tarda decenas de milisegundos a propósito: va en `spawn_blocking`
/// para no parar el reactor mientras se atienden otras peticiones.
pub async fn hashear(clave: String) -> Resultado<String> {
    tokio::task::spawn_blocking(move || {
        let sal = SaltString::generate(&mut OsRng);
        Argon2::default()
            .hash_password(clave.as_bytes(), &sal)
            .map(|h| h.to_string())
    })
    .await
    .map_err(Api::interno)?
    .map_err(|err| Api::interno(format!("argon2: {err}")))
}

pub async fn verificar_clave(clave: String, hash: String) -> Resultado<bool> {
    tokio::task::spawn_blocking(move || match PasswordHash::new(&hash) {
        Ok(parsed) => Argon2::default().verify_password(clave.as_bytes(), &parsed).is_ok(),
        Err(_) => false,
    })
    .await
    .map_err(Api::interno)
}
