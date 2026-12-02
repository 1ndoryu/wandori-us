// Un solo error de API. El código (`code`) es lo que el cliente mira para decidir
// (reintentar, comprar, revocar); el mensaje es para el humano. Nunca se devuelve
// el error interno de SQLx ni la URL de la base: eso va al log.

use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde_json::json;

#[derive(Debug, thiserror::Error)]
pub enum Api {
    #[error("{0}")]
    Error(StatusCode, &'static str, String),
}

pub type Resultado<T> = Result<T, Api>;

/// Códigos del contrato §3.2. Los cuatro últimos son las pruebas negativas del plan.
pub mod cod {
    pub const EMAIL_NOT_VERIFIED: &str = "EMAIL_NOT_VERIFIED";
    pub const DEVICE_LIMIT_REACHED: &str = "DEVICE_LIMIT_REACHED";
    pub const TRIAL_ALREADY_USED_ON_DEVICE: &str = "TRIAL_ALREADY_USED_ON_DEVICE";
    pub const DEVICE_REVOKED: &str = "DEVICE_REVOKED";
    pub const SUBSCRIPTION_REQUIRED: &str = "SUBSCRIPTION_REQUIRED";
}

impl Api {
    pub fn nueva(estado: StatusCode, codigo: &'static str, detalle: impl Into<String>) -> Self {
        Api::Error(estado, codigo, detalle.into())
    }

    pub fn mala_peticion(detalle: impl Into<String>) -> Self {
        Api::nueva(StatusCode::BAD_REQUEST, "BAD_REQUEST", detalle)
    }

    pub fn no_autorizado(codigo: &'static str, detalle: impl Into<String>) -> Self {
        Api::nueva(StatusCode::UNAUTHORIZED, codigo, detalle)
    }

    pub fn prohibido(codigo: &'static str, detalle: impl Into<String>) -> Self {
        Api::nueva(StatusCode::FORBIDDEN, codigo, detalle)
    }

    pub fn no_encontrado(detalle: impl Into<String>) -> Self {
        Api::nueva(StatusCode::NOT_FOUND, "NOT_FOUND", detalle)
    }

    pub fn conflicto(codigo: &'static str, detalle: impl Into<String>) -> Self {
        Api::nueva(StatusCode::CONFLICT, codigo, detalle)
    }

    pub fn interno<E: std::fmt::Display>(e: E) -> Self {
        // El detalle interno se registra aquí y el cliente recibe un texto genérico.
        tracing::error!("error interno: {e}");
        Api::Error(StatusCode::INTERNAL_SERVER_ERROR, "INTERNAL", "error interno".into())
    }
}

impl IntoResponse for Api {
    fn into_response(self) -> Response {
        let Api::Error(estado, codigo, detalle) = self;
        (estado, Json(json!({ "error": codigo, "detalle": detalle }))).into_response()
    }
}

impl From<sqlx::Error> for Api {
    fn from(e: sqlx::Error) -> Self {
        Api::interno(e)
    }
}

impl From<reqwest::Error> for Api {
    fn from(e: reqwest::Error) -> Self {
        Api::interno(e)
    }
}
