-- ============================================================================
-- SCRIPT: 03_empadronamiento.sql
-- MÓDULO: EMPADRONAMIENTO DIGITAL CIUDADANO
-- HISTORIA: FSAH-6 (HU-03) | SUBTAREA: FSAH-15
-- RESPONSABLE: Jhover Erickson Vasquez Quispe (Dev 2 / Scrum Master)
-- CURSO: Construcción y Evaluación de Software (2026-II)
-- ENTIDAD: Municipalidad Provincial de Huamanga
-- DEPENDENCIAS: database/01_seguridad_acl.sql (Tabla: usuarios)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- TABLA: comerciantes
-- Almacena las fichas oficiales de empadronamiento de comerciantes ambulantes.
-- Cumple estrictamente la 3ra Forma Normal (3FN): los nombres y apellidos
-- residen exclusivamente en la tabla 'usuarios' para evitar redundancia.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS comerciantes (
    id_comerciante SERIAL PRIMARY KEY,
    id_usuario INT UNIQUE NOT NULL,
    dni VARCHAR(8) UNIQUE NOT NULL,
    telefono VARCHAR(15) NOT NULL,
    direccion VARCHAR(150) NOT NULL,
    giro_comercial VARCHAR(60) NOT NULL,
    condicion_sisfoh VARCHAR(30) DEFAULT 'NO_EVALUADO',
    fecha_empadronamiento TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,

    -- Clave foránea: Relación 1 a 1 con la cuenta de acceso de la tabla usuarios.
    -- Decisión explícita de diseño: ON DELETE RESTRICT para proteger la ficha del
    -- comerciante e impedir borrados accidentales de expedientes auditables.
    CONSTRAINT fk_comerciantes_usuario
        FOREIGN KEY (id_usuario)
        REFERENCES usuarios(id_usuario)
        ON DELETE RESTRICT,

    -- Restricción CHECK: Validación estricta de 8 dígitos numéricos ASCII (0-9)
    CONSTRAINT chk_comerciantes_dni_formato
        CHECK (dni ~ '^[0-9]{8}$'),

    -- Restricción CHECK: Giros comerciales documentados oficialmente en el catastro
    CONSTRAINT chk_comerciantes_giro
        CHECK (giro_comercial IN ('ARTESANIAS', 'TEXTILES', 'GASTRONOMIA', 'BAZAR', 'OTROS'))
);

-- NOTA ARQUITECTÓNICA SOBRE ÍNDICES:
-- No se definen índices manuales adicionales sobre las columnas 'dni' ni 'id_usuario'
-- debido a que PostgreSQL crea automáticamente índices B-Tree únicos subyacentes
-- al declarar las restricciones UNIQUE ('comerciantes_dni_key' y 'comerciantes_id_usuario_key').
-- La creación de índices explícitos adicionales resultaría redundante y degradaría
-- el desempeño de las inserciones.
