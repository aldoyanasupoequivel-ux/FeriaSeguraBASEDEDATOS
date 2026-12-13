-- 07_auditoria_y_triggers.sql | Triggers de auditoría e integridad (RC-05, RC-09)
USE FeriaSeguraDB;
GO

-- 1. Auditoría automática de pagos TUPA (guarda antes/después en JSON)
CREATE OR ALTER TRIGGER operaciones.trg_auditoria_pagos_tupa
ON operaciones.pagos_tupa
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @op VARCHAR(15) = CASE
        WHEN EXISTS (SELECT 1 FROM inserted) AND EXISTS (SELECT 1 FROM deleted) THEN 'UPDATE'
        WHEN EXISTS (SELECT 1 FROM inserted) THEN 'INSERT'
        ELSE 'DELETE'
    END;

    INSERT INTO auditoria.auditoria_operaciones (tabla_afectada, operacion, clave_registro, datos_anteriores_json, datos_nuevos_json)
    SELECT
        'operaciones.pagos_tupa', @op, CAST(COALESCE(i.id_pago, d.id_pago) AS VARCHAR(50)),
        (SELECT d.* FOR JSON PATH, WITHOUT_ARRAY_WRAPPER),
        (SELECT i.* FOR JSON PATH, WITHOUT_ARRAY_WRAPPER)
    FROM inserted i FULL OUTER JOIN deleted d ON d.id_pago = i.id_pago;
END;
GO

-- 2. Auditoría automática de actas de infracción
CREATE OR ALTER TRIGGER operaciones.trg_auditoria_actas_infraccion
ON operaciones.actas_infraccion
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @op VARCHAR(15) = CASE
        WHEN EXISTS (SELECT 1 FROM inserted) AND EXISTS (SELECT 1 FROM deleted) THEN 'UPDATE'
        WHEN EXISTS (SELECT 1 FROM inserted) THEN 'INSERT'
        ELSE 'DELETE'
    END;

    INSERT INTO auditoria.auditoria_operaciones (tabla_afectada, operacion, clave_registro, datos_anteriores_json, datos_nuevos_json)
    SELECT
        'operaciones.actas_infraccion', @op, CAST(COALESCE(i.id_acta, d.id_acta) AS VARCHAR(50)),
        (SELECT d.* FOR JSON PATH, WITHOUT_ARRAY_WRAPPER),
        (SELECT i.* FOR JSON PATH, WITHOUT_ARRAY_WRAPPER)
    FROM inserted i FULL OUTER JOIN deleted d ON d.id_acta = i.id_acta;
END;
GO

-- 3. Liberar puesto automáticamente si la reserva vence o se cancela
CREATE OR ALTER TRIGGER operaciones.trg_liberar_puesto_reserva_cancelada
ON operaciones.reservas
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF UPDATE(estado_reserva)
    BEGIN
        UPDATE p SET p.estado = 'DISPONIBLE'
        FROM catastro.puestos p
        INNER JOIN inserted i ON i.id_puesto = p.id_puesto
        INNER JOIN deleted d  ON d.id_reserva = i.id_reserva
        WHERE i.estado_reserva IN ('VENCIDA', 'CANCELADA')
          AND d.estado_reserva NOT IN ('VENCIDA', 'CANCELADA')
          AND p.estado <> 'BLOQUEADO';
    END
END;
GO
