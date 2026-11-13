-- ============================================================================
-- SCRIPT: 04_reservas_puestos.sql
-- MÓDULO: RESERVAS Y EMPADRONAMIENTO
-- HISTORIA: FSAH-7 (Responsable: Erik Hernando Ayala Cisneros)
-- CURSO: Construcción y Evaluación de Software (2026-II)
-- ENTIDAD: Municipalidad Provincial de Huamanga
-- ALINEADO CON DICCIONARIO DE DATOS OFICIAL (Normalización 3FN)
-- ============================================================================

-- Tabla transaccional de reservas
CREATE TABLE IF NOT EXISTS reservas (
    id_reserva SERIAL PRIMARY KEY,
    id_comerciante INT NOT NULL REFERENCES comerciantes(id_comerciante),
    id_puesto INT NOT NULL REFERENCES puestos(id_puesto),
    fecha_reserva TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    fecha_vencimiento_24h TIMESTAMP NOT NULL,
    estado_reserva VARCHAR(20) DEFAULT 'PENDIENTE_PAGO',
    total_potencia_w INT DEFAULT 0
);

-- Regla Anti-Acaparamiento (Garantiza 1 solo puesto activo por DNI/comerciante)
CREATE UNIQUE INDEX IF NOT EXISTS uq_un_puesto_activo_por_comerciante
ON reservas (id_comerciante)
WHERE estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA');
