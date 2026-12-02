-- Catálogo Fase 1: tres plugins disponibles y Separador anunciado como próximo.
-- Los VST3_CLASS_ID son los definitivos congelados en el plan (§2.1).
INSERT INTO plugins (slug, name, tagline_en, tagline_es, vst3_class_id, status, sort_order) VALUES
    ('replica', 'Replica', 'Faithful tape-style delay for your DAW', 'Retardo fiel estilo cinta para tu DAW', 'SorfeldReplica01', 'available', 1),
    ('gramo', 'Gramo', 'Granular textures, instantly playable', 'Texturas granulares, listas para tocar', 'SorfeldGramo0001', 'available', 2),
    ('pulso', 'Pulso', 'Rhythmic pulse and groove engine', 'Motor de pulso y groove rítmico', 'SorfeldPulso0001', 'available', 3),
    ('separador', 'Separador', 'Stem separation, coming soon', 'Separación de stems, próximamente', 'SorfeldSeparad01', 'coming_soon', 4)
ON CONFLICT (slug) DO NOTHING;
