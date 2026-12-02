import { defineConfig } from 'orval';

// El contrato vive fuera de `frontend/` porque también lo consume el backend y
// se versiona como fuente única.
//
// `tags-split` es la convención del área (KAMPLES, WANDORIUS, RESTAURANTE): un
// archivo por tag OpenAPI y los tipos en `model/`. En modo `single`, el cliente
// entero pasa de 500 líneas efectivas y el gate lo rechaza (`limite-lineas`),
// además de obligar a cada página a importar el catálogo completo.
export default defineConfig({
  wandorius: {
    input: '../openapi/openapi.yaml',
    output: {
      target: './src/api/generated/index.ts',
      schemas: './src/api/generated/model',
      client: 'fetch',
      mode: 'tags-split',
      mock: false,
      override: {
        // La sesión viaja en una cookie HttpOnly: el mutador compartido la manda
        // con `credentials: 'include'` y traduce `{error, detalle}` a `ErrorApi`.
        // Con mutador propio Orval sigue declarando `{data, status, headers}` y no
        // aplica `includeHttpResponseReturnType: false`, así que `cliente.ts`
        // devuelve esa forma. Buscarla en la config no la cambia: se comprobó con
        // Orval 7.21 y el tipo seguía siendo `postApiAuthRegisterResponse`.
        mutator: { path: './src/api/cliente.ts', name: 'peticion' },
      },
    },
  },
});
