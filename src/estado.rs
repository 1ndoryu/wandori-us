// Estado compartido por todos los manejadores: configuración, pool y contadores.

use crate::config::Config;
use crate::error::{Api, Resultado};
use crate::limite::Limite;
use sqlx::postgres::PgPoolOptions;
use sqlx::PgPool;
use std::sync::Arc;

#[derive(Clone)]
pub struct Estado {
    pub cfg: Arc<Config>,
    pub bd: PgPool,
    pub limite: Arc<Limite>,
    pub http: reqwest::Client,
}

impl Estado {
    pub async fn nuevo(cfg: Config) -> Result<Self, Box<dyn std::error::Error>> {
        // `connect_lazy`: si la BD no responde, el servicio abre el puerto y el
        // health devuelve 503; morir antes de escuchar solo impide diagnosticar.
        let bd = PgPoolOptions::new().max_connections(10).connect_lazy(&cfg.database_url)?;
        // Un cliente compartido evita abrir un pool TLS por petición a Stripe.
        let http = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(15))
            .build()?;
        Ok(Self { cfg: Arc::new(cfg), bd, limite: Arc::new(Limite::nuevo()), http })
    }

    /// Ejecuta las migraciones pendientes. Se llama una vez al arrancar en modo
    /// taller; si la BD no responde el proceso sigue y el health lo dice.
    pub async fn migrar(&self) -> Resultado<()> {
        sqlx::migrate!("./migrations").run(&self.bd).await.map_err(Api::interno)
    }
}
