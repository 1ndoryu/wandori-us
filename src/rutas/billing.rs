// Suscripción con Stripe: Checkout, Billing Portal y webhook. El webhook es la
// única fuente de verdad de `subscriptions`: el `success_url` lo puede visitar
// cualquiera y no prueba que se haya pagado.

use super::usuario_actual;
use crate::error::{cod, Api, Resultado};
use crate::estado::Estado;
use axum::body::Bytes;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use axum_extra::extract::cookie::CookieJar;
use chrono::{DateTime, Utc};
use serde::Deserialize;
use serde_json::{json, Value};

/// La firma de Stripe no se puede reenviar después de 5 minutos.
const TOLERANCIA_FIRMA: i64 = 300;

#[derive(Deserialize, Default)]
pub struct Checkout {
    locale: Option<String>,
}

pub async fn checkout(
    State(e): State<Estado>,
    jar: CookieJar,
    Json(cuerpo): Json<Checkout>,
) -> Resultado<Json<Value>> {
    let usuario = usuario_actual(&e, &jar).await?;
    if usuario.email_verified_at.is_none() {
        return Err(Api::prohibido(cod::EMAIL_NOT_VERIFIED, "confirma tu correo antes de suscribirte"));
    }

    // El cliente de Stripe se crea una vez y se reutiliza: si se creara por
    // sesión, el portal mostraría varias suscripciones del mismo correo.
    let existente = sqlx::query_scalar::<_, String>(
        "SELECT stripe_customer_id FROM subscriptions WHERE user_id = $1",
    )
    .bind(usuario.id)
    .fetch_optional(&e.bd)
    .await?;
    let cliente = match existente {
        Some(id) => id,
        None => {
            let nuevo = e.cfg.stripe.crear_cliente(&e.http, &usuario.email).await?;
            // `incomplete` hasta que el webhook confirme el pago: no da licencia.
            sqlx::query(
                "INSERT INTO subscriptions (user_id, stripe_customer_id, status)
                 VALUES ($1, $2, 'incomplete')
                 ON CONFLICT (user_id) DO UPDATE SET stripe_customer_id = EXCLUDED.stripe_customer_id",
            )
            .bind(usuario.id)
            .bind(&nuevo)
            .execute(&e.bd)
            .await?;
            nuevo
        }
    };

    let base = &e.cfg.public_base_url;
    let url = e
        .cfg
        .stripe
        .checkout(
            &e.http,
            &cliente,
            &usuario.email,
            cuerpo.locale.as_deref().unwrap_or(&usuario.preferred_locale),
            &format!("{base}/account?checkout=ok"),
            &format!("{base}/account?checkout=cancel"),
        )
        .await?;
    Ok(Json(json!({ "url": url })))
}

pub async fn portal(State(e): State<Estado>, jar: CookieJar) -> Resultado<Json<Value>> {
    let usuario = usuario_actual(&e, &jar).await?;
    let cliente = sqlx::query_scalar::<_, String>(
        "SELECT stripe_customer_id FROM subscriptions WHERE user_id = $1",
    )
    .bind(usuario.id)
    .fetch_optional(&e.bd)
    .await?
    .ok_or_else(|| Api::mala_peticion("esta cuenta todavía no tiene suscripción"))?;

    let url = e
        .cfg
        .stripe
        .portal(&e.http, &cliente, &format!("{}/account", e.cfg.public_base_url))
        .await?;
    Ok(Json(json!({ "url": url })))
}

