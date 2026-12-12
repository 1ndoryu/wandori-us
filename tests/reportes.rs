// 12CA-10: `POST /api/reports` recibe lo que mandan los VST. Un reporte válido se guarda
// saneado y responde 201; los cuerpos malos dan 4xx y no tocan la tabla.

mod comun;

use axum::http::{header, Method, StatusCode};
use comun::Banco;

#[sqlx::test(migrations = "./migrations")]
async fn un_reporte_valido_se_guarda_saneado(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    let r = b
        .post(
            "/api/reports",
            None,
            serde_json::json!({
                "tipo": "js",
                "mensaje": "fallo en C:\\Users\\Ana\\AppData\\x.js:12",
                "producto": "Replica",
                "slug": "replica",
                "version": "0.1.0",
                "so": "windows",
            }),
        )
        .await;
    assert_eq!(r.estado, StatusCode::CREATED);
    assert!(r.json()["id"].is_string());

    let (tipo, mensaje, slug): (String, String, String) =
        sqlx::query_as("SELECT tipo, mensaje, slug FROM error_reports")
            .fetch_one(&b.estado.bd)
            .await
            .unwrap();
    assert_eq!(tipo, "js");
    assert_eq!(slug, "replica");
    assert!(!mensaje.contains("Ana"), "no debe guardar el nombre de usuario: {mensaje}");
    assert!(mensaje.contains("<usuario>"), "{mensaje}");
}

#[sqlx::test(migrations = "./migrations")]
async fn sin_tipo_tambien_vale(bd: sqlx::PgPool) {
    // El cliente viejo podía no mandar `tipo`: se guarda como `error`, no se rechaza.
    let b = Banco::nuevo(bd);
    let r = b.post("/api/reports", None, serde_json::json!({ "mensaje": "algo" })).await;
    assert_eq!(r.estado, StatusCode::CREATED);
    let tipo: String = sqlx::query_scalar("SELECT tipo FROM error_reports").fetch_one(&b.estado.bd).await.unwrap();
    assert_eq!(tipo, "error");
}

#[sqlx::test(migrations = "./migrations")]
async fn los_cuerpos_invalidos_dan_4xx(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);

    // Sin mensaje (o en blanco).
    assert_eq!(b.post("/api/reports", None, serde_json::json!({ "mensaje": "" })).await.estado, StatusCode::BAD_REQUEST);
    assert_eq!(b.post("/api/reports", None, serde_json::json!({ "mensaje": "   " })).await.estado, StatusCode::BAD_REQUEST);

    // Tipo desconocido.
    let r = b.post("/api/reports", None, serde_json::json!({ "tipo": "otro", "mensaje": "x" })).await;
    assert_eq!(r.estado, StatusCode::BAD_REQUEST);
    assert_eq!(r.codigo(), "BAD_REQUEST");

    // Mensaje por encima del tope del contrato.
    let largo = "x".repeat(2001);
    assert_eq!(
        b.post("/api/reports", None, serde_json::json!({ "mensaje": largo })).await.estado,
        StatusCode::BAD_REQUEST
    );

    // Cuerpo por encima del límite de la ruta (8 KiB): 413 antes de llegar al manejador.
    let enorme = serde_json::to_vec(&serde_json::json!({ "mensaje": "x".repeat(9000) })).unwrap();
    let r = b
        .crudo(Method::POST, "/api/reports", &[(header::CONTENT_TYPE.as_str(), "application/json".into())], &enorme)
        .await;
    assert_eq!(r.estado, StatusCode::PAYLOAD_TOO_LARGE);

    // Nada de eso se guardó.
    let n: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM error_reports").fetch_one(&b.estado.bd).await.unwrap();
    assert_eq!(n, 0);
}

#[sqlx::test(migrations = "./migrations")]
async fn las_rutas_de_siempre_siguen_en_pie(bd: sqlx::PgPool) {
    let b = Banco::nuevo(bd);
    assert_eq!(b.get("/api/plugins", None).await.estado, StatusCode::OK);
    assert_eq!(b.get("/api/health", None).await.estado, StatusCode::OK);
}
