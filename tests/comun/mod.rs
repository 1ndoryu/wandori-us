// Utilidades de las pruebas de integración: montan el router completo en memoria
// (sin abrir puerto) y hablan HTTP contra él como lo haría el navegador.
//
// La base de datos la aporta `#[sqlx::test]`: crea una base nueva por prueba con
// las migraciones aplicadas, así que dos pruebas nunca comparten estado.
//
// Cada archivo de `tests/` compila este módulo por separado y no usa todas las
// ayudas: sin este `allow`, media docena de avisos de código muerto por binario.
#![allow(dead_code)]

use axum::body::Body;
use axum::http::{header, HeaderMap, Method, Request, StatusCode};
use axum::Router;
use base64::Engine;
use ed25519_dalek::SigningKey;
use http_body_util::BodyExt;
use wandorius::config::{Mail, Storage, Stripe};
use wandorius::correo::Buzon;
use wandorius::estado::Estado;
use wandorius::{rutas, Config};
use sqlx::PgPool;
use std::sync::Arc;
use tower::ServiceExt;
use uuid::Uuid;

/// Banco de pruebas: el estado que ven los manejadores, el router montado y el
/// buzón donde aterrizan los correos.
pub struct Banco {
    pub estado: Estado,
    pub app: Router,
    pub buzon: Buzon,
}

/// Configuración de prueba. El pool no se usa aquí: lo aporta `#[sqlx::test]` y
/// se monta en `Banco::nuevo`; la URL solo rellena un campo obligatorio.
pub fn config(buzon: &Buzon) -> Config {
    Config {
        // El pool ya existe; esta URL solo evita que algun test lea la real.
        database_url: String::from("no se usa: el pool lo pone la prueba"),
        host: "127.0.0.1".into(),
        port: 3108,
        public_base_url: "http://127.0.0.1:3108".into(),
        session_secret: wandorius::config::SESION_DE_PRUEBAS.into(),
        // Clave fija: la firma se verifica contra esta misma pública.
        firma: SigningKey::from_bytes(&[7u8; 32]),
        kid: "k1".into(),
        admin_release_token: "token-de-admin-de-pruebas-0000000000".into(),
        mail: Mail::Memoria(buzon.clone()),
        // Un directorio por banco: `#[sqlx::test]` corre en paralelo y dos pruebas
        // que suben `Replica-1.0.0-Setup.exe` se pisarían el archivo.
        storage: Storage::Local {
            dir: std::env::temp_dir().join(format!("wandorius-pruebas-{}", Uuid::new_v4())).to_string_lossy().into_owned(),
        },
        stripe: Stripe {
            // Sin clave real: `checkout` responde STRIPE_NO_CONFIGURADO en claro.
            secret_key: String::new(),
            webhook_secret: "whsec_pruebas".into(),
            price_id: "price_pruebas".into(),
            // `mock` acepta cualquier firma: aquí se quiere el camino real, que es
            // justo el que valida el HMAC del webhook.
            mock: false,
        },
        static_dir: "no-existe".into(),
    }
}

impl Banco {
    pub fn nuevo(pool: PgPool) -> Self {
        Self::con_config(pool, config(&Buzon::nuevo()))
    }

    /// Banco con otra configuración (Stripe sin clave, por ejemplo). No hay
    /// `cfg_mut`: el router copia el estado al montarse y un `Arc::make_mut`
    /// posterior dejaría al router con la configuración vieja.
    pub fn con_config(pool: PgPool, cfg: Config) -> Self {
        let buzon = match &cfg.mail {
            Mail::Memoria(b) => b.clone(),
            _ => Buzon::nuevo(),
        };
        let estado = Estado {
            cfg: Arc::new(cfg),
            bd: pool,
            limite: Arc::new(wandorius::limite::Limite::nuevo()),
            http: reqwest::Client::new(),
        };
        let app = rutas::router(estado.clone());
        Self { estado, app, buzon }
    }

    pub async fn pedir(&self, metodo: Method, ruta: &str, cookie: Option<&str>, cuerpo: Option<serde_json::Value>) -> Respuesta {
        let mut peticion = Request::builder().method(metodo).uri(ruta).header(header::CONTENT_TYPE, "application/json");
        if let Some(c) = cookie {
            peticion = peticion.header(header::COOKIE, c);
        }
        let cuerpo = match cuerpo {
            Some(v) => Body::from(serde_json::to_vec(&v).unwrap()),
            None => Body::empty(),
        };
        let respuesta = self.app.clone().oneshot(peticion.body(cuerpo).unwrap()).await.unwrap();
        let estado = respuesta.status();
        let cabeceras = respuesta.headers().clone();
        let bytes = respuesta.into_body().collect().await.unwrap().to_bytes().to_vec();
        Respuesta { estado, cabeceras, bytes }
    }

    /// POST de JSON. La mayoría de los casos del contrato son de este tipo.
    pub async fn post(&self, ruta: &str, cookie: Option<&str>, cuerpo: serde_json::Value) -> Respuesta {
        self.pedir(Method::POST, ruta, cookie, Some(cuerpo)).await
    }

    pub async fn get(&self, ruta: &str, cookie: Option<&str>) -> Respuesta {
        self.pedir(Method::GET, ruta, cookie, None).await
    }

