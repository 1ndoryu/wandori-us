// Envío de correo. `Mail::Log` imprime el enlace en el log de la 89: así staging
// se prueba sin dominio verificado ni credenciales de proveedor.

use crate::config::Mail;
use std::sync::{Arc, Mutex};
use lettre::message::header::ContentType;
use lettre::message::Mailbox;
use lettre::transport::smtp::authentication::Credentials;
use lettre::{AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor};

/// Correos que la aplicación manda hoy. El asunto y el cuerpo viven aquí para
/// que el enlace sea idéntico en modo `log` y en modo `smtp`.
pub enum Aviso<'a> {
    Verificar { enlace: &'a str },
    Recuperar { enlace: &'a str },
}

impl Aviso<'_> {
    fn asunto(&self) -> &'static str {
        match self {
            Aviso::Verificar { .. } => "Confirma tu correo en Wandori.US",
            Aviso::Recuperar { .. } => "Recupera tu contraseña de Wandori.US",
        }
    }

    fn cuerpo(&self) -> String {
        let (intro, enlace) = match self {
            Aviso::Verificar { enlace } => ("Confirma tu correo para activar la prueba de 14 días:", enlace),
            Aviso::Recuperar { enlace } => ("Abre este enlace para elegir una contraseña nueva:", enlace),
        };
        format!("{intro}\n\n{enlace}\n\nSi no fuiste tú, ignora este mensaje.\n— Wandori.US")
    }
}

/// Buzón en memoria para las pruebas de integración: `enviar` deja aquí el
/// enlace y el test lo saca con [`Buzon::ultimo_para`].
#[derive(Clone, Default)]
pub struct Buzon(Arc<Mutex<Vec<(String, String)>>>);

impl Buzon {
    pub fn nuevo() -> Self {
        Self::default()
    }

    fn guardar(&self, para: &str, cuerpo: String) {
        // Un candado envenenado solo significa que otro test falló aquí; se
        // recupera el dato antes que propagar el pánico al test que sí mira.
        self.0.lock().unwrap_or_else(|e| e.into_inner()).push((para.to_string(), cuerpo));
    }

    /// Último cuerpo enviado a `para` (el enlace va dentro del texto).
    pub fn ultimo_para(&self, para: &str) -> Option<String> {
        let lista = self.0.lock().unwrap_or_else(|e| e.into_inner());
        lista.iter().rev().find(|(destino, _)| destino == para).map(|(_, cuerpo)| cuerpo.clone())
    }
}

/// Extrae el primer enlace http del cuerpo de un aviso.
pub fn enlace_de(cuerpo: &str) -> Option<String> {
    cuerpo.split_whitespace().find(|t| t.starts_with("http")).map(|t| t.to_string())
}

pub async fn enviar(cfg: &Mail, para: &str, aviso: Aviso<'_>) -> Result<(), String> {
    let (de, transporte) = match cfg {
        Mail::Log => {
            // El enlace va al log sin credenciales: es lo único que staging necesita.
            tracing::info!(correo = %para, asunto = %aviso.asunto(), "{}", aviso.cuerpo().replace('\n', " | "));
            return Ok(());
        }
        Mail::Memoria(buzon) => {
            buzon.guardar(para, aviso.cuerpo());
            return Ok(());
        }
        Mail::Smtp { host, user, pass, from } => {
            let de: Mailbox = from.parse().map_err(|e| format!("MAIL_FROM no válido: {e}"))?;
            let transporte = AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(host)
                .map_err(|e| format!("SMTP_HOST no válido: {e}"))?
                .credentials(Credentials::new(user.clone(), pass.clone()))
                .build();
            (de, transporte)
        }
    };

    let mensaje = Message::builder()
        .from(de)
        .to(para.parse().map_err(|e| format!("correo destino no válido: {e}"))?)
        .subject(aviso.asunto())
        .header(ContentType::TEXT_PLAIN)
        .body(aviso.cuerpo())
        .map_err(|e| e.to_string())?;
    transporte.send(mensaje).await.map_err(|e| e.to_string())?;
    Ok(())
}
