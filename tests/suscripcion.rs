// SF-125: webhook de Stripe con firma HMAC, idempotencia por `stripe_event_id`
// y los cambios de estado que conceden o quitan licencia.
//
// `STRIPE_MODE=mock` hace que `verificar_firma` acepte cualquier cabecera: aquí
// se comprueba el camino que sí valida, con un `Stripe` real y la firma calculada
// como la calcula Stripe.

mod comun;

use axum::http::{header, Method, StatusCode};
use hmac::{Hmac, Mac};
use sha2::Sha256;

use comun::{activar, cuenta_verificada, Banco};

fn firma(t: i64, cuerpo: &[u8]) -> String {
    let mut mac = Hmac::<Sha256>::new_from_slice(b"whsec_pruebas").unwrap();
    mac.update(format!("{t}.").as_bytes());
    mac.update(cuerpo);
    format!("t={t},v1={}", hex::encode(mac.finalize().into_bytes()))
}

/// Un usuario con cliente de Stripe ya creado: es lo que deja el paso de
/// checkout antes de que llegue el webhook.
async fn con_cliente(b: &Banco, correo: &str, cliente: &str) -> String {
    let cookie = cuenta_verificada(b, correo).await;
    sqlx::query(
        "INSERT INTO subscriptions (user_id, stripe_customer_id, status)
         SELECT id, $1, 'incomplete' FROM users WHERE email = $2",
    )
    .bind(cliente)
    .bind(correo)
    .execute(&b.estado.bd)
    .await
    .unwrap();
    cookie
}

/// Envía el evento con la firma que Stripe calcularía. Sin cookie: la
/// autenticación del webhook es la firma.
async fn webhook(b: &Banco, evento: &serde_json::Value) -> comun::Respuesta {
    let cuerpo = serde_json::to_vec(evento).unwrap();
    let t = chrono::Utc::now().timestamp();
    let cabeceras = [
        (header::CONTENT_TYPE.as_str(), "application/json".to_string()),
        ("stripe-signature", firma(t, &cuerpo)),
    ];
    b.crudo(Method::POST, "/api/webhooks/stripe", &cabeceras, &cuerpo).await
}

fn suscripcion_activa(id: &str, cliente: &str, fin: i64) -> serde_json::Value {
    serde_json::json!({
        "id": id,
        "type": "customer.subscription.updated",
        "data": { "object": {
            "id": "sub_1",
            "customer": cliente,
            "status": "active",
            "current_period_end": fin,
            "cancel_at_period_end": false,
        }},
    })
}

#[sqlx::test(migrations = "./migrations")]
async fn una_firma_invalida_se_rechaza(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    let cuerpo = br#"{"id":"evt_x","type":"invoice.paid"}"#;
    // Firma con otro secreto: el receptor debe rechazarla.
    let mut mac = Hmac::<Sha256>::new_from_slice(b"otro-secreto").unwrap();
    mac.update(format!("{}.", chrono::Utc::now().timestamp()).as_bytes());
    mac.update(cuerpo);
    let cabecera = format!("t={},v1={}", chrono::Utc::now().timestamp(), hex::encode(mac.finalize().into_bytes()));
    let firma_ajena = [("stripe-signature", cabecera)];
    assert_eq!(b.crudo(Method::POST, "/api/webhooks/stripe", &firma_ajena, &cuerpo[..]).await.estado, StatusCode::BAD_REQUEST);

    // Sin cabecera tampoco.
    assert_eq!(b.crudo(Method::POST, "/api/webhooks/stripe", &[], &cuerpo[..]).await.estado, StatusCode::BAD_REQUEST);
}

#[sqlx::test(migrations = "./migrations")]
async fn el_mismo_evento_dos_veces_no_duplica_ni_falla(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    con_cliente(&b, "idem@example.com", "cus_idem").await;
    let fin = (chrono::Utc::now() + chrono::Duration::days(30)).timestamp();
    let evento = suscripcion_activa("evt_1", "cus_idem", fin);

    let r = webhook(&b, &evento).await;
    assert_eq!(r.estado, StatusCode::OK);
    let r = webhook(&b, &evento).await;
    assert_eq!(r.estado, StatusCode::OK);
    assert_eq!(r.json()["duplicado"], true);

    let eventos: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM stripe_events WHERE stripe_event_id = 'evt_1'")
        .fetch_one(&b.estado.bd)
        .await
        .unwrap();
    assert_eq!(eventos, 1);
}