    /// Petición con cuerpo crudo y cabeceras propias: el webhook de Stripe firma
    /// sus bytes exactos y la subida de releases necesita `X-Admin-Token`.
    pub async fn crudo(&self, metodo: Method, ruta: &str, cabeceras: &[(&str, String)], cuerpo: &[u8]) -> Respuesta {
        let mut peticion = Request::builder().method(metodo).uri(ruta);
        for (nombre, valor) in cabeceras {
            peticion = peticion.header(*nombre, valor);
        }
        let respuesta = self.app.clone().oneshot(peticion.body(Body::from(cuerpo.to_vec())).unwrap()).await.unwrap();
        let estado = respuesta.status();
        let cabeceras = respuesta.headers().clone();
        let bytes = respuesta.into_body().collect().await.unwrap().to_bytes().to_vec();
        Respuesta { estado, cabeceras, bytes }
    }
}

pub struct Respuesta {
    pub estado: StatusCode,
    pub cabeceras: HeaderMap,
    pub bytes: Vec<u8>,
}

impl Respuesta {
    pub fn json(&self) -> serde_json::Value {
        serde_json::from_slice(&self.bytes).unwrap_or(serde_json::Value::Null)
    }

    /// Código de error del contrato (`{error, detalle}`), para asertar el caso
    /// concreto y no solo el número HTTP.
    pub fn codigo(&self) -> String {
        self.json()["error"].as_str().unwrap_or_default().to_string()
    }

    /// Cookie de sesión que devolvió `login`, lista para reenviar.
    pub fn cookie(&self) -> String {
        let crudo = self.cabeceras.get(header::SET_COOKIE).and_then(|v| v.to_str().ok()).unwrap_or("");
        crudo.split(';').next().unwrap_or("").to_string()
    }
}

/// Cookie firmada a mano. Sirve para los casos que el login no deja alcanzar
/// (cuenta sin verificar, equipo revocado).
pub fn cookie_de(usuario: Uuid) -> String {
    format!("wandorius_sesion={}", wandorius::sesion::valor(wandorius::config::SESION_DE_PRUEBAS, usuario))
}

pub fn base64(datos: &[u8]) -> String {
    base64::engine::general_purpose::STANDARD.encode(datos)
}

/// Huella de máquina: exactamente lo que produce §3.3 (sha256 en hex).
pub fn maquina(semilla: &str) -> String {
    use sha2::Digest;
    hex::encode(sha2::Sha256::digest(semilla.as_bytes()))
}

/// Pide autorización PKCE y canjea el código, como haría el plugin. Devuelve la
/// respuesta del canje (`refresh_token` + `lease`) o el error de la API, que es
/// lo que miran las pruebas negativas: el 402 llega aquí, no al autorizar.
pub async fn activar(
    banco: &Banco,
    cookie: &str,
    maquina: &str,
) -> Result<serde_json::Value, (StatusCode, String)> {
    let verificador = wandorius::rutas::token_aleatorio();
    let desafio = wandorius::rutas::base64url_sha256(verificador.as_bytes());
    let r = banco
        .post(
            "/api/auth/plugin/authorize",
            Some(cookie),
            serde_json::json!({
                "machine_hash": maquina,
                "device_name": "Estudio",
                "os_info": "Windows 11",
                "code_challenge": desafio,
            }),
        )
        .await;
    if r.estado != StatusCode::OK {
        return Err((r.estado, r.codigo()));
    }
    let codigo = r.json()["code"].as_str().unwrap().to_string();
    let r = banco
        .post(
            "/api/auth/plugin/exchange",
            None,
            serde_json::json!({
                "code": codigo,
                "code_verifier": verificador,
                "machine_hash": maquina,
            }),
        )
        .await;
    if r.estado != StatusCode::OK {
        return Err((r.estado, r.codigo()));
    }
    Ok(r.json())
}

/// Saca del buzón el último enlace enviado a `para` y devuelve el valor de
/// `token=`. Es lo que haría el usuario abriendo su correo.
pub fn enlace_y_token(banco: &Banco, para: &str, ruta: &str) -> String {
    let cuerpo = banco.buzon.ultimo_para(para).unwrap_or_else(|| panic!("sin correo para {para}"));
    let enlace = wandorius::correo::enlace_de(&cuerpo).expect("el aviso no lleva enlace");
    assert!(enlace.contains(ruta), "el enlace {enlace} no apunta a {ruta}");
    enlace.split("token=").nth(1).expect("el enlace no lleva token").to_string()
}

/// Cuenta verificada lista para los casos que necesitan sesión: crea el usuario,
/// confirma el correo y devuelve su cookie de sesión firmada.
pub async fn cuenta_verificada(banco: &Banco, correo: &str) -> String {
    let r = banco.post("/api/auth/register", None, serde_json::json!({
        "email": correo,
        "password": "contrasena-larga",
    })).await;
    assert_eq!(r.estado, StatusCode::CREATED);
    let token = enlace_y_token(banco, correo, "/auth/verify");
    let r = banco.post("/api/auth/verify-email", None, serde_json::json!({ "token": token })).await;
    assert_eq!(r.estado, StatusCode::OK);
    let id = sqlx::query_scalar::<_, Uuid>("SELECT id FROM users WHERE email = $1")
        .bind(correo)
        .fetch_one(&banco.estado.bd)
        .await
        .unwrap();
    cookie_de(id)
}
