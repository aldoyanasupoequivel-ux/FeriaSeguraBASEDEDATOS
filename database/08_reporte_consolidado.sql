-- ============================================================================
-- ESQUEMA ANALÍTICO: REPORTE CONSOLIDADO DE OCUPACIÓN, ENERGÍA Y RECAUDACIÓN
-- Historia: FSAH-13 (HU-10) | Responsable: Aldo Marcos Yanasupo Esquivel
-- Entidad: Municipalidad Provincial de Huamanga
-- Cumple Criterio 1 (Consulta consolidada) y Criterio 2 (Cero divisiones por 0)
-- ============================================================================

CREATE OR REPLACE VIEW vw_reporte_consolidado_sectores AS
SELECT
    s.id_sector,
    s.nombre_sector,
    s.giro_comercial,
    s.id_feria,
    f.nombre AS nombre_feria,
    f.ordenanza_municipal,
    s.id_via,
    v.nombre_via,
    v.tipo_via,
    COALESCE(s.limite_potencia_kw, 15.00)::NUMERIC(6,2) AS limite_potencia_kw,

    -- Indicadores de Ocupación de Puestos (2.00 m x 2.00 m)
    COUNT(DISTINCT p.id_puesto)::INTEGER AS total_puestos,
    COUNT(DISTINCT CASE WHEN p.estado = 'DISPONIBLE' THEN p.id_puesto END)::INTEGER AS puestos_disponibles,
    COUNT(DISTINCT CASE WHEN p.estado = 'BLOQUEADO' THEN p.id_puesto END)::INTEGER AS puestos_bloqueados,
    COUNT(DISTINCT CASE
        WHEN p.estado IN ('RESERVADO', 'AUTORIZADO')
          OR r.estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA', 'AUTORIZADO')
        THEN p.id_puesto
    END)::INTEGER AS puestos_ocupados,

    COALESCE(
        ROUND(
            (
                COUNT(DISTINCT CASE
                    WHEN p.estado IN ('RESERVADO', 'AUTORIZADO')
                      OR r.estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA', 'AUTORIZADO')
                    THEN p.id_puesto
                END)::NUMERIC * 100.0
            ) / NULLIF(COUNT(DISTINCT p.id_puesto), 0),
            2
        ),
        0.00
    )::NUMERIC(6,2) AS porcentaje_ocupacion,

    -- Indicadores de Demanda Eléctrica Acumulada vs Límite 15.00 kW (CENEPRED)
    COALESCE(SUM(DISTINCT CASE
        WHEN r.estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA', 'AUTORIZADO')
        THEN COALESCE(r.total_potencia_w, 0)
        ELSE 0
    END), 0)::INTEGER AS potencia_consumida_w,

    ROUND(
        COALESCE(SUM(DISTINCT CASE
            WHEN r.estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA', 'AUTORIZADO')
            THEN COALESCE(r.total_potencia_w, 0)
            ELSE 0
        END), 0)::NUMERIC / 1000.0,
        2
    )::NUMERIC(6,2) AS potencia_consumida_kw,

    -- Recaudación TUPA Acumulada (Pagos Conciliados)
    COALESCE(SUM(CASE
        WHEN pt.estado_pago IN ('CONCILIADO', 'VALIDADO', 'APROBADO') THEN pt.monto
        ELSE 0
    END), 0.00)::NUMERIC(10,2) AS recaudacion_tupa_soles,

    -- Total de Actas de Infracción Emitidas en el Sector
    COUNT(DISTINCT ai.id_acta)::INTEGER AS total_actas_infraccion

FROM sectores s
LEFT JOIN ferias f ON f.id_feria = s.id_feria
LEFT JOIN vias v ON v.id_via = s.id_via
LEFT JOIN puestos p ON p.id_sector = s.id_sector
LEFT JOIN reservas r ON r.id_puesto = p.id_puesto
    AND r.estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA', 'AUTORIZADO')
LEFT JOIN pagos_tupa pt ON pt.id_reserva = r.id_reserva
LEFT JOIN actas_infraccion ai ON ai.id_puesto = p.id_puesto
GROUP BY
    s.id_sector,
    s.nombre_sector,
    s.giro_comercial,
    s.id_feria,
    f.nombre,
    f.ordenanza_municipal,
    s.id_via,
    v.nombre_via,
    v.tipo_via,
    s.limite_potencia_kw;
