-- 04_vistas_y_funciones.sql | 4 vistas y 2 funciones escalares (RC-05)
USE FeriaSeguraDB;
GO

CREATE OR ALTER VIEW catastro.vw_puestos_disponibles AS
SELECT
    p.id_puesto, p.codigo_puesto, p.precio_tupa, p.area_m2, p.estado,
    s.id_sector, s.nombre_sector, s.giro_comercial,
    v.nombre_via, v.tipo_via,
    f.id_feria, f.nombre AS nombre_feria, f.ordenanza_municipal
FROM catastro.puestos p
INNER JOIN catastro.sectores s ON s.id_sector = p.id_sector
INNER JOIN catastro.vias v     ON v.id_via = s.id_via
INNER JOIN catastro.ferias f   ON f.id_feria = s.id_feria
WHERE p.estado = 'DISPONIBLE' AND f.activa = 1;
GO

CREATE OR ALTER VIEW operaciones.vw_reporte_consolidado_sectores AS
SELECT
    s.id_sector, s.nombre_sector, s.giro_comercial,
    s.id_feria, f.nombre AS nombre_feria, f.ordenanza_municipal,
    s.id_via, v.nombre_via, v.tipo_via,
    COUNT(DISTINCT p.id_puesto) AS total_puestos,
    COUNT(DISTINCT CASE WHEN p.estado = 'DISPONIBLE' THEN p.id_puesto END) AS puestos_disponibles,
    COUNT(DISTINCT CASE WHEN p.estado = 'BLOQUEADO'  THEN p.id_puesto END) AS puestos_bloqueados,
    COUNT(DISTINCT CASE WHEN p.estado IN ('RESERVADO','AUTORIZADO') THEN p.id_puesto END) AS puestos_ocupados,
    CAST(ISNULL(ROUND(
        COUNT(DISTINCT CASE WHEN p.estado IN ('RESERVADO','AUTORIZADO') THEN p.id_puesto END) * 100.0
        / NULLIF(COUNT(DISTINCT p.id_puesto), 0), 2
    ), 0.00) AS DECIMAL(6,2)) AS porcentaje_ocupacion,
    CAST(ISNULL(SUM(CASE WHEN pt.estado_pago = 'CONCILIADO' THEN pt.monto ELSE 0 END), 0.00) AS DECIMAL(10,2)) AS recaudacion_tupa_soles,
    COUNT(DISTINCT ai.id_acta) AS total_actas_infraccion
FROM catastro.sectores s
LEFT JOIN catastro.ferias f               ON f.id_feria = s.id_feria
LEFT JOIN catastro.vias v                 ON v.id_via = s.id_via
LEFT JOIN catastro.puestos p              ON p.id_sector = s.id_sector
LEFT JOIN operaciones.reservas r          ON r.id_puesto = p.id_puesto AND r.estado_reserva IN ('PENDIENTE_PAGO','PAGO_EN_REVISION','AUTORIZADA')
LEFT JOIN operaciones.pagos_tupa pt       ON pt.id_reserva = r.id_reserva
LEFT JOIN operaciones.actas_infraccion ai ON ai.id_puesto = p.id_puesto
GROUP BY s.id_sector, s.nombre_sector, s.giro_comercial, s.id_feria, f.nombre, f.ordenanza_municipal, s.id_via, v.nombre_via, v.tipo_via;
GO

CREATE OR ALTER VIEW operaciones.vw_recaudacion_tupa AS
SELECT
    pt.id_pago, pt.numero_recibo, pt.monto, pt.estado_pago, pt.fecha_registro, pt.fecha_validacion,
    r.id_reserva, r.estado_reserva, p.codigo_puesto, c.dni AS dni_comerciante,
    CONCAT(u.nombres, ' ', u.apellidos) AS nombre_comerciante,
    CONCAT(uv.nombres, ' ', uv.apellidos) AS validado_por_nombre
FROM operaciones.pagos_tupa pt
INNER JOIN operaciones.reservas r     ON r.id_reserva = pt.id_reserva
INNER JOIN catastro.puestos p         ON p.id_puesto = r.id_puesto
INNER JOIN operaciones.comerciantes c ON c.id_comerciante = r.id_comerciante
INNER JOIN seguridad.usuarios u       ON u.id_usuario = c.id_usuario
LEFT JOIN seguridad.usuarios uv       ON uv.id_usuario = pt.validado_por;
GO

CREATE OR ALTER VIEW operaciones.vw_infracciones_activas AS
SELECT
    ai.id_acta, ai.numero_acta, ai.tipo_infraccion, ic.gravedad, ic.base_legal,
    ai.observacion, ai.fecha_hora, p.codigo_puesto, s.nombre_sector,
    CONCAT(uf.nombres, ' ', uf.apellidos) AS nombre_fiscalizador
FROM operaciones.actas_infraccion ai
INNER JOIN catastro.puestos p                ON p.id_puesto = ai.id_puesto
INNER JOIN catastro.sectores s               ON s.id_sector = p.id_sector
INNER JOIN seguridad.usuarios uf             ON uf.id_usuario = ai.id_fiscalizador
LEFT JOIN operaciones.infracciones_catalogo ic ON ic.id_infraccion = ai.id_infraccion;
GO

CREATE OR ALTER FUNCTION operaciones.fn_calcular_recaudacion_feria (@id_feria INT)
RETURNS DECIMAL(10,2)
AS
BEGIN
    DECLARE @total DECIMAL(10,2);
    SELECT @total = ISNULL(SUM(pt.monto), 0.00)
    FROM operaciones.pagos_tupa pt
    INNER JOIN operaciones.reservas r ON r.id_reserva = pt.id_reserva
    INNER JOIN catastro.puestos p     ON p.id_puesto = r.id_puesto
    INNER JOIN catastro.sectores s    ON s.id_sector = p.id_sector
    WHERE s.id_feria = @id_feria AND pt.estado_pago = 'CONCILIADO';
    RETURN @total;
END;
GO

CREATE OR ALTER FUNCTION operaciones.fn_monto_pendiente_reserva (@id_reserva INT)
RETURNS DECIMAL(6,2)
AS
BEGIN
    DECLARE @precio DECIMAL(6,2) = 0.00, @pagado DECIMAL(6,2) = 0.00;
    SELECT @precio = p.precio_tupa
    FROM operaciones.reservas r
    INNER JOIN catastro.puestos p ON p.id_puesto = r.id_puesto
    WHERE r.id_reserva = @id_reserva;

    SELECT @pagado = ISNULL(SUM(monto), 0.00)
    FROM operaciones.pagos_tupa
    WHERE id_reserva = @id_reserva AND estado_pago = 'CONCILIADO';

    RETURN CASE WHEN (@precio - @pagado) > 0 THEN (@precio - @pagado) ELSE 0.00 END;
END;
GO
