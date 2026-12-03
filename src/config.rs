// Configuración desde el entorno. Falla al arrancar si falta un secreto que la
// aplicación necesita: arrancar con un valor por defecto silencioso es la forma
// más barata de publicar una firma con una clave vacía.

use base64::Engine;
use ed25519_dalek::SigningKey;

#[derive(Clone)]
pub struct Config {
    pub database_url: String,
    pub host: String,
    pub port: u16,
    pub public_base_url: String,
    pub session_secret: String,
    /// Par Ed25519 con el que se firman los leases; la privada nunca sale de aquí.
    pub firma: SigningKey,
    pub kid: String,
    pub admin_release_token: String,
    pub mail: Mail,
    pub storage: Storage,
    pub stripe: Stripe,
    pub static_dir: String,
}

#[derive(Clone)]
pub enum Mail {
    /// No envía: escribe el enlace en el log. Es el modo de staging.
    Log,
    /// Solo pruebas: guarda los enlaces en memoria. Sin esto, comprobar el flujo
    /// de verificación obligaría a un buzón real o a parsear el log.
    Memoria(crate::correo::Buzon),
    Smtp { host: String, user: String, pass: String, from: String },
}

/// Secreto de sesión de las pruebas. Es público para que `tests/` pueda firmar
/// una cookie a mano y comprobar los 403 de la cuenta sin verificar, cosa que el
/// login no permite (exige correo confirmado).
pub const SESION_DE_PRUEBAS: &str = "secreto-de-pruebas-con-mas-de-32-bytes";

#[derive(Clone)]
pub enum Storage {
    Local { dir: String },
    S3(S3),
}

#[derive(Clone)]
pub struct S3 {
    pub bucket: String,
    pub endpoint: String,
    pub access_key: String,
    pub secret_key: String,
    pub region: String,
}

#[derive(Clone)]
pub struct Stripe {
    pub secret_key: String,
    pub webhook_secret: String,
    pub price_id: String,
    /// `mock` solo en tests: no llama a Stripe y firma con un secreto fijo.
    pub mock: bool,
}

fn requerido(clave: &str) -> Result<String, String> {
    std::env::var(clave).map_err(|_| format!("falta la variable de entorno {clave}"))
}

fn opcional(clave: &str) -> String {
    std::env::var(clave).unwrap_or_default()
}

impl Config {
    pub fn desde_entorno() -> Result<Self, String> {
        let session_secret = requerido("SESSION_SECRET")?;
        if session_secret.len() < 32 {
            return Err("SESSION_SECRET debe tener al menos 32 bytes".into());
        }

        // La clave privada viaja en base64 (32 bytes); cualquier otro tamaño es un
        // error de despliegue y se detecta aquí, no en la primera firma.
        let privada_b64 = requerido("ED25519_PRIVATE_KEY_B64")?;
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(privada_b64.trim())
            .map_err(|_| "ED25519_PRIVATE_KEY_B64 no es base64 válido".to_string())?;
        let semilla: [u8; 32] = bytes
            .try_into()
            .map_err(|_| "ED25519_PRIVATE_KEY_B64 debe ser la semilla de 32 bytes".to_string())?;

        let admin_release_token = requerido("ADMIN_RELEASE_TOKEN")?;
        if admin_release_token.len() < 32 {
            return Err("ADMIN_RELEASE_TOKEN debe tener al menos 32 bytes".into());
        }

        // `MAIL_MODE` vacío no es un valor válido del protocolo `envRemoto`: la ficha
        // copia la clave tal cual y un vacío cae en `log`, que es lo que staging usa.
        let mail = match opcional("MAIL_MODE").as_str() {
            "smtp" | "resend" => Mail::Smtp {
                host: requerido("SMTP_HOST")?,
                user: requerido("SMTP_USER")?,
                pass: requerido("SMTP_PASS")?,
                from: requerido("MAIL_FROM")?,
            },
            // Cualquier valor vacío o desconocido cae en `log`: staging nunca
            // debe intentar mandar correo con credenciales a medio configurar.
            _ => Mail::Log,
        };

        let storage = match opcional("STORAGE_MODE").as_str() {
            "s3" => Storage::S3(S3 {
                bucket: requerido("S3_BUCKET")?,
                endpoint: requerido("S3_ENDPOINT")?,
                access_key: requerido("S3_ACCESS_KEY")?,
                secret_key: requerido("S3_SECRET_KEY")?,
                // R2 firma con la región `auto`; un vacío en el `.env` dejaría el
                // ámbito de la firma sin región y R2 respondería SignatureDoesNotMatch.
                region: match opcional("S3_REGION").as_str() {
                    "" => "auto".to_string(),
                    otra => otra.to_string(),
                },
            }),
            _ => Storage::Local {
                dir: opcional("UPLOADS_DIR").trim_end_matches('/').to_string(),
            },
        };
        let storage = match storage {
            Storage::Local { dir } if dir.is_empty() => Storage::Local { dir: "uploads/releases".into() },
            otro => otro,
        };

        Ok(Self {
            database_url: requerido("DATABASE_URL")?,
            host: std::env::var("HOST").unwrap_or_else(|_| "127.0.0.1".into()),
            port: std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(3108),
            public_base_url: std::env::var("PUBLIC_BASE_URL")
                .unwrap_or_else(|_| "http://127.0.0.1:3108".into())
                .trim_end_matches('/')
                .to_string(),
            session_secret,
            firma: SigningKey::from_bytes(&semilla),
            kid: std::env::var("ED25519_KEY_ID").unwrap_or_else(|_| "k1".into()),
            admin_release_token,
            mail,
            storage,
            stripe: Stripe {
                secret_key: opcional("STRIPE_SECRET_KEY"),
                webhook_secret: opcional("STRIPE_WEBHOOK_SECRET"),
                price_id: opcional("STRIPE_PRICE_ID"),
                mock: opcional("STRIPE_MODE") == "mock",
            },
            static_dir: std::env::var("STATIC_DIR").unwrap_or_else(|_| "frontend/dist".into()),
        })
    }
}
