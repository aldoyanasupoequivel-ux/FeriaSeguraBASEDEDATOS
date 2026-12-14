-- ============================================================================
-- DEMO COMPLETA EN VIVO — BLOQUE 3 (ALDO): LOS 17 OBJETOS PROGRAMABLES
-- Base de datos: FeriaSeguraDB
-- Uso: Selecciona cada bloque (0 al 4) y presiona F5 en SSMS.
-- ============================================================================

USE FeriaSeguraDB;
GO

-- ============================================================================
-- BLOQUE 0: INVENTARIO OFICIAL DE LOS 17 OBJETOS PROGRAMABLES EN SQL SERVER
-- ============================================================================
SELECT
    SCHEMA_NAME(schema_id) AS esquema,
    name                   AS objeto,
    type_desc              AS tipo
FROM sys.objects
WHERE type IN ('V', 'P', 'FN', 'TR')
  AND is_ms_shipped = 0
ORDER BY type_desc, esquema, name;
GO

-- ============================================================================
-- BLOQUE 1: LAS 4 VISTAS (Web: Reporte Consolidado | API: /api/v1/...)
-- ============================================================================
-- Vista 1: Puestos disponibles (API: /api/v1/puestos/disponibles)
SELECT TOP 10 * FROM catastro.vw_puestos_disponibles;

-- Vista 2: Reporte consolidado (Web: Reporte Consolidado | API: /api/v1/reportes/consolidado)
SELECT * FROM operaciones.vw_reporte_consolidado_sectores;

-- Vista 3: Recaudación TUPA (API: /api/v1/pagos-tupa)
SELECT * FROM operaciones.vw_recaudacion_tupa;

-- Vista 4: Infracciones activas (API: /api/v1/actas)
SELECT * FROM operaciones.vw_infracciones_activas;
GO

-- ============================================================================
-- BLOQUE 2: LAS 2 FUNCIONES ESCALARES
-- ============================================================================
SELECT
    operaciones.fn_calcular_recaudacion_feria(1) AS recaudacion_feria_1_soles,
    operaciones.fn_monto_pendiente_reserva(1)    AS saldo_pendiente_reserva_1;
GO

-- ============================================================================
-- BLOQUE 3A: LOS 4 PROCEDIMIENTOS ALMACENADOS TRANSACCIONALES (ACID)
-- (Se usa código único basado en hora para poder ensayar cuantas veces quieras)
-- ============================================================================
DECLARE @sufijo VARCHAR(10) = RIGHT(REPLACE(CONVERT(VARCHAR(12), GETDATE(), 114), ':', ''), 6);
DECLARE @recibo VARCHAR(30) = 'REC-DEMO-' + @sufijo;
DECLARE @acta   VARCHAR(30) = 'ACTA-DEMO-' + @sufijo;
DECLARE @id_reserva INT, @id_pago INT, @id_acta INT;

-- Asegurar puesto 2 libre y comerciante 2 sin reserva activa para la demo
UPDATE operaciones.reservas SET estado_reserva = 'CANCELADA'
WHERE (id_puesto = 2 OR id_comerciante = 2) AND estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA');
UPDATE catastro.puestos SET estado = 'DISPONIBLE' WHERE id_puesto = 2;

-- SP 1: Registrar reserva de puesto (cambia puesto 2 a RESERVADO)
EXEC operaciones.sp_registrar_reserva_puesto
    @id_comerciante = 2,
    @id_puesto      = 2,
    @id_reserva_out = @id_reserva OUTPUT;

-- SP 2: Registrar pago TUPA (dispara Trigger de auditoría en pagos_tupa)
EXEC operaciones.sp_registrar_pago_tupa
    @id_reserva     = @id_reserva,
    @numero_recibo  = @recibo,
    @monto          = 45.00,
    @voucher_foto_url = N'/uploads/demo_voucher.jpg',
    @id_pago_out    = @id_pago OUTPUT;

