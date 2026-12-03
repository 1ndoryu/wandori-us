// SF-126: catálogo público, subida de una release con `X-Admin-Token`,
// consulta de la última versión y descarga autenticada con `sha256` comprobado.

mod comun;

use axum::http::{header, Method, StatusCode};
use comun::{base64, cuenta_verificada, cookie_de, Banco};
use sha2::{Digest, Sha256};
use uuid::Uuid;

const TOKEN: &str = "token-de-admin-de-pruebas-0000000000";

/// Sube un artefacto como `release-plugin.mjs`. Devuelve la respuesta.
async fn publicar(b: &Banco, version: &str, contenido: &[u8], token: Option<&str>) -> comun::Respuesta {
    let cuerpo = serde_json::json!({
        "plugin": "replica",
        "version": version,
        "changelog_en": "First release",
        "changelog_es": "Primera versión",
        "format": "installer_exe",
        "filename": format!("Replica-{version}-Setup.exe"),
        "artifact_base64": base64(contenido),
    });
    let mut cabeceras = vec![(header::CONTENT_TYPE.as_str(), "application/json".to_string())];
    if let Some(t) = token {
        cabeceras.push(("x-admin-token", t.to_string()));
    }
    b.crudo(Method::POST, "/api/admin/releases", &cabeceras, &serde_json::to_vec(&cuerpo).unwrap()).await
}

#[sqlx::test(migrations = "./migrations")]
async fn el_catalogo_publico_solo_muestra_los_plugins_activos(bd: sqlx::PgPool) {
    // Pulso y Separador siguen en el seed con `status = 'hidden'` hasta que estén listos: el
    // catálogo público no debe listarlos ni servir su historial.
    let b = Banco::nuevo(bd);
    let r = b.get("/api/plugins", None).await;
    assert_eq!(r.estado, StatusCode::OK);
    let lista = r.json();
    let plugins = lista["plugins"].as_array().unwrap();
    let slugs: Vec<&str> = plugins.iter().map(|p| p["slug"].as_str().unwrap()).collect();
    assert_eq!(slugs, vec!["replica", "gramo"]);

    let replica = plugins.iter().find(|p| p["slug"] == "replica").unwrap();
    assert_eq!(replica["latest_version"], serde_json::Value::Null);

    // Tampoco se puede consultar su historial como si estuviera publicado.
    assert_eq!(b.get("/api/plugins/pulso/changelog", None).await.estado, StatusCode::NOT_FOUND);
    assert_eq!(b.get("/api/plugins/separador/changelog", None).await.estado, StatusCode::NOT_FOUND);
}

#[sqlx::test(migrations = "./migrations")]
async fn subir_y_descargar_verifica_el_sha256(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    let contenido = b"instalador-de-prueba-con-bytes-binarios\x00\x01\x02";

    // Sin token: 401. Con token ajeno: 401.
    assert_eq!(publicar(&b, "1.0.0", contenido, None).await.estado, StatusCode::UNAUTHORIZED);
    assert_eq!(publicar(&b, "1.0.0", contenido, Some("otro-token")).await.estado, StatusCode::UNAUTHORIZED);

    let r = publicar(&b, "1.0.0", contenido, Some(TOKEN)).await;
    assert_eq!(r.estado, StatusCode::CREATED);
    let subida = r.json();
    let esperado = hex::encode(Sha256::digest(contenido));
    assert_eq!(subida["sha256"], esperado);

    // El catálogo ya muestra la versión publicada.
    let r = b.get("/api/plugins", None).await;
    let replica = r.json()["plugins"].as_array().unwrap().iter().find(|p| p["slug"] == "replica").cloned().unwrap();
    assert_eq!(replica["latest_version"], "1.0.0");

    // `/api/releases/latest` es lo que consulta el updater.
    let r = b.get("/api/releases/latest?plugin=replica", None).await;
    assert_eq!(r.estado, StatusCode::OK);
    let ultima = r.json();
    assert_eq!(ultima["latest_version"], "1.0.0");
    assert_eq!(ultima["update_available"], true);
    assert_eq!(ultima["artifact"]["sha256"], esperado);

    // Descarga sin sesión: 401. Con sesión verificada: los mismos bytes.
    let id = ultima["artifact"]["id"].as_str().unwrap().to_string();
    assert_eq!(b.get(&format!("/api/downloads/{id}"), None).await.estado, StatusCode::UNAUTHORIZED);

    let cookie = cuenta_verificada(&b, "descarga@example.com").await;
    let r = b.get(&format!("/api/downloads/{id}"), Some(&cookie)).await;
    assert_eq!(r.estado, StatusCode::OK);
    assert_eq!(r.bytes, contenido);
    assert_eq!(hex::encode(Sha256::digest(&r.bytes)), esperado);
    let disposicion = r.cabeceras.get(header::CONTENT_DISPOSITION).and_then(|v| v.to_str().ok()).unwrap();
    assert!(disposicion.starts_with("attachment; filename=\"Replica-1.0.0-Setup.exe\""));
}