#[sqlx::test(migrations = "./migrations")]
async fn un_cobro_fallido_quita_la_licencia_y_un_pago_la_devuelve(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    let cookie = con_cliente(&b, "pago@example.com", "cus_pago").await;
    let fin = (chrono::Utc::now() + chrono::Duration::days(30)).timestamp();
    webhook(&b, &suscripcion_activa("evt_a", "cus_pago", fin)).await;

    let r = b.get("/api/me", Some(&cookie)).await;
    assert_eq!(r.json()["subscription"]["status"], "active");

    // `invoice.payment_failed` → past_due, que ya no concede licencia.
    let evento = serde_json::json!({
        "id": "evt_b",
        "type": "invoice.payment_failed",
        "data": { "object": { "customer": "cus_pago" } },
    });
    assert_eq!(webhook(&b, &evento).await.estado, StatusCode::OK);

    // La licencia se comprueba al canjear, no al autorizar: el navegador puede
    // pedir el código y es el plugin quien recibe el 402.
    let (estado, codigo) = activar(&b, &cookie, &"a".repeat(64)).await.unwrap_err();
    assert_eq!(estado, StatusCode::PAYMENT_REQUIRED);
    assert_eq!(codigo, "SUBSCRIPTION_REQUIRED");

    // `invoice.paid` la reactiva.
    let evento = serde_json::json!({
        "id": "evt_c",
        "type": "invoice.paid",
        "data": { "object": { "customer": "cus_pago" } },
    });
    webhook(&b, &evento).await;
    let r = b.get("/api/me", Some(&cookie)).await;
    assert_eq!(r.json()["subscription"]["status"], "active");
}

#[sqlx::test(migrations = "./migrations")]
async fn la_suscripcion_cancelada_deja_de_renovar(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    let cookie = con_cliente(&b, "cancela@example.com", "cus_cancela").await;
    let fin = (chrono::Utc::now() + chrono::Duration::days(30)).timestamp();

    // Primero una activa, que emite un refresh token real.
    webhook(&b, &suscripcion_activa("evt_d", "cus_cancela", fin)).await;
    let m = "b".repeat(64);
    let r = activar(&b, &cookie, &m).await.expect("con la suscripción activa el canje pasa");
    let refresh = r["refresh_token"].as_str().unwrap().to_string();

    let evento = serde_json::json!({
        "id": "evt_e",
        "type": "customer.subscription.deleted",
        "data": { "object": { "id": "sub_1", "customer": "cus_cancela", "status": "canceled" } },
    });
    webhook(&b, &evento).await;

    let r = b.post("/api/licenses/refresh", None, serde_json::json!({
        "refresh_token": refresh, "machine_hash": m,
    })).await;
    assert_eq!(r.estado, StatusCode::PAYMENT_REQUIRED);
    assert_eq!(r.codigo(), "SUBSCRIPTION_REQUIRED");
}

#[sqlx::test(migrations = "./migrations")]
async fn checkout_sin_stripe_configurado_falla_en_claro(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    let cookie = cuenta_verificada(&b, "checkout@example.com").await;

    // Sin clave, el 503 con su código es lo que el operador necesita leer.
    let r = b.post("/api/billing/checkout", Some(&cookie), serde_json::json!({})).await;
    assert_eq!(r.estado, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(r.codigo(), "STRIPE_NO_CONFIGURADO");

    // El portal sin suscripción es un 400 explicable.
    let r = b.post("/api/billing/portal", Some(&cookie), serde_json::json!({})).await;
    assert_eq!(r.estado, StatusCode::BAD_REQUEST);
}

#[sqlx::test(migrations = "./migrations")]
async fn en_modo_mock_las_sesiones_reales_no_se_intentan(bd: sqlx::PgPool) {
    // Banco aparte con `mock: true`: los tests no deben llamar a Stripe de verdad.
    let buzon = wandorius::correo::Buzon::nuevo();
    let mut cfg = comun::config(&buzon);
    cfg.stripe.mock = true;
    let b = Banco::con_config(bd, cfg);

    let cookie = cuenta_verificada(&b, "mock@example.com").await;
    let r = b.post("/api/billing/checkout", Some(&cookie), serde_json::json!({})).await;
    assert_eq!(r.estado, StatusCode::INTERNAL_SERVER_ERROR);
}
