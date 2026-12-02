// Cliente mínimo de Stripe: dos sesiones y la verificación de la firma del
// webhook. Se habla HTTP directo porque `async-stripe` arrastra un árbol enorme
// para tres llamadas; la firma HMAC es el único trozo delicado y está aquí.

use crate::config::Stripe;
use crate::error::{Api, Resultado};
use hmac::{Hmac, Mac};
use serde_json::Value;
use sha2::Sha256;

type HmacSha256 = Hmac<Sha256>;

const API: &str = "https://api.stripe.com/v1";

impl Stripe {
    fn clave(&self) -> Resultado<&str> {
        if self.mock {
            return Err(Api::interno("Stripe en modo mock: no se llaman sesiones reales"));
        }
        if self.secret_key.is_empty() {
            return Err(Api::nueva(
                axum::http::StatusCode::SERVICE_UNAVAILABLE,
                "STRIPE_NO_CONFIGURADO",
                "falta STRIPE_SECRET_KEY",
            ));
        }
        Ok(&self.secret_key)
    }

    /// Crea una Checkout Session de suscripción y devuelve su URL.
    pub async fn checkout(
        &self,
        http: &reqwest::Client,
        cliente: &str,
        correo: &str,
        locale: &str,
        exito: &str,
        cancelado: &str,
    ) -> Resultado<String> {
        let cuerpo = [
            ("mode", "subscription".to_string()),
            ("customer", cliente.to_string()),
            // El correo del cliente de Stripe se sincroniza con el de la cuenta.
            ("customer_update[address]", "auto".to_string()),
            ("client_reference_id", correo.to_string()),
            ("line_items[0][price]", self.price_id.clone()),
            ("line_items[0][quantity]", "1".to_string()),
            ("success_url", exito.to_string()),
            ("cancel_url", cancelado.to_string()),
            ("locale", if locale == "es" { "es" } else { "en" }.to_string()),
            ("allow_promotion_codes", "true".to_string()),
        ];
        let valor = self.post(http, "checkout/sessions", &cuerpo).await?;
        valor["url"].as_str().map(str::to_string).ok_or_else(|| Api::interno("Stripe no devolvió url"))
    }

    pub async fn portal(&self, http: &reqwest::Client, cliente: &str, volver: &str) -> Resultado<String> {
        let cuerpo = [(("customer"), cliente.to_string()), ("return_url", volver.to_string())];
        let valor = self.post(http, "billing_portal/sessions", &cuerpo).await?;
        valor["url"].as_str().map(str::to_string).ok_or_else(|| Api::interno("Stripe no devolvió url"))
    }

    /// Crea un cliente de Stripe si aún no hay uno para este usuario.
    pub async fn crear_cliente(&self, http: &reqwest::Client, correo: &str) -> Resultado<String> {
        let cuerpo = [("email", correo.to_string())];
        let valor = self.post(http, "customers", &cuerpo).await?;
        valor["id"].as_str().map(str::to_string).ok_or_else(|| Api::interno("Stripe no devolvió id"))
    }

    async fn post(&self, http: &reqwest::Client, ruta: &str, cuerpo: &[(&str, String)]) -> Resultado<Value> {
        // Stripe exige `application/x-www-form-urlencoded`; se codifica aquí para
        // no depender de la feature `form` de reqwest (no existe en 0.12).
        let formulario = urlencode(cuerpo);
        let res = http
            .post(format!("{API}/{ruta}"))
            .bearer_auth(self.clave()?)
            .header("content-type", "application/x-www-form-urlencoded")
            .body(formulario)
            .send()
            .await?;
        let estado = res.status();
        let texto = res.text().await?;
        if !estado.is_success() {
            // El mensaje de Stripe puede nombrar la clave o el cliente: solo el estado.
            tracing::error!("Stripe {ruta} devolvió {estado}: {texto}");
            return Err(Api::interno(format!("Stripe devolvió {estado}")));
        }
        serde_json::from_str(&texto).map_err(Api::interno)
    }