#[sqlx::test(migrations = "./migrations")]
async fn un_equipo_con_correo_sin_verificar_no_descarga(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    publicar(&b, "1.0.0", b"binario", Some(TOKEN)).await;
    let id = b.get("/api/releases/latest?plugin=replica", None).await.json()["artifact"]["id"].as_str().unwrap().to_string();

    // Cookie de una cuenta sin confirmar: el 403 es del contrato, no del login.
    b.post("/api/auth/register", None, serde_json::json!({
        "email": "sinconfirmar@example.com",
        "password": "contrasena-larga",
    })).await;
    let usuario: Uuid = sqlx::query_scalar("SELECT id FROM users WHERE email = 'sinconfirmar@example.com'")
        .fetch_one(&b.estado.bd)
        .await
        .unwrap();
    let r = b.get(&format!("/api/downloads/{id}"), Some(&cookie_de(usuario))).await;
    assert_eq!(r.estado, StatusCode::FORBIDDEN);
    assert_eq!(r.codigo(), "EMAIL_NOT_VERIFIED");
}

#[sqlx::test(migrations = "./migrations")]
async fn subir_dos_veces_la_misma_version_reemplaza_el_artefacto(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    publicar(&b, "1.0.0", b"primero", Some(TOKEN)).await;
    let r = publicar(&b, "1.0.0", b"segundo", Some(TOKEN)).await;
    assert_eq!(r.estado, StatusCode::CREATED);

    let releases: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM releases WHERE plugin_slug = 'replica'")
        .fetch_one(&b.estado.bd)
        .await
        .unwrap();
    assert_eq!(releases, 1, "la misma versión no debe duplicar la release");

    let id = b.get("/api/releases/latest?plugin=replica", None).await.json()["artifact"]["id"].as_str().unwrap().to_string();
    let cookie = cuenta_verificada(&b, "reemplazo@example.com").await;
    assert_eq!(b.get(&format!("/api/downloads/{id}"), Some(&cookie)).await.bytes, b"segundo");
}

#[sqlx::test(migrations = "./migrations")]
async fn la_version_mas_nueva_es_la_que_sale_y_el_changelog_las_lista_todas(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    publicar(&b, "1.0.0", b"uno", Some(TOKEN)).await;
    publicar(&b, "1.1.0", b"dos", Some(TOKEN)).await;

    let r = b.get("/api/releases/latest?plugin=replica&version=1.0.0", None).await;
    assert_eq!(r.json()["latest_version"], "1.1.0");
    assert_eq!(r.json()["update_available"], true);

    // Ya en la última: no hay actualización.
    let r = b.get("/api/releases/latest?plugin=replica&version=1.1.0", None).await;
    assert_eq!(r.json()["update_available"], false);

    let r = b.get("/api/plugins/replica/changelog", None).await;
    assert_eq!(r.json()["releases"].as_array().unwrap().len(), 2);
    assert_eq!(b.get("/api/plugins/no-existe/changelog", None).await.estado, StatusCode::NOT_FOUND);
}

