-- ============================================================================
-- SCRIPT: 06_pagos_tupa.sql
-- MÓDULO: FORMALIZACIÓN Y VALIDACIÓN DE TASAS TUPA
-- HISTORIA: HU-06 / FSAH-9 (Responsable: Edson Nain Huaman Huacre)
-- CURSO: Construcción y Evaluación de Software (2026-II)
-- ENTIDAD: Municipalidad Provincial de Huamanga
-- ALINEADO CON DICCIONARIO DE DATOS OFICIAL (Tabla 5.1, Normalización 3FN)
-- ============================================================================

-- 1. Tabla de comprobantes de pago de tasa TUPA por derecho de uso de vía pública
CREATE TABLE IF NOT EXISTS pagos_tupa (
    id_pago SERIAL PRIMARY KEY,
    id_reserva INT NOT NULL UNIQUE REFERENCES reservas(id_reserva) ON DELETE CASCADE,
    numero_recibo VARCHAR(30) NOT NULL UNIQUE,
    monto DECIMAL(6,2) NOT NULL CHECK (monto > 0),
    voucher_foto_url TEXT,
    estado_pago VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE' 
        CHECK (estado_pago IN ('PENDIENTE', 'CONCILIADO', 'OBSERVADO')),
    validado_por INT REFERENCES usuarios(id_usuario),
    fecha_registro TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_validacion TIMESTAMP,
    motivo_observacion TEXT
);

-- 2. Índices de optimización para conciliación y trazabilidad
CREATE INDEX IF NOT EXISTS idx_pagos_tupa_reserva ON pagos_tupa(id_reserva);
CREATE INDEX IF NOT EXISTS idx_pagos_tupa_recibo ON pagos_tupa(numero_recibo);
CREATE INDEX IF NOT EXISTS idx_pagos_tupa_estado ON pagos_tupa(estado_pago);