-- SP 3: Conciliar pago TUPA como ADMIN_MUNICIPAL (id_usuario = 2 -> autoriza reserva y puesto)
EXEC operaciones.sp_conciliar_pago_tupa
    @id_pago            = @id_pago,
    @id_validador       = 2,
    @nuevo_estado       = 'CONCILIADO',
    @motivo_observacion = N'Validado en demostración en vivo';

-- SP 4: Emitir acta de infracción como FISCALIZADOR (id_usuario = 3 -> dispara Trigger de auditoría en actas)
EXEC operaciones.sp_emitir_acta_infraccion
    @numero_acta      = @acta,
    @id_puesto        = 2,
    @id_fiscalizador  = 3,
    @id_infraccion    = 3,
    @observacion      = N'Demostración en vivo de emisión de acta',
    @foto_evidencia_url = N'/uploads/demo_acta.jpg',
    @id_acta_out      = @id_acta OUTPUT;

-- Mostrar resultados de los 4 SPs + nueva recaudación con la función escalar
SELECT @id_reserva AS id_reserva, @id_pago AS id_pago, @id_acta AS id_acta,
       operaciones.fn_calcular_recaudacion_feria(1) AS nueva_recaudacion_feria_1;
SELECT id_puesto, codigo_puesto, estado FROM catastro.puestos WHERE id_puesto = 2;
GO

-- ============================================================================
-- BLOQUE 3B: LOS 4 PROCEDIMIENTOS DE INTEGRACIÓN NATIVA JSON / XML (GRUPO 10)
-- ============================================================================
-- SP 5: Exportar padrón en JSON nativo (FOR JSON PATH)
EXEC operaciones.sp_exportar_padron_json;

-- SP 6: Exportar padrón en XML nativo (FOR XML PATH)
EXEC operaciones.sp_exportar_padron_xml;

-- SP 7: Importar comerciantes desde JSON (OPENJSON)
DECLARE @ins_json INT;
EXEC operaciones.sp_importar_comerciantes_json
    @json_payload = N'[{"dni":"70998877","nombres":"Elena","apellidos":"Rojas Quispe","email":"erojas@gmail.com","telefono":"966445566","direccion":"Jr. Asamblea 150","giro_comercial":"ARTESANIAS","condicion_sisfoh":"POBRE"}]',
    @insertados_out = @ins_json OUTPUT;
SELECT @ins_json AS comerciantes_importados_json;

-- SP 8: Importar actas desde XML (.nodes() / .value())
DECLARE @ins_xml INT;
DECLARE @xml_doc XML = N'<actas><acta><numero_acta>ACTA-XML-DEMO-01</numero_acta><codigo_puesto>MC-ART-03</codigo_puesto><id_fiscalizador>3</id_fiscalizador><codigo_infraccion>INF-DOC-03</codigo_infraccion><observacion>Acta importada vía XML en demo</observacion></acta></actas>';
EXEC operaciones.sp_importar_actas_xml
    @xml_payload = @xml_doc,
    @insertadas_out = @ins_xml OUTPUT;
SELECT @ins_xml AS actas_importadas_xml;
GO

-- ============================================================================
-- BLOQUE 4: LOS 3 TRIGGERS EN ACCIÓN
-- ============================================================================
-- Trigger 1 (trg_liberar_puesto_reserva_cancelada):
-- El puesto 2 está AUTORIZADO. Al cancelar su reserva, el trigger lo devuelve solo a DISPONIBLE:
UPDATE operaciones.reservas
SET estado_reserva = 'CANCELADA'
WHERE id_puesto = 2 AND estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA');

SELECT id_puesto, codigo_puesto, estado AS estado_tras_trigger
FROM catastro.puestos
WHERE id_puesto = 2;

-- Triggers 2 y 3 (trg_auditoria_pagos_tupa y trg_auditoria_actas_infraccion):
-- Ver los registros automáticos con datos antes/después en JSON guardados por ambos triggers:
SELECT TOP 6
    id_evento, tabla_afectada, operacion, clave_registro,
    usuario_sql, datos_anteriores_json, datos_nuevos_json, fecha_evento
FROM auditoria.auditoria_operaciones
ORDER BY id_evento DESC;
GO