    /// Verifica `Stripe-Signature: t=...,v1=...` contra el cuerpo crudo.
    /// `tolerancia` corta la ventana de reenvío de una firma capturada.
    pub fn verificar_firma(&self, cabecera: &str, cuerpo: &[u8], tolerancia: i64) -> Resultado<()> {
        if self.mock {
            // En tests la firma se genera aquí mismo con `firmar_mock`.
            return Ok(());
        }
        if self.webhook_secret.is_empty() {
            return Err(Api::interno("falta STRIPE_WEBHOOK_SECRET"));
        }
        let mut t = None;
        let mut v1 = None;
        for parte in cabecera.split(',') {
            match parte.split_once('=') {
                Some(("t", valor)) => t = valor.parse::<i64>().ok(),
                Some(("v1", valor)) => v1 = Some(valor),
                _ => {}
            }
        }
        let (t, v1) = match (t, v1) {
            (Some(t), Some(v)) => (t, v),
            _ => return Err(Api::mala_peticion("cabecera Stripe-Signature incompleta")),
        };
        let ahora = chrono::Utc::now().timestamp();
        if (ahora - t).abs() > tolerancia {
            return Err(Api::mala_peticion("firma Stripe fuera de la ventana de tiempo"));
        }

        let mut mac = HmacSha256::new_from_slice(self.webhook_secret.as_bytes())
            .map_err(|_| Api::interno("secreto de webhook no válido"))?;
        mac.update(format!("{t}.").as_bytes());
        mac.update(cuerpo);
        let esperado = hex::encode(mac.finalize().into_bytes());
        if !constante_igual(&esperado, v1) {
            return Err(Api::mala_peticion("firma Stripe no válida"));
        }
        Ok(())
    }
}

/// Codificación `application/x-www-form-urlencoded` mínima. Las claves de Stripe
/// llevan corchetes (`line_items[0][price]`) y los valores pueden traer `&` o
/// `?`: se escapa todo lo que no sea alfanumérico o `-._~`.
fn urlencode(campos: &[(&str, String)]) -> String {
    fn escapar(texto: &str) -> String {
        let mut salida = String::with_capacity(texto.len());
        for byte in texto.bytes() {
            match byte {
                b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' => salida.push(byte as char),
                b' ' => salida.push('+'),
                otro => salida.push_str(&format!("%{otro:02X}")),
            }
        }
        salida
    }
    campos
        .iter()
        .map(|(clave, valor)| format!("{}={}", escapar(clave), escapar(valor)))
        .collect::<Vec<_>>()
        .join("&")
}

fn constante_igual(a: &str, b: &str) -> bool {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

/// Firma de prueba: solo se usa en tests y con `STRIPE_MODE=mock`.
#[cfg(test)]
pub fn firmar_mock(secreto: &str, cuerpo: &[u8], t: i64) -> String {
    let mut mac = HmacSha256::new_from_slice(secreto.as_bytes()).unwrap();
    mac.update(format!("{t}.").as_bytes());
    mac.update(cuerpo);
    format!("t={t},v1={}", hex::encode(mac.finalize().into_bytes()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cfg() -> Stripe {
        Stripe {
            secret_key: String::new(),
            webhook_secret: "whsec_prueba".into(),
            price_id: "price_x".into(),
            mock: false,
        }
    }

    #[test]
    fn la_firma_valida_pasa_y_la_alterada_no() {
        let c = cfg();
        let cuerpo = br#"{"id":"evt_1"}"#;
        let t = chrono::Utc::now().timestamp();
        assert!(c.verificar_firma(&firmar_mock("whsec_prueba", cuerpo, t), cuerpo, 300).is_ok());
        assert!(c.verificar_firma(&firmar_mock("whsec_prueba", cuerpo, t), b"otro", 300).is_err());
    }

    #[test]
    fn la_firma_caducada_no_pasa() {
        let c = cfg();
        let cuerpo = br#"{}"#;
        let viejo = chrono::Utc::now().timestamp() - 3600;
        assert!(c.verificar_firma(&firmar_mock("whsec_prueba", cuerpo, viejo), cuerpo, 300).is_err());
    }

    #[test]
    fn la_cabecera_rota_no_pasa() {
        let c = cfg();
        assert!(c.verificar_firma("basura", b"{}", 300).is_err());
        assert!(c.verificar_firma("t=1", b"{}", 300).is_err());
    }

    #[test]
    fn el_json_de_webhook_expone_el_tipo() {
        let valor: Value = serde_json::from_str(r#"{"type":"invoice.paid"}"#).unwrap();
        assert_eq!(valor["type"], serde_json::json!("invoice.paid"));
    }
}
