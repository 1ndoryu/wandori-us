// Catálogo de plugins, versiones, changelogs, descargas y la subida de releases.
// Todo lo público es de solo lectura: la única escritura es `/api/admin/releases`,
// autenticada con `X-Admin-Token`.

use super::{constante_igual, usuario_actual};
use crate::almacen::{Destino, Entrega};
use crate::error::{cod, Api, Resultado};
use crate::estado::Estado;
use axum::body::Bytes;
use axum::extract::{Path, Query, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use axum_extra::extract::cookie::CookieJar;
use chrono::{DateTime, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

#[derive(serde::Serialize, sqlx::FromRow)]
pub struct Plugin {
    slug: String,
    name: String,
    tagline_en: String,
    tagline_es: String,
    vst3_class_id: String,
    status: String,
    latest_version: Option<String>,
    published_at: Option<DateTime<Utc>>,
}

/// Filas con nombre para `query_as!`: la macro coteja los nombres de columna
/// con los campos, y una tupla de tipos no lo permite.
struct Fichero {
    storage_key: String,
    filename: String,
}

struct Versiones {
    version: String,
    channel: String,
    changelog_en: String,
    changelog_es: String,
    published_at: DateTime<Utc>,
}

/// `GET /api/plugins` — el catálogo con la última versión estable de cada uno.
pub async fn plugins(State(e): State<Estado>) -> Resultado<Json<Value>> {
    // `query_as!` valida el SQL en compilación contra `.sqlx/` (caché versionada):
    // en la imagen Docker no hay base de datos a la que conectarse.
    let lista = sqlx::query_as!(
        Plugin,
        r#"SELECT p.slug, p.name, p.tagline_en, p.tagline_es, p.vst3_class_id, p.status,
                  r.version AS "latest_version?", r.published_at AS "published_at?"
             FROM plugins p
             LEFT JOIN LATERAL (
                  SELECT version, published_at FROM releases
                   WHERE plugin_slug = p.slug AND channel = 'stable'
                   ORDER BY published_at DESC LIMIT 1
             ) r ON TRUE
            WHERE p.status <> 'hidden'
            ORDER BY p.sort_order, p.slug"#,
    )
    .fetch_all(&e.bd)
    .await?;
    Ok(Json(json!({ "plugins": lista })))
}

#[derive(Deserialize)]
pub struct Ultima {
    plugin: String,
    os: Option<String>,
    version: Option<String>,
}

/// Fila de `GET /api/releases/latest`. Es un struct y no una tupla de nueve
/// tipos porque `query_as!` coteja los nombres de columna con los campos.
struct FilaUltima {
    version: String,
    changelog_en: String,
    changelog_es: String,
    channel: String,
    min_supported: Option<String>,
    id: Uuid,
    filename: String,
    size_bytes: i64,
    sha256: String,
}

/// `GET /api/releases/latest` — lo consulta el updater del plugin. Público a
/// propósito: el plugin sin licencia también debe poder avisar de una versión.
pub async fn ultima(State(e): State<Estado>, Query(q): Query<Ultima>) -> Resultado<Json<Value>> {
    let fila = sqlx::query_as!(
        FilaUltima,
        r#"SELECT r.version, r.changelog_en, r.changelog_es, r.channel, r.min_supported,
                  a.id, a.filename, a.size_bytes, a.sha256
             FROM releases r
             JOIN release_artifacts a ON a.release_id = r.id
            WHERE r.plugin_slug = $1 AND r.channel = 'stable' AND a.os_arch = $2
            ORDER BY r.published_at DESC LIMIT 1"#,
        &q.plugin,
        q.os.as_deref().unwrap_or("win-x64"),
    )
    .fetch_optional(&e.bd)
    .await?
    .ok_or_else(|| Api::no_encontrado("no hay versiones publicadas para ese plugin"))?;

    let FilaUltima { version, changelog_en, changelog_es, channel: _canal, min_supported,
                     id: artefacto, filename, size_bytes: tamano, sha256 } = fila;
    let actual = q.version.as_deref().unwrap_or_default();
    // `force_update` cuando la instalada es anterior a la mínima soportada; sin
    // `min_supported` nunca se fuerza.
    let force = match (min_supported.as_deref(), actual.is_empty()) {
        (Some(min), false) => comparar_semver(actual, min) == std::cmp::Ordering::Less,
        _ => false,
    };
    let disponible = actual.is_empty() || comparar_semver(actual, &version) == std::cmp::Ordering::Less;

    Ok(Json(json!({
        "latest_version": version,
        "update_available": disponible,
        "force_update": force,
        "changelog_en": changelog_en,
        "changelog_es": changelog_es,
        "artifact": { "id": artefacto, "filename": filename, "size_bytes": tamano, "sha256": sha256 },
        // A la página de descargas y no a la cuenta: allí está el instalador de la versión nueva.
        "download_page_url": format!("{}/downloads?plugin={}", e.cfg.public_base_url, q.plugin),
    })))
}

/// Comparación SemVer por números; los pre-release cuentan como anteriores.
fn comparar_semver(a: &str, b: &str) -> std::cmp::Ordering {
    fn partes(v: &str) -> (Vec<u64>, bool) {
        let (nucleo, pre) = v.split_once('-').unwrap_or((v, ""));
        let numeros = nucleo.split('.').map(|n| n.parse().unwrap_or(0)).collect();
        (numeros, pre.is_empty())
    }
    let ((na, estable_a), (nb, estable_b)) = (partes(a), partes(b));
    na.cmp(&nb).then(estable_a.cmp(&estable_b))
}

/// `GET /api/plugins/:slug/changelog` — historial completo, más nuevo primero.
pub async fn changelog(State(e): State<Estado>, Path(slug): Path<String>) -> Resultado<Json<Value>> {
    let existe = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM plugins WHERE slug = $1 AND status <> 'hidden'")
        .bind(&slug)
        .fetch_one(&e.bd)
        .await?;
    if existe == 0 {
        return Err(Api::no_encontrado("plugin desconocido"));
    }
    let versiones = sqlx::query_as!(
        Versiones,
        "SELECT version, channel, changelog_en, changelog_es, published_at FROM releases
          WHERE plugin_slug = $1 ORDER BY published_at DESC",
        &slug,
    )
    .fetch_all(&e.bd)
    .await?;
    let versiones: Vec<Value> = versiones
        .into_iter()
        .map(|Versiones { version, channel: canal, changelog_en: en, changelog_es: es, published_at: fecha }| {
            json!({ "version": version, "channel": canal, "changelog_en": en, "changelog_es": es, "published_at": fecha })
        })
        .collect();
    Ok(Json(json!({ "slug": slug, "releases": versiones })))
}

/// `GET /api/downloads/:artifact_id` — exige sesión con correo confirmado; con
/// almacenamiento local sirve el archivo, con R2 redirige a una URL prefirmada
/// de cinco minutos para que el instalador no pase por la 66.
pub async fn descargar(
    State(e): State<Estado>,
    jar: CookieJar,
    Path(artefacto): Path<Uuid>,
) -> Resultado<Response> {
    let usuario = usuario_actual(&e, &jar).await?;
    if usuario.email_verified_at.is_none() {
        return Err(Api::prohibido(cod::EMAIL_NOT_VERIFIED, "confirma tu correo para descargar"));
    }

    let fichero = sqlx::query_as!(
        Fichero,
        "SELECT storage_key, filename FROM release_artifacts WHERE id = $1",
        artefacto,
    )
    .fetch_optional(&e.bd)
    .await?
    .ok_or_else(|| Api::no_encontrado("artefacto desconocido"))?;
    let (clave, archivo) = (fichero.storage_key, fichero.filename);

    let destino = Destino::desde(&e.cfg.storage);
    let datos = match destino.entrega(&clave).await? {
        // Con R2 el archivo no pasa por el servidor: el navegador va directo al
        // bucket. `303 See Other` conserva el método GET y el destino temporal.
        Entrega::Redirigir(url) => {
            return Ok((StatusCode::SEE_OTHER, [(header::LOCATION, url)]).into_response())
        }
        Entrega::Bytes(datos) => datos,
    };

    // Nombre en ASCII sin comillas: la cabecera no admite el nombre original si
    // trae acentos o comillas, y ahí es donde se cuela una inyección.
    let seguro: String = archivo
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_') { c } else { '_' })
        .collect();
    Ok((
        [
            (header::CONTENT_TYPE, "application/octet-stream".to_string()),
            (header::CONTENT_DISPOSITION, format!("attachment; filename=\"{seguro}\"")),
        ],
        datos,
    )
        .into_response())
}

/// Cuerpo de `/api/admin/releases`: JSON con el binario en base64. Evita montar
/// un parser multipart para un único cliente, `release-plugin.mjs`.
#[derive(Deserialize)]
pub struct NuevaRelease {
    plugin: String,
    version: String,
    channel: Option<String>,
    changelog_en: String,
    changelog_es: String,
    min_supported: Option<String>,
    os_arch: Option<String>,
    format: String,
    filename: String,
    #[serde(default)]
    force: bool,
    artifact_base64: String,
}

pub async fn subir_release(
    State(e): State<Estado>,
    cabeceras: HeaderMap,
    cuerpo: Bytes,
) -> Resultado<Response> {
    let token = cabeceras
        .get("x-admin-token")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| Api::no_autorizado("NO_ADMIN_TOKEN", "falta X-Admin-Token"))?;
    // Comparación en tiempo constante: el token se adivina byte a byte si no.
    if !constante_igual(token, &e.cfg.admin_release_token) {
        return Err(Api::no_autorizado("NO_ADMIN_TOKEN", "token de administración no válido"));
    }

    let peticion: NuevaRelease =
        serde_json::from_slice(&cuerpo).map_err(|_| Api::mala_peticion("cuerpo JSON no válido"))?;
    let canal = match peticion.channel.as_deref() {
        Some("beta") => "beta",
        _ => "stable",
    };
    let formato_ok = matches!(peticion.format.as_str(), "installer_exe" | "suite_exe" | "vst3_zip");
    if !formato_ok {
        return Err(Api::mala_peticion("format debe ser installer_exe, suite_exe o vst3_zip"));
    }
    let existe = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM plugins WHERE slug = $1")
        .bind(&peticion.plugin)
        .fetch_one(&e.bd)
        .await?;
    if existe == 0 {
        return Err(Api::mala_peticion("plugin desconocido"));
    }

    use base64::Engine;
    let datos = base64::engine::general_purpose::STANDARD
        .decode(peticion.artifact_base64.trim())
        .map_err(|_| Api::mala_peticion("artifact_base64 no es base64"))?;
    if datos.is_empty() {
        return Err(Api::mala_peticion("el artefacto está vacío"));
    }

    // La clave incluye versión y archivo: dos subidas nunca se pisan y la URL de
    // descarga no adivina la siguiente versión a partir de la anterior.
    let clave = format!("{}-{}-{}", peticion.plugin, peticion.version, peticion.filename);
    let guardado = Destino::desde(&e.cfg.storage).guardar(&clave, &datos).await?;

    let mut tx = e.bd.begin().await?;
    let release = sqlx::query_scalar::<_, Uuid>(
        "INSERT INTO releases (plugin_slug, version, channel, changelog_en, changelog_es, min_supported)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (plugin_slug, version, channel) DO UPDATE
           SET changelog_en = EXCLUDED.changelog_en,
               changelog_es = EXCLUDED.changelog_es,
               min_supported = EXCLUDED.min_supported
         RETURNING id",
    )
    .bind(&peticion.plugin)
    .bind(&peticion.version)
    .bind(canal)
    .bind(&peticion.changelog_en)
    .bind(&peticion.changelog_es)
    .bind(&peticion.min_supported)
    .fetch_one(&mut *tx)
    .await?;

    let artefacto = sqlx::query_scalar::<_, Uuid>(
        "INSERT INTO release_artifacts
           (release_id, os_arch, format, filename, storage_key, size_bytes, sha256)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (release_id, os_arch, format) DO UPDATE
           SET filename = EXCLUDED.filename, storage_key = EXCLUDED.storage_key,
               size_bytes = EXCLUDED.size_bytes, sha256 = EXCLUDED.sha256
         RETURNING id",
    )
    .bind(release)
    .bind(peticion.os_arch.as_deref().unwrap_or("win-x64"))
    .bind(&peticion.format)
    .bind(&peticion.filename)
    .bind(&guardado.clave)
    .bind(guardado.tamano)
    .bind(&guardado.sha256)
    .fetch_one(&mut *tx)
    .await?;
    tx.commit().await?;

    tracing::info!(plugin = %peticion.plugin, version = %peticion.version, sha256 = %guardado.sha256, "release publicada");
    Ok((
        StatusCode::CREATED,
        Json(json!({
            "release_id": release,
            "artifact_id": artefacto,
            "sha256": guardado.sha256,
            "size_bytes": guardado.tamano,
            "force": peticion.force,
        })),
    )
        .into_response())
}

#[cfg(test)]
mod tests {
    use super::comparar_semver;
    use std::cmp::Ordering;

    #[test]
    fn semver_ordena_por_numeros_y_pre_release() {
        assert_eq!(comparar_semver("1.0.0", "1.0.0"), Ordering::Equal);
        assert_eq!(comparar_semver("1.0.1", "1.0.0"), Ordering::Greater);
        assert_eq!(comparar_semver("1.10.0", "1.9.0"), Ordering::Greater);
        // Un pre-release es anterior a su versión final.
        assert_eq!(comparar_semver("1.0.0-beta", "1.0.0"), Ordering::Less);
    }
}
