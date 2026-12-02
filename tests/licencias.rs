// SF-124: licencias Ed25519, trial de 14 días, cupo de 3 equipos y las cuatro
// pruebas negativas del plan.

mod comun;

use axum::http::StatusCode;
use comun::{activar, cookie_de, cuenta_verificada, maquina, Banco};
use uuid::Uuid;

#[sqlx::test(migrations = "./migrations")]
async fn el_canje_emite_un_lease_firmado_y_renovable(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    let cookie = cuenta_verificada(&b, "uno@example.com").await;
    let m = maquina("equipo-uno");

    let r = activar(&b, &cookie, &m).await.expect("el canje debe funcionar");
    let refresh = r["refresh_token"].as_str().unwrap().to_string();
    let lease = r["lease"].as_str().unwrap().to_string();

    // El lease es `payload.firma` y la firma verifica con la pública publicada.
    let (cuerpo, firma) = lease.split_once('.').expect("el lease va firmado");
    let json = String::from_utf8(base64url(cuerpo)).expect("el payload es UTF-8");
    assert!(json.contains("\"status\":\"trial\""), "el primer lease debe ser trial: {json}");
    assert!(json.contains(&m), "el lease lleva la huella de la máquina");
    assert!(firma_valida(cuerpo, firma), "la firma Ed25519 debe verificar");

    // `valid_until` no pasa de 14 días.
    let lease: serde_json::Value = serde_json::from_str(&json).unwrap();
    let valido: chrono::DateTime<chrono::Utc> = lease["valid_until"].as_str().unwrap().parse().unwrap();
    let dias = (valido - chrono::Utc::now()).num_days();
    assert!((13..=14).contains(&dias), "tope de 14 días, no {dias}");

    // Renovar con el refresh token del canje devuelve un lease nuevo.
    let r = b.post("/api/licenses/refresh", None, serde_json::json!({
        "refresh_token": refresh,
        "machine_hash": m,
    })).await;
    assert_eq!(r.estado, StatusCode::OK);
    assert!(r.json()["lease"].as_str().unwrap().contains('.'));
}

#[sqlx::test(migrations = "./migrations")]
async fn sin_correo_verificado_no_se_autoriza(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    // Cookie firmada a mano: el login no deja entrar sin verificar, y este caso
    // es justo el 403 del plan.
    let r = b.post("/api/auth/register", None, serde_json::json!({
        "email": "sinverificar@example.com",
        "password": "contrasena-larga",
    })).await;
    assert_eq!(r.estado, StatusCode::CREATED);
    let id: Uuid = sqlx::query_scalar("SELECT id FROM users WHERE email = 'sinverificar@example.com'")
        .fetch_one(&b.estado.bd)
        .await
        .unwrap();

    let r = b.post("/api/auth/plugin/authorize", Some(&cookie_de(id)), serde_json::json!({
        "machine_hash": maquina("x"),
        "device_name": "Estudio",
        "os_info": "Windows 11",
        "code_challenge": "abc",
    })).await;
    assert_eq!(r.estado, StatusCode::FORBIDDEN);
    assert_eq!(r.codigo(), "EMAIL_NOT_VERIFIED");
}

#[sqlx::test(migrations = "./migrations")]
async fn una_maquina_que_ya_uso_su_prueba_no_la_consigue_con_otra_cuenta(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    let m = maquina("equipo-compartido");

    let cookie_a = cuenta_verificada(&b, "a@example.com").await;
    activar(&b, &cookie_a, &m).await.expect("la primera cuenta gasta el trial");

    let cookie_b = cuenta_verificada(&b, "b@example.com").await;
    let (estado, codigo) = activar(&b, &cookie_b, &m).await.unwrap_err();
    assert_eq!(estado, StatusCode::CONFLICT);
    assert_eq!(codigo, "TRIAL_ALREADY_USED_ON_DEVICE");
}

#[sqlx::test(migrations = "./migrations")]
async fn el_cuarto_equipo_distinto_choca_con_el_limite(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    let cookie = cuenta_verificada(&b, "tres@example.com").await;

    for i in 1..=3 {
        activar(&b, &cookie, &maquina(&format!("equipo-{i}"))).await.expect("los tres primeros caben");
    }
    let (estado, codigo) = activar(&b, &cookie, &maquina("equipo-4")).await.unwrap_err();
    assert_eq!(estado, StatusCode::FORBIDDEN);
    assert_eq!(codigo, "DEVICE_LIMIT_REACHED");

    // Reactivar un equipo que ya existe no cuenta como cuarto.
    activar(&b, &cookie, &maquina("equipo-1")).await.expect("reactivar el mismo equipo debe pasar");
}

#[sqlx::test(migrations = "./migrations")]
async fn un_equipo_revocado_no_renueva_y_queda_fuera_de_la_lista(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    let cookie = cuenta_verificada(&b, "revoca@example.com").await;
    let m = maquina("equipo-a-revocar");
    let r = activar(&b, &cookie, &m).await.expect("canje inicial");
    let refresh = r["refresh_token"].as_str().unwrap().to_string();

    let lista = b.get("/api/devices", Some(&cookie)).await;
    assert_eq!(lista.estado, StatusCode::OK);
    let id = lista.json()["devices"][0]["id"].as_str().unwrap().to_string();

    let r = b.pedir(axum::http::Method::DELETE, &format!("/api/devices/{id}"), Some(&cookie), None).await;
    assert_eq!(r.estado, StatusCode::NO_CONTENT);

    // Revocado: el refresh responde 401 DEVICE_REVOKED (§3.2).
    let r = b.post("/api/licenses/refresh", None, serde_json::json!({
        "refresh_token": refresh,
        "machine_hash": m,
    })).await;
    assert_eq!(r.estado, StatusCode::UNAUTHORIZED);
    assert_eq!(r.codigo(), "DEVICE_REVOKED");

    assert!(b.get("/api/devices", Some(&cookie)).await.json()["devices"].as_array().unwrap().is_empty());
}

