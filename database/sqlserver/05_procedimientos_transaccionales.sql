-- 05_procedimientos_transaccionales.sql | 4 SPs ACID con COMMIT/ROLLBACK (RC-05, RC-06)
USE FeriaSeguraDB;
GO

-- 1. Reserva de puesto con control de concurrencia (SERIALIZABLE + UPDLOCK/HOLDLOCK)
CREATE OR ALTER PROCEDURE operaciones.sp_registrar_reserva_puesto
    @id_comerciante INT,
    @id_puesto INT,
    @id_reserva_out INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @estado_puesto VARCHAR(20);

    BEGIN TRY
        SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
        BEGIN TRAN;

        SELECT @estado_puesto = estado
        FROM catastro.puestos WITH (UPDLOCK, HOLDLOCK)
        WHERE id_puesto = @id_puesto;

        IF @estado_puesto IS NULL       THROW 50001, 'El puesto no existe.', 1;
        IF @estado_puesto <> 'DISPONIBLE' THROW 50002, 'El puesto no está DISPONIBLE.', 1;

        IF EXISTS (
            SELECT 1 FROM operaciones.reservas WITH (UPDLOCK, HOLDLOCK)
            WHERE id_comerciante = @id_comerciante
              AND estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA')
        )
            THROW 50003, 'El comerciante ya tiene una reserva activa.', 1;

        INSERT INTO operaciones.reservas (id_comerciante, id_puesto, fecha_reserva, fecha_vencimiento_24h, estado_reserva)
        VALUES (@id_comerciante, @id_puesto, SYSUTCDATETIME(), DATEADD(HOUR, 24, SYSUTCDATETIME()), 'PENDIENTE_PAGO');

        SET @id_reserva_out = SCOPE_IDENTITY();
        UPDATE catastro.puestos SET estado = 'RESERVADO' WHERE id_puesto = @id_puesto;

        COMMIT TRAN;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRAN;
        THROW;
    END CATCH
END;
GO

-- 2. Registro de comprobante TUPA
CREATE OR ALTER PROCEDURE operaciones.sp_registrar_pago_tupa
    @id_reserva INT,
    @numero_recibo VARCHAR(30),
    @monto DECIMAL(6,2),
    @voucher_foto_url NVARCHAR(500) = NULL,
    @id_pago_out INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRAN;

        IF NOT EXISTS (SELECT 1 FROM operaciones.reservas WHERE id_reserva = @id_reserva AND estado_reserva = 'PENDIENTE_PAGO')
            THROW 50010, 'La reserva no está en estado PENDIENTE_PAGO.', 1;

        INSERT INTO operaciones.pagos_tupa (id_reserva, numero_recibo, monto, voucher_foto_url, estado_pago)
        VALUES (@id_reserva, @numero_recibo, @monto, @voucher_foto_url, 'PENDIENTE');

        SET @id_pago_out = SCOPE_IDENTITY();
        UPDATE operaciones.reservas SET estado_reserva = 'PAGO_EN_REVISION' WHERE id_reserva = @id_reserva;

        COMMIT TRAN;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRAN;
        THROW;
    END CATCH
END;
GO

-- 3. Conciliación de pago TUPA por ADMIN_MUNICIPAL
CREATE OR ALTER PROCEDURE operaciones.sp_conciliar_pago_tupa
    @id_pago INT,
    @id_validador INT,
    @nuevo_estado VARCHAR(20),
    @motivo_observacion NVARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @id_reserva INT, @id_puesto INT;

    BEGIN TRY
        IF @nuevo_estado NOT IN ('CONCILIADO', 'OBSERVADO')
            THROW 50020, 'Estado inválido (use CONCILIADO u OBSERVADO).', 1;

        BEGIN TRAN;

        SELECT @id_reserva = pt.id_reserva, @id_puesto = r.id_puesto
        FROM operaciones.pagos_tupa pt
        INNER JOIN operaciones.reservas r ON r.id_reserva = pt.id_reserva
        WHERE pt.id_pago = @id_pago;

        IF @id_reserva IS NULL THROW 50021, 'El pago TUPA no existe.', 1;

        UPDATE operaciones.pagos_tupa
        SET estado_pago = @nuevo_estado, validado_por = @id_validador,
            fecha_validacion = SYSUTCDATETIME(), motivo_observacion = @motivo_observacion
        WHERE id_pago = @id_pago;

        IF @nuevo_estado = 'CONCILIADO'
        BEGIN
            UPDATE operaciones.reservas SET estado_reserva = 'AUTORIZADA' WHERE id_reserva = @id_reserva;
            UPDATE catastro.puestos     SET estado = 'AUTORIZADO'         WHERE id_puesto = @id_puesto;
        END
        ELSE
            UPDATE operaciones.reservas SET estado_reserva = 'PENDIENTE_PAGO' WHERE id_reserva = @id_reserva;

        COMMIT TRAN;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRAN;
        THROW;
    END CATCH
END;
GO

-- 4. Emisión de acta de infracción por FISCALIZADOR
CREATE OR ALTER PROCEDURE operaciones.sp_emitir_acta_infraccion
    @numero_acta VARCHAR(30),
    @id_puesto INT,
    @id_fiscalizador INT,
    @id_infraccion INT,
    @observacion NVARCHAR(500),
    @foto_evidencia_url NVARCHAR(500) = NULL,
    @id_acta_out INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @tipo_infraccion VARCHAR(80);

    BEGIN TRY
        SELECT @tipo_infraccion = tipo_infraccion
        FROM operaciones.infracciones_catalogo WHERE id_infraccion = @id_infraccion;

        IF @tipo_infraccion IS NULL THROW 50030, 'Código de infracción inexistente.', 1;

        BEGIN TRAN;

        INSERT INTO operaciones.actas_infraccion (numero_acta, id_puesto, id_fiscalizador, id_infraccion, tipo_infraccion, observacion, foto_evidencia_url)
        VALUES (@numero_acta, @id_puesto, @id_fiscalizador, @id_infraccion, @tipo_infraccion, @observacion, @foto_evidencia_url);

        SET @id_acta_out = SCOPE_IDENTITY();
        COMMIT TRAN;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRAN;
        THROW;
    END CATCH
END;
GO
