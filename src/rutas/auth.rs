// Cuentas: registro con verificación por correo, login/logout, recuperación de
// contraseña y `GET /api/me`. Los tokens de correo se guardan solo como
// `sha256` hex (§3.1): quien lea la BD no puede reutilizarlos.

use super::{
    cookie_segura, correo_valido, enlace, hashear, limitar, sha256_hex, token_aleatorio,
    usuario_actual, verificar_clave, Usuario,
};
use crate::correo::{enviar, Aviso};
use crate::error::{cod, Api, Resultado};
use crate::estado::Estado;
use crate::sesion;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use axum_extra::extract::cookie::CookieJar;
use chrono::{DateTime, Duration, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

/// Un día para confirmar el correo, 30 minutos para la contraseña: el enlace de
/// reset es el más peligroso si se reenvía por correo.
const VERIFICAR_HORAS: i64 = 24;
const RESET_MINUTOS: i64 = 30;

#[derive(Deserialize)]
pub struct Registro {
    email: String,
    password: String,
    locale: Option<String>,
    /// Ruta a la que volver tras confirmar (`/auth/plugin?…`). Solo interna.
    volver: Option<String>,
}

pub async fn registro(
    State(e): State<Estado>,
    cabeceras: HeaderMap,
    Json(cuerpo): Json<Registro>,
) -> Resultado<Response> {
    limitar(&e, &cabeceras)?;
    let email = correo_valido(&cuerpo.email)?;
    if cuerpo.password.chars().count() < 8 {
        return Err(Api::mala_peticion("la contraseña debe tener al menos 8 caracteres"));
    }
    let locale = match cuerpo.locale.as_deref() {
        Some("es") => "es",
        _ => "en",
    };

    let hash = hashear(cuerpo.password).await?;
    // `ON CONFLICT DO NOTHING` + 201 igual: no se filtra si el correo ya existía.
    let id = sqlx::query_scalar::<_, Uuid>(
        "INSERT INTO users (email, password_hash, preferred_locale)
         VALUES ($1, $2, $3)
         ON CONFLICT (email) DO NOTHING
         RETURNING id",
    )
    .bind(&email)
    .bind(&hash)
    .bind(locale)
    .fetch_optional(&e.bd)
    .await?;

    match id {
        Some(id) => {
            emitir_token(&e, id, "verify_email", Duration::hours(VERIFICAR_HORAS), volver_interno(cuerpo.volver.as_deref())).await?
        }
        None => tracing::info!(correo = %email, "registro repetido: se ignora sin decirlo al cliente"),
    }
    Ok((StatusCode::CREATED, Json(json!({ "ok": true }))).into_response())
}

/// Crea un token de un solo uso, guarda su sha256 y manda el enlace.
async fn emitir_token(
    e: &Estado,
    usuario: Uuid,
    proposito: &'static str,
    vida: Duration,
    volver: Option<&str>,
) -> Resultado<()> {
    let token = token_aleatorio();
    sqlx::query(
        "INSERT INTO email_tokens (user_id, purpose, token_hash, expires_at)
         VALUES ($1, $2, $3, $4)",
    )
    .bind(usuario)
    .bind(proposito)
    .bind(sha256_hex(token.as_bytes()))
    .bind(Utc::now() + vida)
    .execute(&e.bd)
    .await?;

    let ruta = match proposito {
        // `volver` viaja dentro del enlace: tras confirmar, la web vuelve al plugin que la abrió.
        "verify_email" => match volver {
            Some(v) => format!("/auth/verify?token={token}&volver={}", urlencode(v)),
            None => format!("/auth/verify?token={token}"),
        },
        _ => format!("/auth/reset?token={token}"),
    };
    let destino = enlace(e, &ruta);
    let aviso = if proposito == "verify_email" {
        Aviso::Verificar { enlace: &destino }
    } else {
        Aviso::Recuperar { enlace: &destino }
    };
    let para = sqlx::query_scalar::<_, String>("SELECT email FROM users WHERE id = $1")
        .bind(usuario)
        .fetch_one(&e.bd)
        .await?;
    // Un fallo de SMTP no debe hacer fallar el registro: el usuario puede pedir
    // otro enlace y el error real es del proveedor, no del alta.
    if let Err(err) = enviar(&e.cfg.mail, &para, aviso).await {
        tracing::error!("no se pudo enviar el correo a {para}: {err}");
    }
    Ok(())
}

#[derive(Deserialize)]
pub struct Token {
    token: String,
}

pub async fn verificar_correo(
    State(e): State<Estado>,
    jar: CookieJar,
    cabeceras: HeaderMap,
    Json(cuerpo): Json<Token>,
) -> Resultado<Response> {
    limitar(&e, &cabeceras)?;
    let usuario = usuario_de_token(&e, &cuerpo.token, "verify_email").await?;
    sqlx::query("UPDATE users SET email_verified_at = NOW(), updated_at = NOW() WHERE id = $1")
        .bind(usuario)
        .execute(&e.bd)
        .await?;
    marcar_usado(&e, &cuerpo.token, "verify_email").await?;
    // Confirmar el correo deja la sesión iniciada: el plugin que abrió la web continúa sin volver a escribir
    // la contraseña, y es el mismo permiso que ya da el enlace (llegó al buzón de la usuaria).
    let jar = jar.add(sesion::cookie(&e.cfg.session_secret, usuario, cookie_segura(&e)));
    Ok((jar, Json(json!({ "ok": true }))).into_response())
}

/// Devuelve el usuario dueño de un token vigente y sin usar.
async fn usuario_de_token(e: &Estado, token: &str, proposito: &str) -> Resultado<Uuid> {
    sqlx::query_scalar::<_, Uuid>(
        "SELECT user_id FROM email_tokens
         WHERE token_hash = $1 AND purpose = $2
           AND used_at IS NULL AND expires_at > NOW()",
    )
    .bind(sha256_hex(token.as_bytes()))
    .bind(proposito)
    .fetch_optional(&e.bd)
    .await?
    .ok_or_else(|| Api::mala_peticion("enlace caducado o ya usado"))
}

async fn marcar_usado(e: &Estado, token: &str, proposito: &str) -> Resultado<()> {
    sqlx::query(
        "UPDATE email_tokens SET used_at = NOW()
         WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL",
    )
    .bind(sha256_hex(token.as_bytes()))
    .bind(proposito)
    .execute(&e.bd)
    .await?;
    Ok(())
}

#[derive(Deserialize)]
pub struct Credenciales {
    email: String,
    password: String,
}

pub async fn entrar(
    State(e): State<Estado>,
    cabeceras: HeaderMap,
    jar: CookieJar,
    Json(cuerpo): Json<Credenciales>,
) -> Resultado<Response> {
    limitar(&e, &cabeceras)?;
    let email = cuerpo.email.trim().to_lowercase();
    let fila = sqlx::query_as::<_, (Uuid, Option<String>, Option<DateTime<Utc>>, String)>(
        "SELECT id, password_hash, email_verified_at, preferred_locale FROM users WHERE email = $1",
    )
    .bind(&email)
    .fetch_optional(&e.bd)
    .await?;

    // Mismo error para cuenta inexistente y contraseña mala: no se enumera.
    let (id, hash, verificado, locale) = fila.ok_or_else(clave_incorrecta)?;
    let hash = hash.ok_or_else(clave_incorrecta)?;
    if !verificar_clave(cuerpo.password, hash).await? {
        return Err(clave_incorrecta());
    }
    if verificado.is_none() {
        return Err(Api::prohibido(cod::EMAIL_NOT_VERIFIED, "confirma tu correo antes de entrar"));
    }

    let usuario = Usuario { id, email, email_verified_at: verificado, preferred_locale: locale, role: "user".into() };
    let jar = jar.add(sesion::cookie(&e.cfg.session_secret, id, cookie_segura(&e)));
    Ok((jar, Json(json!({ "user": usuario }))).into_response())
}

fn clave_incorrecta() -> Api {
    Api::no_autorizado("BAD_CREDENTIALS", "correo o contraseña incorrectos")
}

pub async fn salir(jar: CookieJar) -> Response {
    // 204 sin cuerpo y la cookie vacía: cerrar sesión no necesita estar autenticado.
    (jar.add(sesion::borrar()), StatusCode::NO_CONTENT).into_response()
}

#[derive(Deserialize)]
pub struct SoloCorreo {
    email: String,
}

pub async fn olvide(
    State(e): State<Estado>,
    cabeceras: HeaderMap,
    Json(cuerpo): Json<SoloCorreo>,
) -> Resultado<Response> {
    limitar(&e, &cabeceras)?;
    let email = cuerpo.email.trim().to_lowercase();
    if let Ok(Some(id)) = sqlx::query_scalar::<_, Uuid>("SELECT id FROM users WHERE email = $1")
        .bind(&email)
        .fetch_optional(&e.bd)
        .await
    {
        emitir_token(&e, id, "reset_password", Duration::minutes(RESET_MINUTOS), None).await?;
    }
    // Siempre 200: la respuesta no debe decir si el correo existe (§3.2).
    Ok(Json(json!({ "ok": true })).into_response())
}

#[derive(Deserialize)]
pub struct Reset {
    token: String,
    new_password: String,
}

pub async fn nueva_clave(
    State(e): State<Estado>,
    cabeceras: HeaderMap,
    Json(cuerpo): Json<Reset>,
) -> Resultado<Response> {
    limitar(&e, &cabeceras)?;
    if cuerpo.new_password.chars().count() < 8 {
        return Err(Api::mala_peticion("la contraseña debe tener al menos 8 caracteres"));
    }
    let usuario = usuario_de_token(&e, &cuerpo.token, "reset_password").await?;

    let hash = hashear(cuerpo.new_password).await?;
    sqlx::query("UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1")
        .bind(usuario)
        .bind(hash)
        .execute(&e.bd)
        .await?;
    marcar_usado(&e, &cuerpo.token, "reset_password").await?;

    // Cambiar la contraseña invalida todos los refresh tokens: si alguien entró
    // con la clave filtrada, su equipo deja de renovar licencia.
    sqlx::query("UPDATE devices SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL")
        .bind(usuario)
        .execute(&e.bd)
        .await?;
    Ok(Json(json!({ "ok": true })).into_response())
}

pub async fn yo(State(e): State<Estado>, jar: CookieJar) -> Resultado<Json<Value>> {
    let usuario = usuario_actual(&e, &jar).await?;

    let trial = sqlx::query_as::<_, (DateTime<Utc>, DateTime<Utc>, Option<DateTime<Utc>>)>(
        "SELECT started_at, ends_at, revoked_at FROM trials WHERE user_id = $1",
    )
    .bind(usuario.id)
    .fetch_optional(&e.bd)
    .await?
    .map(|(inicio, fin, revocado)| json!({ "started_at": inicio, "ends_at": fin, "revoked_at": revocado }));

    let suscripcion = sqlx::query_as::<_, (String, Option<DateTime<Utc>>, bool)>(
        "SELECT status, current_period_end, cancel_at_period_end FROM subscriptions WHERE user_id = $1",
    )
    .bind(usuario.id)
    .fetch_optional(&e.bd)
    .await?
    .map(|(estado, fin, cancela)| {
        json!({ "status": estado, "current_period_end": fin, "cancel_at_period_end": cancela })
    });

    let activos = sqlx::query_scalar::<_, i64>(
        "SELECT COUNT(*) FROM devices WHERE user_id = $1 AND revoked_at IS NULL",
    )
    .bind(usuario.id)
    .fetch_one(&e.bd)
    .await?;

    Ok(Json(json!({
        "user": usuario,
        "trial": trial,
        "subscription": suscripcion,
        "active_devices_count": activos,
        "max_devices": super::MAX_DISPOSITIVOS,
    })))
}

/// Solo rutas internas: `//otro.sitio` y `https://…` se descartan para que el enlace del correo no sea un
/// redirector abierto. Cualquier cosa rara simplemente no lleva `volver`.
fn volver_interno(valor: Option<&str>) -> Option<&str> {
    valor.filter(|v| v.starts_with('/') && !v.starts_with("//") && v.len() <= 300)
}

/// Escapa un valor para la cadena de consulta (`/auth/plugin?port=…&state=…` trae `&` y `=`).
fn urlencode(v: &str) -> String {
    v.bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect()
}
