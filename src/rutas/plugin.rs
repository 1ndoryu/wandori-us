// Licencias de los VST: autorización PKCE desde el navegador, canje en el
// plugin, renovación del lease y gestión de dispositivos (§3.2 y §3.3).

use super::{
    base64url_sha256, constante_igual, evaluar_licencia, sha256_hex, token_aleatorio, usuario_actual,
    MAX_DISPOSITIVOS,
};
use crate::error::{cod, Api, Resultado};
use crate::estado::Estado;
use crate::licencia::{self, Lease};
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use axum_extra::extract::cookie::CookieJar;
use chrono::{DateTime, Duration, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::PgPool;
use uuid::Uuid;

/// Un código PKCE vive 2 minutos: es lo que tarda el plugin en canjearlo.
const CODIGO_SEGUNDOS: i64 = 120;
const TRIAL_DIAS: i64 = 14;

/// `GET /.well-known/wandorius-keys.json` — lo consumen los VST y, luego, KAMPLES.
/// Sin caché larga: una rotación de clave debe verse en minutos, no en horas.
pub async fn claves(State(e): State<Estado>) -> Response {
    let cuerpo = json!({
        "keys": [{
            "kid": e.cfg.kid,
            "alg": "EdDSA",
            "crv": "Ed25519",
            "public_key_b64url": licencia::publica_b64url(&e.cfg.firma),
        }]
    });
    ([(axum::http::header::CACHE_CONTROL, "public, max-age=300")], Json(cuerpo)).into_response()
}

#[derive(Deserialize)]
pub struct Autorizacion {
    machine_hash: String,
    device_name: String,
    os_info: String,
    code_challenge: String,
}

/// Paso 1 del flujo PKCE: el navegador tiene sesión, el plugin aún no tiene nada.
pub async fn autorizar(
    State(e): State<Estado>,
    jar: CookieJar,
    Json(cuerpo): Json<Autorizacion>,
) -> Resultado<Json<Value>> {
    let usuario = usuario_actual(&e, &jar).await?;
    if usuario.email_verified_at.is_none() {
        return Err(Api::prohibido(cod::EMAIL_NOT_VERIFIED, "confirma tu correo antes de activar"));
    }
    let machine = maquina(&cuerpo.machine_hash)?;
    let desafio = validar_desafio(&cuerpo.code_challenge)?;

    // El cupo se comprueba con la máquina ya conocida excluida: reactivar el
    // mismo equipo no debe contar como un cuarto dispositivo.
    let activos = sqlx::query_scalar::<_, i64>(
        "SELECT COUNT(*) FROM devices
         WHERE user_id = $1 AND revoked_at IS NULL AND machine_hash <> $2",
    )
    .bind(usuario.id)
    .bind(machine)
    .fetch_one(&e.bd)
    .await?;
    if activos >= MAX_DISPOSITIVOS {
        return Err(Api::prohibido(cod::DEVICE_LIMIT_REACHED, "límite de 3 dispositivos alcanzado"));
    }

    asegurar_trial(&e.bd, usuario.id, machine).await?;

    let codigo = token_aleatorio();
    sqlx::query(
        "INSERT INTO plugin_auth_codes
           (code_hash, user_id, machine_hash, device_name, os_info, code_challenge, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)",
    )
    .bind(sha256_hex(codigo.as_bytes()))
    .bind(usuario.id)
    .bind(machine)
    .bind(recortar(&cuerpo.device_name, 120))
    .bind(recortar(&cuerpo.os_info, 200))
    .bind(desafio)
    .bind(Utc::now() + Duration::seconds(CODIGO_SEGUNDOS))
    .execute(&e.bd)
    .await?;

    Ok(Json(json!({ "code": codigo })))
}

/// El trial se concede una vez por cuenta y una vez por máquina. Si la máquina
/// ya lo gastó con otra cuenta, el plan manda 409 y el plugin pide compra.
async fn asegurar_trial(bd: &PgPool, usuario: Uuid, machine: &str) -> Resultado<()> {
    let ya_tiene = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM trials WHERE user_id = $1")
        .bind(usuario)
        .fetch_one(bd)
        .await?;
    if ya_tiene > 0 {
        return Ok(());
    }
    // Una cuenta que ya pasó por Stripe no recibe prueba, ni siquiera «activa»:
    // si un cobro falla y la suscripción queda en `past_due`, mirar solo ese
    // estado regalaría 14 días justo cuando el pago no se completó.
    let suscrito = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM subscriptions WHERE user_id = $1")
        .bind(usuario)
        .fetch_one(bd)
        .await?;
    if suscrito > 0 {
        return Ok(());
    }

    let ocupada = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM trials WHERE machine_hash = $1")
        .bind(machine)
        .fetch_one(bd)
        .await?;
    if ocupada > 0 {
        return Err(Api::conflicto(
            cod::TRIAL_ALREADY_USED_ON_DEVICE,
            "esta máquina ya usó su prueba gratuita; suscríbete para activarla",
        ));
    }

    // `ON CONFLICT DO NOTHING` cubre las dos carreras posibles: dos pestañas del
    // mismo usuario y dos cuentas desde la misma máquina a la vez.
    let filas = sqlx::query(
        "INSERT INTO trials (user_id, machine_hash, ends_at)
         VALUES ($1, $2, NOW() + $3::interval)
         ON CONFLICT DO NOTHING",
    )
    .bind(usuario)
    .bind(machine)
    .bind(format!("{TRIAL_DIAS} days"))
    .execute(bd)
    .await?
    .rows_affected();
    if filas == 0 {
        return Err(Api::conflicto(
            cod::TRIAL_ALREADY_USED_ON_DEVICE,
            "esta máquina ya usó su prueba gratuita; suscríbete para activarla",
        ));
    }
    Ok(())
}

#[derive(Deserialize)]
pub struct Canje {
    code: String,
    code_verifier: String,
    machine_hash: String,
}

/// Paso 2: lo llama el plugin. Verifica PKCE y emite el primer lease.
pub async fn canjear(State(e): State<Estado>, Json(cuerpo): Json<Canje>) -> Resultado<Json<Value>> {
    let machine = maquina(&cuerpo.machine_hash)?;
    let fila = sqlx::query_as::<_, (Uuid, String, String, String, String)>(
        "UPDATE plugin_auth_codes SET used_at = NOW()
         WHERE code_hash = $1 AND used_at IS NULL AND expires_at > NOW()
         RETURNING user_id, machine_hash, device_name, os_info, code_challenge",
    )
    .bind(sha256_hex(cuerpo.code.as_bytes()))
    .fetch_optional(&e.bd)
    .await?
    .ok_or_else(|| Api::mala_peticion("código caducado o ya usado"))?;

    let (usuario, maquina_codigo, nombre, os, desafio) = fila;
    if !constante_igual(&base64url_sha256(cuerpo.code_verifier.as_bytes()), &desafio) {
        return Err(Api::mala_peticion("code_verifier no corresponde al challenge"));
    }
    if !constante_igual(&maquina_codigo, machine) {
        return Err(Api::mala_peticion("la máquina no coincide con la autorización"));
    }

    let mut licencia = evaluar_licencia(&e, usuario).await?;
    if licencia.estado == licencia::Estado::SinLicencia {
        return Err(sin_licencia());
    }
    let (refresh, lease) = emitir(&e, usuario, machine, &nombre, &os, &mut licencia).await?;
    Ok(Json(json!({ "refresh_token": refresh, "lease": lease })))
}

#[derive(Deserialize)]
pub struct Renovacion {
    refresh_token: String,
    machine_hash: String,
}

/// `POST /api/licenses/refresh` — lo llama el plugin en segundo plano. Si el
/// lease no se puede renovar, el cliente mantiene el suyo hasta `valid_until`.
pub async fn renovar(State(e): State<Estado>, Json(cuerpo): Json<Renovacion>) -> Resultado<Json<Value>> {
    let machine = maquina(&cuerpo.machine_hash)?;
    let fila = sqlx::query_as::<_, (Uuid, String, String, String, Option<DateTime<Utc>>)>(
        "SELECT user_id, machine_hash, device_name, os_info, revoked_at
         FROM devices WHERE refresh_token_hash = $1",
    )
    .bind(sha256_hex(cuerpo.refresh_token.as_bytes()))
    .fetch_optional(&e.bd)
    .await?
    .ok_or_else(|| Api::no_autorizado("DEVICE_UNKNOWN", "refresh token desconocido"))?;

    let (usuario, maquina_dispositivo, nombre, os, revocado) = fila;
    if revocado.is_some() {
        return Err(Api::no_autorizado(cod::DEVICE_REVOKED, "este equipo fue revocado"));
    }
    if !constante_igual(&maquina_dispositivo, machine) {
        return Err(Api::no_autorizado("DEVICE_UNKNOWN", "la máquina no coincide"));
    }

    let mut licencia = evaluar_licencia(&e, usuario).await?;
    if licencia.estado == licencia::Estado::SinLicencia {
        return Err(sin_licencia());
    }
    // [por que se devuelve el token] `emitir` ya rotó el hash en la base: si el cliente se queda con el
    // viejo, la primera renovación va y la segunda falla siempre con 401 DEVICE_UNKNOWN (12CA-12).
    let (refresh_token, lease) = emitir(&e, usuario, machine, &nombre, &os, &mut licencia).await?;
    Ok(Json(json!({ "refresh_token": refresh_token, "lease": lease })))
}

/// Crea o refresca la fila del dispositivo con un `refresh_token` nuevo y firma
/// el lease. Rotar el token en cada canje y en cada renovación limita el daño de
/// un `license.dat` copiado: el original deja de renovar en cuanto el ladrón lo usa.
async fn emitir(
    e: &Estado,
    usuario: Uuid,
    machine: &str,
    nombre: &str,
    os: &str,
    licencia: &mut super::Licencia,
) -> Resultado<(String, String)> {
    let refresh = token_aleatorio();
    sqlx::query(
        "INSERT INTO devices (user_id, machine_hash, device_name, os_info, refresh_token_hash)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (user_id, machine_hash) DO UPDATE
           SET refresh_token_hash = EXCLUDED.refresh_token_hash,
               device_name = EXCLUDED.device_name,
               os_info = EXCLUDED.os_info,
               last_seen_at = NOW(),
               revoked_at = NULL",
    )
    .bind(usuario)
    .bind(machine)
    .bind(nombre)
    .bind(os)
    .bind(sha256_hex(refresh.as_bytes()))
    .execute(&e.bd)
    .await?;

    let email = sqlx::query_scalar::<_, String>("SELECT email FROM users WHERE id = $1")
        .bind(usuario)
        .fetch_one(&e.bd)
        .await?;
    let ahora = Utc::now();
    // Un estado sin `hasta` no se firma: sería un lease sin caducidad.
    let hasta = licencia.hasta.unwrap_or(ahora);
    let lease = Lease {
        kid: e.cfg.kid.clone(),
        iss: "wandorius".into(),
        sub: usuario.to_string(),
        email,
        machine_hash: machine.to_string(),
        status: licencia.estado.nombre().to_string(),
        entitlements: vec!["plugins".into()],
        trial_until: licencia.fin_trial,
        valid_until: hasta,
        issued_at: ahora,
    };
    let firmado = lease.firmar(&e.cfg.firma).map_err(Api::interno)?;
    Ok((refresh, firmado))
}

fn sin_licencia() -> Api {
    Api::nueva(
        StatusCode::PAYMENT_REQUIRED,
        cod::SUBSCRIPTION_REQUIRED,
        "necesitas una suscripción activa o una prueba vigente",
    )
}

/// La huella de máquina llega del cliente y se guarda como clave: se exige hex
/// de 64 caracteres, que es exactamente lo que produce §3.3.
fn maquina(hash: &str) -> Resultado<&str> {
    let ok = hash.len() == 64 && hash.bytes().all(|b| b.is_ascii_hexdigit());
    if !ok {
        return Err(Api::mala_peticion("machine_hash debe ser sha256 en hex"));
    }
    Ok(hash)
}

fn validar_desafio(desafio: &str) -> Resultado<String> {
    let ok = !desafio.is_empty()
        && desafio.len() <= 128
        && desafio.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'));
    if !ok {
        return Err(Api::mala_peticion("code_challenge no es base64url"));
    }
    Ok(desafio.to_string())
}

/// Los textos del cliente son libres pero acotados: van a la UI de /account.
fn recortar(texto: &str, max: usize) -> String {
    texto.trim().chars().take(max).collect()
}

#[derive(serde::Serialize, sqlx::FromRow)]
pub struct Dispositivo {
    pub id: Uuid,
    pub device_name: String,
    pub os_info: String,
    pub last_seen_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
}

pub async fn dispositivos(State(e): State<Estado>, jar: CookieJar) -> Resultado<Json<Value>> {
    let usuario = usuario_actual(&e, &jar).await?;
    let lista = sqlx::query_as::<_, Dispositivo>(
        "SELECT id, device_name, os_info, last_seen_at, created_at FROM devices
         WHERE user_id = $1 AND revoked_at IS NULL ORDER BY created_at",
    )
    .bind(usuario.id)
    .fetch_all(&e.bd)
    .await?;
    Ok(Json(json!({ "devices": lista, "max_devices": MAX_DISPOSITIVOS })))
}

pub async fn revocar(
    State(e): State<Estado>,
    jar: CookieJar,
    Path(id): Path<Uuid>,
) -> Resultado<Response> {
    let usuario = usuario_actual(&e, &jar).await?;
    // El `user_id` en el WHERE impide revocar máquinas de otra cuenta.
    sqlx::query("UPDATE devices SET revoked_at = NOW() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL")
        .bind(id)
        .bind(usuario.id)
        .execute(&e.bd)
        .await?;
    Ok(StatusCode::NO_CONTENT.into_response())
}