/// `POST /api/webhooks/stripe`. Va sin cookie: la autenticación es la firma, y
/// se lee el cuerpo crudo porque el HMAC se calcula sobre los bytes exactos.
pub async fn webhook(
    State(e): State<Estado>,
    cabeceras: HeaderMap,
    cuerpo: Bytes,
) -> Resultado<Response> {
    let firma = cabeceras
        .get("stripe-signature")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| Api::mala_peticion("falta Stripe-Signature"))?;
    e.cfg.stripe.verificar_firma(firma, &cuerpo, TOLERANCIA_FIRMA)?;

    let evento: Value = serde_json::from_slice(&cuerpo)
        .map_err(|_| Api::mala_peticion("cuerpo de webhook no es JSON"))?;
    let id = evento["id"].as_str().unwrap_or_default();
    let tipo = evento["type"].as_str().unwrap_or_default();
    if id.is_empty() || tipo.is_empty() {
        return Err(Api::mala_peticion("evento sin id o type"));
    }

    // Idempotencia en una sola transacción: el evento queda registrado solo si
    // se aplicó. Si el UPDATE falla, no se duerme en `stripe_events` y el
    // reintento de Stripe lo vuelve a procesar en vez de perderlo.
    let mut tx = e.bd.begin().await?;
    let nuevo = sqlx::query(
        "INSERT INTO stripe_events (stripe_event_id, event_type) VALUES ($1, $2)
         ON CONFLICT (stripe_event_id) DO NOTHING",
    )
    .bind(id)
    .bind(tipo)
    .execute(&mut *tx)
    .await?
    .rows_affected();
    if nuevo == 0 {
        // Transacción de solo lectura hasta aquí: se deshace y se responde 200.
        drop(tx);
        return Ok((StatusCode::OK, Json(json!({ "received": true, "duplicado": true }))).into_response());
    }
    aplicar(&mut tx, tipo, &evento).await?;
    tx.commit().await?;
    Ok((StatusCode::OK, Json(json!({ "received": true }))).into_response())
}

async fn aplicar(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    tipo: &str,
    evento: &Value,
) -> Resultado<()> {
    let objeto = &evento["data"]["object"];
    match tipo {
        // La Checkout completa garantiza que hay suscripción; el detalle llega
        // por `customer.subscription.*`, que es donde se guarda el estado real.
        "checkout.session.completed" => {
            if let Some(cliente) = objeto["customer"].as_str() {
                let suscripcion = objeto["subscription"].as_str();
                sqlx::query(
                    "UPDATE subscriptions SET stripe_subscription_id = $2, updated_at = NOW()
                     WHERE stripe_customer_id = $1",
                )
                .bind(cliente)
                .bind(suscripcion)
                .execute(&mut **tx)
                .await?;
            }
        }
        "customer.subscription.created" | "customer.subscription.updated" | "customer.subscription.deleted" => {
            let cliente = objeto["customer"].as_str().unwrap_or_default();
            if cliente.is_empty() {
                return Ok(());
            }
            let estado = if tipo.ends_with("deleted") {
                "canceled"
            } else {
                // Cualquier estado desconocido se trata como `past_due`, que no
                // concede licencia: fallar hacia «sin acceso», nunca al revés.
                match objeto["status"].as_str() {
                    Some(s @ ("incomplete" | "active" | "past_due" | "canceled" | "unpaid")) => s,
                    _ => "past_due",
                }
            };
            let fin: Option<DateTime<Utc>> =
                objeto["current_period_end"].as_i64().and_then(|s| DateTime::from_timestamp(s, 0));
            let cancela = objeto["cancel_at_period_end"].as_bool().unwrap_or(false);
            sqlx::query(
                "UPDATE subscriptions
                    SET status = $2, current_period_end = $3, cancel_at_period_end = $4,
                        stripe_subscription_id = COALESCE($5, stripe_subscription_id),
                        updated_at = NOW()
                  WHERE stripe_customer_id = $1",
            )
            .bind(cliente)
            .bind(estado)
            .bind(fin)
            .bind(cancela)
            .bind(objeto["id"].as_str())
            .execute(&mut **tx)
            .await?;
        }
        "invoice.payment_failed" => cambiar_estado(tx, objeto, "past_due").await?,
        // Un cobro correcto reactiva la cuenta aunque el `subscription.updated`
        // llegue antes o después.
        "invoice.paid" => cambiar_estado(tx, objeto, "active").await?,
        _ => tracing::debug!("webhook {tipo}: sin acción"),
    }
    Ok(())
}

async fn cambiar_estado(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    objeto: &Value,
    estado: &str,
) -> Resultado<()> {
    let cliente = objeto["customer"].as_str().unwrap_or_default();
    if cliente.is_empty() {
        return Ok(());
    }
    sqlx::query("UPDATE subscriptions SET status = $2, updated_at = NOW() WHERE stripe_customer_id = $1")
        .bind(cliente)
        .bind(estado)
        .execute(&mut **tx)
        .await?;
    Ok(())
}
