-- 2026-12-02: Pulso y Separador aún no están listos. No se borran (aparecerán más adelante);
-- se ocultan del catálogo público, que filtra `status <> 'hidden'`.
UPDATE plugins SET status = 'hidden' WHERE slug IN ('pulso', 'separador');
