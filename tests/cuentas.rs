// SF-123: registro con verificación por correo, dominio desechable rechazado,
// login, reset de contraseña y sesión `HttpOnly`.

mod comun;

use axum::http::StatusCode;
use comun::{enlace_y_token, Banco};

#[sqlx::test(migrations = "./migrations")]
async fn flujo_completo_registro_verificacion_login_reset(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);

    // 1. Registro: 201 y un correo con enlace de verificación.
    let r = b.post("/api/auth/register", None, serde_json::json!({
        "email": "Cuenta@Example.com",
        "password": "contrasena-larga",
        "locale": "es",
    })).await;
    assert_eq!(r.estado, StatusCode::CREATED);
    let token = enlace_y_token(&b, "cuenta@example.com", "/auth/verify");
    assert!(!token.is_empty(), "el registro debe mandar el enlace de verificación");

    // 2. Antes de verificar, el login responde 403 con el código del contrato.
    let r = b.post("/api/auth/login", None, serde_json::json!({
        "email": "cuenta@example.com",
        "password": "contrasena-larga",
    })).await;
    assert_eq!(r.estado, StatusCode::FORBIDDEN);
    assert_eq!(r.codigo(), "EMAIL_NOT_VERIFIED");

    // 3. Verificación con el token del correo.
    let r = b.post("/api/auth/verify-email", None, serde_json::json!({ "token": token })).await;
    assert_eq!(r.estado, StatusCode::OK);

    // 4. El mismo token no vale dos veces.
    let r = b.post("/api/auth/verify-email", None, serde_json::json!({ "token": token })).await;
    assert_eq!(r.estado, StatusCode::BAD_REQUEST);

    // 5. Login: cookie de sesión y usuario con el correo normalizado.
    let r = b.post("/api/auth/login", None, serde_json::json!({
        "email": "CUENTA@example.com",
        "password": "contrasena-larga",
    })).await;
    assert_eq!(r.estado, StatusCode::OK);
    let set_cookie = r.cabeceras.get("set-cookie").and_then(|v| v.to_str().ok()).unwrap_or("");
    assert!(set_cookie.contains("HttpOnly"), "la sesión debe ser HttpOnly: {set_cookie}");
    assert!(set_cookie.contains("wandorius_sesion="));
    let cookie = r.cookie();

    // 6. /api/me con la cookie devuelve la cuenta y el cupo del plan.
    let r = b.get("/api/me", Some(&cookie)).await;
    assert_eq!(r.estado, StatusCode::OK);
    let me = r.json();
    assert_eq!(me["user"]["email"], "cuenta@example.com");
    assert_eq!(me["max_devices"], 3);

    // 7. Sin cookie, /api/me es 401.
    assert_eq!(b.get("/api/me", None).await.estado, StatusCode::UNAUTHORIZED);

    // 8. Reset: el enlace llega por correo y la clave nueva entra.
    let r = b.post("/api/auth/forgot-password", None, serde_json::json!({ "email": "cuenta@example.com" })).await;
    assert_eq!(r.estado, StatusCode::OK);
    let token = enlace_y_token(&b, "cuenta@example.com", "/auth/reset");
    let r = b.post("/api/auth/reset-password", None, serde_json::json!({
        "token": token,
        "new_password": "otra-contrasena-larga",
    })).await;
    assert_eq!(r.estado, StatusCode::OK);

    let r = b.post("/api/auth/login", None, serde_json::json!({
        "email": "cuenta@example.com",
        "password": "otra-contrasena-larga",
    })).await;
    assert_eq!(r.estado, StatusCode::OK);
}

#[sqlx::test(migrations = "./migrations")]
async fn los_correos_desechables_y_la_clave_corta_se_rechazan(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);

    let r = b.post("/api/auth/register", None, serde_json::json!({
        "email": "alguien@mailinator.com",
        "password": "contrasena-larga",
    })).await;
    assert_eq!(r.estado, StatusCode::BAD_REQUEST);
    assert!(r.json()["detalle"].as_str().unwrap_or("").contains("temporales"));

    let r = b.post("/api/auth/register", None, serde_json::json!({
        "email": "alguien@example.com",
        "password": "corta",
    })).await;
    assert_eq!(r.estado, StatusCode::BAD_REQUEST);

    // Un correo ya existente responde 201 igual: no se enumera quién está dado de alta.
    let r = b.post("/api/auth/register", None, serde_json::json!({
        "email": "repetido@example.com",
        "password": "contrasena-larga",
    })).await;
    assert_eq!(r.estado, StatusCode::CREATED);
    let r = b.post("/api/auth/register", None, serde_json::json!({
        "email": "repetido@example.com",
        "password": "otra-contrasena",
    })).await;
    assert_eq!(r.estado, StatusCode::CREATED);
}

#[sqlx::test(migrations = "./migrations")]
async fn forgot_password_no_dice_si_el_correo_existe(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    let r = b.post("/api/auth/forgot-password", None, serde_json::json!({ "email": "nadie@example.com" })).await;
    assert_eq!(r.estado, StatusCode::OK);
    assert!(b.buzon.ultimo_para("nadie@example.com").is_none(), "no debe mandar correo a una cuenta inexistente");
}

#[sqlx::test(migrations = "./migrations")]
async fn logout_borra_la_cookie(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    let r = b.post("/api/auth/logout", None, serde_json::json!({})).await;
    assert_eq!(r.estado, StatusCode::NO_CONTENT);
    let set_cookie = r.cabeceras.get("set-cookie").and_then(|v| v.to_str().ok()).unwrap_or("");
    assert!(set_cookie.contains("Max-Age=0"), "logout debe caducar la cookie: {set_cookie}");
}
