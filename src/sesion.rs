// Sesión de navegador: cookie `HttpOnly` con `user_id` firmado en HMAC-SHA256.
// No se guarda nada en el servidor (no hay tabla de sesiones y reiniciar no cierra
// a nadie); la firma impide que un cliente se invente un `user_id`.

use crate::error::{Api, Resultado};
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use hmac::{Hmac, Mac};
use sha2::Sha256;
use uuid::Uuid;

type HmacSha256 = Hmac<Sha256>;

pub const NOMBRE: &str = "wandorius_sesion";
/// 30 días: el usuario no debe volver a entrar cada vez que abre /account.
const DIAS: i64 = 30;

fn firmar(secreto: &str, datos: &str) -> String {
    let mut mac = HmacSha256::new_from_slice(secreto.as_bytes()).expect("HMAC admite cualquier clave");
    mac.update(datos.as_bytes());
    hex::encode(mac.finalize().into_bytes())
}

pub fn valor(secreto: &str, usuario: Uuid) -> String {
    let cuerpo = usuario.to_string();
    format!("{cuerpo}.{}", firmar(secreto, &cuerpo))
}

/// Comprueba la firma en tiempo constante y devuelve el usuario.
pub fn leer(secreto: &str, valor: &str) -> Option<Uuid> {
    let (cuerpo, firma) = valor.split_once('.')?;
    let esperado = firmar(secreto, cuerpo);
    // `eq` de HMAC compara en tiempo constante; comparar strings filtraría la firma.
    if !constante_igual(&esperado, firma) {
        return None;
    }
    Uuid::parse_str(cuerpo).ok()
}

fn constante_igual(a: &str, b: &str) -> bool {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    if a.len() != b.len() {
        return false;
    }
    a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

/// Cookie de sesión. `secure` depende del esquema público: en staging por túnel
/// es https, en `http://127.0.0.1` no, y una cookie `Secure` ahí no se guardaría.
pub fn cookie(secreto: &str, usuario: Uuid, seguro: bool) -> Cookie<'static> {
    Cookie::build((NOMBRE, valor(secreto, usuario)))
        .path("/")
        .http_only(true)
        .same_site(SameSite::Lax)
        .secure(seguro)
        .max_age(time::Duration::days(DIAS))
        .build()
}

pub fn borrar() -> Cookie<'static> {
    Cookie::build((NOMBRE, "")).path("/").http_only(true).same_site(SameSite::Lax).max_age(time::Duration::seconds(0)).build()
}

/// Extrae el usuario de la cookie. `Api` con 401 si falta o está manipulada.
pub fn exigir(secreto: &str, jar: &CookieJar) -> Resultado<Uuid> {
    jar.get(NOMBRE)
        .and_then(|c| leer(secreto, c.value()))
        .ok_or_else(|| Api::no_autorizado("NO_SESSION", "inicia sesión"))
}