#[sqlx::test(migrations = "./migrations")]
async fn no_se_revoca_un_equipo_de_otra_cuenta(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    let victima = cuenta_verificada(&b, "victima@example.com").await;
    let intruso = cuenta_verificada(&b, "intruso@example.com").await;
    activar(&b, &victima, &maquina("equipo-victima")).await.unwrap();
    let id = b.get("/api/devices", Some(&victima)).await.json()["devices"][0]["id"].as_str().unwrap().to_string();

    let r = b.pedir(axum::http::Method::DELETE, &format!("/api/devices/{id}"), Some(&intruso), None).await;
    // Responde 204 pero no toca nada: el WHERE lleva el user_id.
    assert_eq!(r.estado, StatusCode::NO_CONTENT);
    assert_eq!(b.get("/api/devices", Some(&victima)).await.json()["devices"].as_array().unwrap().len(), 1);
}

#[sqlx::test(migrations = "./migrations")]
async fn el_pkce_se_comprueba_y_un_codigo_no_se_canjea_dos_veces(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    let cookie = cuenta_verificada(&b, "pkce@example.com").await;
    let verificador = wandorius::rutas::token_aleatorio();
    let m = maquina("equipo-pkce");
    let r = b.post("/api/auth/plugin/authorize", Some(&cookie), serde_json::json!({
        "machine_hash": m,
        "device_name": "Estudio",
        "os_info": "Windows 11",
        "code_challenge": wandorius::rutas::base64url_sha256(verificador.as_bytes()),
    })).await;
    let codigo = r.json()["code"].as_str().unwrap().to_string();

    // Un verificador que no corresponde al challenge se rechaza, y el código
    // queda quemado en el mismo `UPDATE … used_at` que lo consumió: un atacante
    // no puede probar verificadores contra la misma autorización.
    let r = b.post("/api/auth/plugin/exchange", None, serde_json::json!({
        "code": codigo,
        "code_verifier": "verificador-equivocado",
        "machine_hash": m,
    })).await;
    assert_eq!(r.estado, StatusCode::BAD_REQUEST);
    let r = b.post("/api/auth/plugin/exchange", None, serde_json::json!({
        "code": codigo,
        "code_verifier": verificador,
        "machine_hash": m,
    })).await;
    assert_eq!(r.estado, StatusCode::BAD_REQUEST, "el código ya se consumió en el intento fallido");

    // Con un código nuevo, el canje bueno pasa y el segundo intento ya no.
    let r = b.post("/api/auth/plugin/authorize", Some(&cookie), serde_json::json!({
        "machine_hash": m,
        "device_name": "Estudio",
        "os_info": "Windows 11",
        "code_challenge": wandorius::rutas::base64url_sha256(verificador.as_bytes()),
    })).await;
    let codigo = r.json()["code"].as_str().unwrap().to_string();
    let canje = serde_json::json!({ "code": codigo, "code_verifier": verificador, "machine_hash": m });
    assert_eq!(b.post("/api/auth/plugin/exchange", None, canje.clone()).await.estado, StatusCode::OK);
    assert_eq!(b.post("/api/auth/plugin/exchange", None, canje).await.estado, StatusCode::BAD_REQUEST);
}

#[sqlx::test(migrations = "./migrations")]
async fn una_maquina_distinta_no_puede_usar_el_codigo_ajeno(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    let cookie = cuenta_verificada(&b, "ajeno@example.com").await;
    let verificador = wandorius::rutas::token_aleatorio();
    let r = b.post("/api/auth/plugin/authorize", Some(&cookie), serde_json::json!({
        "machine_hash": maquina("maquina-1"),
        "device_name": "Estudio",
        "os_info": "Windows 11",
        "code_challenge": wandorius::rutas::base64url_sha256(verificador.as_bytes()),
    })).await;
    let codigo = r.json()["code"].as_str().unwrap().to_string();

    let r = b.post("/api/auth/plugin/exchange", None, serde_json::json!({
        "code": codigo,
        "code_verifier": verificador,
        "machine_hash": maquina("maquina-2"),
    })).await;
    assert_eq!(r.estado, StatusCode::BAD_REQUEST);
}

#[sqlx::test(migrations = "./migrations")]
async fn las_claves_publicas_se_publican(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    let r = b.get("/.well-known/wandorius-keys.json", None).await;
    assert_eq!(r.estado, StatusCode::OK);
    let k = r.json();
    assert_eq!(k["keys"][0]["alg"], "EdDSA");
    assert_eq!(k["keys"][0]["kid"], "k1");
    assert!(!k["keys"][0]["public_key_b64url"].as_str().unwrap().is_empty());
}

// ─── ayuda ──────────────────────────────────────────────────────────────────
// (las utilidades de firma viven aquí y no en `comun`: solo las usa este archivo)

fn base64url(texto: &str) -> Vec<u8> {
    use base64::Engine;
    base64::engine::general_purpose::URL_SAFE_NO_PAD.decode(texto).unwrap()
}

/// Verifica la firma con la misma clave que usa el banco de pruebas.
fn firma_valida(cuerpo: &str, firma: &str) -> bool {
    use ed25519_dalek::{Signature, Verifier};
    let json = base64url(cuerpo);
    let firma = Signature::from_slice(&base64url(firma)).unwrap();
    ed25519_dalek::SigningKey::from_bytes(&[7u8; 32]).verifying_key().verify(&json, &firma).is_ok()
}