#[sqlx::test(migrations = "./migrations")]
async fn los_cuerpos_invalidos_de_la_subida_se_rechazan(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);

    // Plugin que no existe.
    let r = publicar_con_plugin(&b, "nada", "1.0.0").await;
    assert_eq!(r.estado, StatusCode::BAD_REQUEST);

    // Base64 roto.
    let cuerpo = serde_json::json!({
        "plugin": "replica", "version": "1.0.0",
        "changelog_en": "x", "changelog_es": "x",
        "format": "installer_exe", "filename": "a.exe",
        "artifact_base64": "no-es-base64!!",
    });
    let respuesta = pedir_crudo(&b, "/api/admin/releases", &serde_json::to_vec(&cuerpo).unwrap()).await;
    assert_eq!(respuesta.estado, StatusCode::BAD_REQUEST);

    // Formato no permitido.
    let cuerpo = serde_json::json!({
        "plugin": "replica", "version": "1.0.0",
        "changelog_en": "x", "changelog_es": "x",
        "format": "tar.gz", "filename": "a.tar.gz",
        "artifact_base64": base64(b"x"),
    });
    let respuesta = pedir_crudo(&b, "/api/admin/releases", &serde_json::to_vec(&cuerpo).unwrap()).await;
    assert_eq!(respuesta.estado, StatusCode::BAD_REQUEST);
}

async fn publicar_con_plugin(b: &Banco, plugin: &str, version: &str) -> comun::Respuesta {
    let cuerpo = serde_json::json!({
        "plugin": plugin, "version": version,
        "changelog_en": "x", "changelog_es": "x",
        "format": "installer_exe", "filename": "a.exe",
        "artifact_base64": base64(b"x"),
    });
    pedir_crudo(b, "/api/admin/releases", &serde_json::to_vec(&cuerpo).unwrap()).await
}

async fn pedir_crudo(b: &Banco, ruta: &str, cuerpo: &[u8]) -> comun::Respuesta {
    let cabeceras = [
        (header::CONTENT_TYPE.as_str(), "application/json".to_string()),
        ("x-admin-token", TOKEN.to_string()),
    ];
    b.crudo(Method::POST, ruta, &cabeceras, cuerpo).await
}

/// Con `STORAGE_MODE=s3` la descarga no lee el archivo en el servidor: responde
/// 303 a una URL prefirmada del bucket. Se inserta el artefacto a mano porque la
/// subida de verdad llamaría a R2, que no está disponible en la prueba.
#[sqlx::test(migrations = "./migrations")]
async fn con_r2_la_descarga_redirige_a_una_url_firmada(bd: sqlx::PgPool) {
    use wandorius::config::{Storage, S3};
    let cfg = comun::config(&wandorius::correo::Buzon::nuevo());
    let r2 = S3 {
        bucket: "wandorius".into(),
        endpoint: "https://abc123.r2.cloudflarestorage.com".into(),
        access_key: "AKIAIOSFODNN7EXAMPLE".into(),
        secret_key: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY".into(),
        region: "auto".into(),
    };
    let b = Banco::con_config(bd, wandorius::Config { storage: Storage::S3(r2), ..cfg });

    let release: Uuid = sqlx::query_scalar(
        "INSERT INTO releases (plugin_slug, version, changelog_en, changelog_es) VALUES ('replica', '1.0.0', 'x', 'x') RETURNING id",
    )
    .fetch_one(&b.estado.bd)
    .await
    .unwrap();
    let artefacto: Uuid = sqlx::query_scalar(
        "INSERT INTO release_artifacts (release_id, format, filename, storage_key, size_bytes, sha256)
         VALUES ($1, 'installer_exe', 'Replica-1.0.0-Setup.exe', 'replica-1.0.0-Setup.exe', 4, 'abc') RETURNING id",
    )
    .bind(release)
    .fetch_one(&b.estado.bd)
    .await
    .unwrap();

    let cookie = cuenta_verificada(&b, "r2@example.com").await;

    // Sin sesión sigue siendo 401: el redirect no abre el catálogo.
    assert_eq!(b.get(&format!("/api/downloads/{artefacto}"), None).await.estado, StatusCode::UNAUTHORIZED);

    let r = b.get(&format!("/api/downloads/{artefacto}"), Some(&cookie)).await;
    assert_eq!(r.estado, StatusCode::SEE_OTHER);
    let destino = r.cabeceras.get(header::LOCATION).and_then(|v| v.to_str().ok()).unwrap();
    assert!(destino.starts_with("https://abc123.r2.cloudflarestorage.com/wandorius/replica-1.0.0-Setup.exe?X-Amz-Algorithm=AWS4-HMAC-SHA256"));
    assert!(destino.contains("X-Amz-Signature="));
    // La URL es de vida corta: cinco minutos, no un enlace permanente.
    assert!(destino.contains("X-Amz-Expires=300"));
}
