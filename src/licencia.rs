// Leases firmados con Ed25519 (§3.3). Formato compacto:
//   BASE64URL(json) + "." + BASE64URL(firma de 64 bytes)
// La clave privada solo existe en el servidor; los VST embeben la pública y
// verifican sin red.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use chrono::{DateTime, Utc};
use ed25519_dalek::Signer;
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Lease {
    pub kid: String,
    pub iss: String,
    pub sub: String,
    pub email: String,
    pub machine_hash: String,
    /// `trial` o `active`; el cliente lo pinta, no lo decide.
    pub status: String,
    pub entitlements: Vec<String>,
    pub trial_until: Option<DateTime<Utc>>,
    pub valid_until: DateTime<Utc>,
    pub issued_at: DateTime<Utc>,
}

impl Lease {
    pub fn firmar(&self, firma: &ed25519_dalek::SigningKey) -> Result<String, String> {
        let json = serde_json::to_vec(self).map_err(|e| e.to_string())?;
        let sig = firma.sign(&json);
        Ok(format!("{}.{}", URL_SAFE_NO_PAD.encode(&json), URL_SAFE_NO_PAD.encode(sig.to_bytes())))
    }
}

/// Clave pública en el formato que publica `/.well-known/wandorius-keys.json`.
pub fn publica_b64url(firma: &ed25519_dalek::SigningKey) -> String {
    URL_SAFE_NO_PAD.encode(firma.verifying_key().to_bytes())
}

/// Estado actual del usuario según su suscripción y su trial.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Estado {
    Activa,
    Prueba,
    SinLicencia,
}

impl Estado {
    pub fn nombre(self) -> &'static str {
        match self {
            Estado::Activa => "active",
            Estado::Prueba => "trial",
            Estado::SinLicencia => "none",
        }
    }
}

/// Calcula el estado y hasta cuándo vale el lease. La regla del plan: nunca más
/// de 14 días por delante, y nunca más allá del trial o del periodo pagado.
pub fn calcular(
    suscripcion_activa: bool,
    fin_periodo: Option<DateTime<Utc>>,
    fin_trial: Option<DateTime<Utc>>,
    ahora: DateTime<Utc>,
) -> (Estado, Option<DateTime<Utc>>) {
    let tope = ahora + chrono::Duration::days(14);
    if suscripcion_activa {
        let hasta = fin_periodo.map_or(tope, |f| f.min(tope));
        // Un periodo ya vencido con estado «activo» en la BD no da licencia:
        // Stripe puede tardar en mandar `subscription.updated`.
        if hasta <= ahora {
            return (Estado::SinLicencia, None);
        }
        return (Estado::Activa, Some(hasta));
    }
    match fin_trial {
        Some(fin) if fin > ahora => (Estado::Prueba, Some(fin.min(tope))),
        _ => (Estado::SinLicencia, None),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    fn t(dias: i64) -> DateTime<Utc> {
        Utc.with_ymd_and_hms(2026, 12, 1, 0, 0, 0).unwrap() + chrono::Duration::days(dias)
    }

    #[test]
    fn suscripcion_activa_vale_hasta_el_periodo_sin_pasar_de_14_dias() {
        let (estado, hasta) = calcular(true, Some(t(30)), None, t(0));
        assert_eq!(estado, Estado::Activa);
        assert_eq!(hasta, Some(t(14)));
    }

    #[test]
    fn trial_vigente_y_trial_vencido() {
        assert_eq!(calcular(false, None, Some(t(10)), t(0)).0, Estado::Prueba);
        assert_eq!(calcular(false, None, Some(t(-1)), t(0)).0, Estado::SinLicencia);
        assert_eq!(calcular(false, None, None, t(0)).0, Estado::SinLicencia);
    }

    #[test]
    fn periodo_vencido_no_es_licencia() {
        assert_eq!(calcular(true, Some(t(-1)), None, t(0)).0, Estado::SinLicencia);
    }

    #[test]
    fn la_firma_se_verifica_y_detecta_manipulacion() {
        use ed25519_dalek::{Signature, Verifier, VerifyingKey};
        let firma = ed25519_dalek::SigningKey::from_bytes(&[7u8; 32]);
        let lease = Lease {
            kid: "k1".into(),
            iss: "wandorius".into(),
            sub: "u".into(),
            email: "a@b.c".into(),
            machine_hash: "m".into(),
            status: "trial".into(),
            entitlements: vec!["plugins".into()],
            trial_until: Some(t(14)),
            valid_until: t(14),
            issued_at: t(0),
        };
        let token = lease.firmar(&firma).unwrap();
        let (cuerpo, sig) = token.split_once('.').unwrap();
        let json = URL_SAFE_NO_PAD.decode(cuerpo).unwrap();
        let sig = Signature::from_slice(&URL_SAFE_NO_PAD.decode(sig).unwrap()).unwrap();
        let publica: VerifyingKey = firma.verifying_key();
        assert!(publica.verify(&json, &sig).is_ok());

        // Cambiar un byte del payload invalida la firma: es lo que verifica el VST.
        let mut roto = json.clone();
        roto[0] ^= 0xFF;
        assert!(publica.verify(&roto, &sig).is_err());
    }
}
