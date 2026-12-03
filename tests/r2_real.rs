// Recorrido real del cliente S3/R2 (SF-147). Se salta en el gate porque necesita
// un servidor S3 escuchando; en la 89 se corre contra un verificador local que
// revalida la firma con botocore:
//   python3 /var/tmp/s3v.py &   # 127.0.0.1:9100 (verificador con botocore)
//   node scripts/run-cargo.mjs test --test r2_real -- --ignored

use wandorius::almacen::{Destino, Entrega};
use wandorius::config::{Storage, S3};

fn s3_local() -> S3 {
    S3 {
        bucket: "wandorius".into(),
        endpoint: "http://127.0.0.1:9100".into(),
        access_key: "AKIAIOSFODNN7EXAMPLE".into(),
        secret_key: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY".into(),
        region: "auto".into(),
    }
}

#[tokio::test]
#[ignore = "necesita un servidor S3 en 127.0.0.1:9100"]
async fn subir_y_descargar_por_url_prefirmada() {
    let destino = Destino::desde(&Storage::S3(s3_local()));
    // Espacios y acentos en la clave: es el caso que rompe una firma mal codificada.
    let clave = "Replica-1.0.0 Setup é.zip";
    let contenido = b"instalador-de-prueba\x00\x01\x02 con acentos \xc3\xa9";

    let guardado = destino.guardar(clave, contenido).await.unwrap();
    assert_eq!(guardado.tamano as usize, contenido.len());

    let Entrega::Redirigir(url) = destino.entrega(clave).await.unwrap() else {
        panic!("con S3 la entrega debe ser una redirección, no bytes");
    };
    let respuesta = reqwest::get(&url).await.unwrap();
    assert_eq!(respuesta.status(), 200, "la URL prefirmada debe servir el archivo");
    assert_eq!(respuesta.bytes().await.unwrap().as_ref(), contenido);
}
