// Guardado de instaladores: `local` en staging (disco de la 89) o S3/R2 en
// producción. La API solo necesita `guardar`, `url_descarga` y `sha256` del archivo.

use crate::config::{S3, Storage};
use crate::error::{Api, Resultado};
use sha2::{Digest, Sha256};
use std::path::{Component, Path, PathBuf};
use tokio::io::AsyncWriteExt;

pub struct Guardado {
    pub clave: String,
    pub tamano: i64,
    pub sha256: String,
}

pub enum Destino {
    Local { dir: PathBuf },
    S3(S3),
}

impl Destino {
    pub fn desde(cfg: &Storage) -> Self {
        match cfg {
            Storage::Local { dir } => Destino::Local { dir: PathBuf::from(dir) },
            Storage::S3(s3) => Destino::S3(s3.clone()),
        }
    }

    /// Verifica que la clave no pueda salir del directorio de subidas. Llega del
    /// cliente y se usa como ruta de disco: `..`, rutas absolutas y separadores
    /// sobrantes se rechazan aquí, no se «limpian».
    fn clave_segura(clave: &str) -> Resultado<&str> {
        let p = Path::new(clave);
        let simple = p.components().count() == 1 && matches!(p.components().next(), Some(Component::Normal(_)));
        if !simple {
            return Err(Api::mala_peticion("nombre de archivo no válido"));
        }
        Ok(clave)
    }

    pub async fn guardar(&self, clave: &str, datos: &[u8]) -> Resultado<Guardado> {
        let clave = Self::clave_segura(clave)?;
        let sha256 = hex::encode(Sha256::digest(datos));
        match self {
            Destino::Local { dir } => {
                tokio::fs::create_dir_all(dir).await.map_err(Api::interno)?;
                let destino = dir.join(clave);
                // Escritura atómica: un `.part` a medias no debe parecer un instalador.
                let temporal = destino.with_extension("part");
                let mut f = tokio::fs::File::create(&temporal).await.map_err(Api::interno)?;
                f.write_all(datos).await.map_err(Api::interno)?;
                f.sync_all().await.map_err(Api::interno)?;
                tokio::fs::rename(&temporal, &destino).await.map_err(Api::interno)?;
            }
            Destino::S3(_) => {
                // Staging no usa R2 y producción no ha llegado todavía: se falla en
                // claro en vez de guardar en local creyendo que quedó en el bucket.
                return Err(Api::nueva(
                    axum::http::StatusCode::NOT_IMPLEMENTED,
                    "S3_NO_CONFIGURADO",
                    "STORAGE_MODE=s3 requiere el cliente de subida; en staging usa local",
                ));
            }
        }
        Ok(Guardado { clave: clave.to_string(), tamano: datos.len() as i64, sha256 })
    }

    /// Ruta en disco para servir la descarga con `local`.
    pub fn ruta_local(&self, clave: &str) -> Resultado<PathBuf> {
        let clave = Self::clave_segura(clave)?;
        match self {
            Destino::Local { dir } => Ok(dir.join(clave)),
            Destino::S3(_) => Err(Api::interno("descarga directa de S3 no implementada")),
        }
    }
}
