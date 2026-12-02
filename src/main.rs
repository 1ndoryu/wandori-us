// WANDORIUS — backend de licencias, descargas y suscripción de los plugins VST.
// El orden de arranque es: configuración (falla en claro si falta un secreto),
// pool perezoso de Postgres (el servicio abre puerto aunque la BD tarde) y rutas.

use std::net::SocketAddr;
use wandorius::{rutas, Config, Estado};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    // En el taller el entorno llega por `envRemoto`; en local, por `.env`.
    let _ = dotenvy::dotenv();

    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()),
        )
        .init();

    let cfg = Config::desde_entorno()?;
    let estado = Estado::nuevo(cfg.clone()).await?;
    // Las migraciones se aplican al arrancar: en el taller la BD se recrea desde
    // el portátil y un esquema viejo daría errores confusos en la primera petición.
    if let Err(err) = estado.migrar().await {
        tracing::error!("no se pudieron aplicar las migraciones: {err:?}");
    }
    let app = rutas::router(estado);

    let addr: SocketAddr = format!("{}:{}", cfg.host, cfg.port).parse()?;
    tracing::info!("WANDORIUS escuchando en {addr}");
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app)
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await?;
    Ok(())
}
