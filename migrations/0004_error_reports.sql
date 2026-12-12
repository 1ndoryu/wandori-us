-- Reportes de error que mandan los VST (12CA-10). Sin relación con ningún usuario: llegan antes del login,
-- y un plugin sin licencia también los manda. `mensaje` ya viene saneado del cliente y se acota otra vez aquí.

CREATE TABLE error_reports (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tipo        TEXT NOT NULL CHECK (tipo IN ('js', 'promesa', 'render', 'panico', 'error', 'aviso')),
    mensaje     TEXT NOT NULL CHECK (char_length(mensaje) BETWEEN 1 AND 2000),
    producto    TEXT,
    slug        TEXT,
    version     TEXT,
    so          TEXT,
    recibido_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_error_reports_recibido ON error_reports (recibido_at DESC);
