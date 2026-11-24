-- ============================================================================
-- SCRIPT: 06_actas_infraccion.sql
-- MÓDULO: FISCALIZACIÓN EN CAMPO Y ACTAS DE INFRACCIÓN MÓVILES
-- HISTORIA: HU-09 / FSAH-12 (Responsable: Erik Hernando Ayala Cisneros)
-- CURSO: Construcción y Evaluación de Software (2026-II)
-- ENTIDAD: Municipalidad Provincial de Huamanga
-- ALINEADO CON DICCIONARIO DE DATOS OFICIAL (Tabla 5.3 y Normalización 3FN)
-- ============================================================================

-- 1. Catálogo municipal de infracciones tipificadas según Ordenanza MPH y CENEPRED
CREATE TABLE IF NOT EXISTS infracciones_catalogo (
    id_infraccion SERIAL PRIMARY KEY,
    codigo_infraccion VARCHAR(50) NOT NULL UNIQUE,
    tipo_infraccion VARCHAR(80) NOT NULL,
    gravedad VARCHAR(20) NOT NULL CHECK (gravedad IN ('LEVE', 'GRAVE', 'MUY_GRAVE')),
    descripcion TEXT NOT NULL,
    base_legal VARCHAR(120) NOT NULL
);

-- 2. Registro oficial de actas de infracción en vía pública con evidencia fotográfica
CREATE TABLE IF NOT EXISTS actas_infraccion (
    id_acta SERIAL PRIMARY KEY,
    numero_acta VARCHAR(30) NOT NULL UNIQUE,
    id_puesto INT NOT NULL REFERENCES puestos(id_puesto) ON DELETE CASCADE,
    id_fiscalizador INT NOT NULL REFERENCES usuarios(id_usuario),
    tipo_infraccion VARCHAR(80) NOT NULL,
    observacion TEXT NOT NULL,
    foto_evidencia_url VARCHAR(255),
    fecha_hora TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. Inserción de catálogo oficial tipificado según Criterios de Aceptación HU-09
INSERT INTO infracciones_catalogo (id_infraccion, codigo_infraccion, tipo_infraccion, gravedad, descripcion, base_legal) VALUES
    (1, 'INF-ELEC-01', 'SOBRECARGA_ELECTRICA', 'MUY_GRAVE', 'Conexión de artefactos eléctricos no declarados o sobrecarga superior al tope de 15 kW por sector.', 'Ordenanza Municipal N° 014-2026-MPH / CENEPRED'),
    (2, 'INF-VENTA-02', 'VENTA_NO_AUTORIZADA', 'MUY_GRAVE', 'Comercialización de pirotécnicos prohibidos, productos inflamables o artículos fuera del giro formalizado.', 'Ley N° 30299 / Ordenanza Municipal N° 014-2026-MPH'),
    (3, 'INF-VIAS-03', 'INVASION_CORREDOR_PEATONAL', 'GRAVE', 'Ocupación de vía pública fuera del puesto reglamentario 2.00x2.00m obstruyendo corredor de 3.00m.', 'CENEPRED D.S. N° 002-2018-PCM'),
    (4, 'INF-DOC-04', 'SIN_CREDENCIAL_QR', 'GRAVE', 'No exhibir la Ficha Municipal oficial con QR firmado en lugar visible o presentar código no registrado.', 'TUPA Municipalidad Provincial de Huamanga'),
    (5, 'INF-TIT-05', 'CESION_NO_AUTORIZADA', 'MUY_GRAVE', 'Atención o transferencia no consentida del puesto por personas ajenas al comerciante titular empadronado.', 'Reglamento de Ferias Temporales MPH'),
    (6, 'INF-SEG-06', 'OBSTRUCCION_HIDRANTE_SEGURIDAD', 'MUY_GRAVE', 'Bloqueo u obstaculización de hidrantes contra incendios, botiquines o vías de auxilio rápido.', 'Norma Técnica de Seguridad en Edificaciones A.130')
ON CONFLICT (id_infraccion) DO NOTHING;
