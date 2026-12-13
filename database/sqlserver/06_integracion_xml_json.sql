-- 06_integracion_xml_json.sql | Especialización Grupo 10: FOR JSON, FOR XML, OPENJSON y XML.nodes()
USE FeriaSeguraDB;
GO

-- 1. Exportar padrón en JSON nativo
CREATE OR ALTER PROCEDURE operaciones.sp_exportar_padron_json
    @giro_comercial VARCHAR(60) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT
        c.id_comerciante, c.dni, CONCAT(u.nombres, ' ', u.apellidos) AS nombre_completo,
        u.email, c.telefono, c.direccion, c.giro_comercial, c.condicion_sisfoh,
        (
            SELECT r.id_reserva, p.codigo_puesto, s.nombre_sector, r.estado_reserva,
                   pt.numero_recibo, pt.monto AS monto_tupa, pt.estado_pago
            FROM operaciones.reservas r
            INNER JOIN catastro.puestos p      ON p.id_puesto = r.id_puesto
            INNER JOIN catastro.sectores s     ON s.id_sector = p.id_sector
            LEFT JOIN operaciones.pagos_tupa pt ON pt.id_reserva = r.id_reserva
            WHERE r.id_comerciante = c.id_comerciante
            FOR JSON PATH
        ) AS reservas
    FROM operaciones.comerciantes c
    INNER JOIN seguridad.usuarios u ON u.id_usuario = c.id_usuario
    WHERE (@giro_comercial IS NULL OR c.giro_comercial = @giro_comercial)
    ORDER BY c.id_comerciante
    FOR JSON PATH, ROOT('padron_comerciantes'), INCLUDE_NULL_VALUES;
END;
GO

-- 2. Exportar padrón en XML nativo
CREATE OR ALTER PROCEDURE operaciones.sp_exportar_padron_xml
    @giro_comercial VARCHAR(60) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT
        c.id_comerciante AS '@id', c.dni, u.nombres, u.apellidos,
        c.telefono, c.direccion, c.giro_comercial, c.condicion_sisfoh,
        (
            SELECT r.id_reserva AS '@id', p.codigo_puesto, r.estado_reserva,
                   pt.numero_recibo, pt.monto AS monto_tupa, pt.estado_pago
            FROM operaciones.reservas r
            INNER JOIN catastro.puestos p      ON p.id_puesto = r.id_puesto
            LEFT JOIN operaciones.pagos_tupa pt ON pt.id_reserva = r.id_reserva
            WHERE r.id_comerciante = c.id_comerciante
            FOR XML PATH('reserva'), TYPE
        ) AS 'reservas'
    FROM operaciones.comerciantes c
    INNER JOIN seguridad.usuarios u ON u.id_usuario = c.id_usuario
    WHERE (@giro_comercial IS NULL OR c.giro_comercial = @giro_comercial)
    ORDER BY c.id_comerciante
    FOR XML PATH('comerciante'), ROOT('padron_feria_huamanga'), ELEMENTS XSINIL;
END;
GO

-- 3. Importar comerciantes desde JSON (OPENJSON)
CREATE OR ALTER PROCEDURE operaciones.sp_importar_comerciantes_json
    @json_payload NVARCHAR(MAX),
    @insertados_out INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF ISJSON(@json_payload) <> 1 THROW 50100, 'JSON inválido.', 1;

    BEGIN TRY
        BEGIN TRAN;

        DECLARE @staging TABLE (
            dni CHAR(8), nombres VARCHAR(80), apellidos VARCHAR(80), email VARCHAR(120),
            telefono VARCHAR(15), direccion VARCHAR(150), giro_comercial VARCHAR(60), condicion_sisfoh VARCHAR(30)
        );

        INSERT INTO @staging
        SELECT dni, nombres, apellidos, email, telefono, direccion, giro_comercial, ISNULL(condicion_sisfoh, 'NO_EVALUADO')
        FROM OPENJSON(@json_payload) WITH (
            dni CHAR(8) '$.dni', nombres VARCHAR(80) '$.nombres', apellidos VARCHAR(80) '$.apellidos',
            email VARCHAR(120) '$.email', telefono VARCHAR(15) '$.telefono', direccion VARCHAR(150) '$.direccion',
            giro_comercial VARCHAR(60) '$.giro_comercial', condicion_sisfoh VARCHAR(30) '$.condicion_sisfoh'
        );

        INSERT INTO seguridad.usuarios (identificador, tipo_identificador, password_hash, nombres, apellidos, email, id_rol, activo)
        SELECT s.dni, 'DNI_CIUDADANO', 'Muni2026#', s.nombres, s.apellidos, s.email, 4, 1
        FROM @staging s WHERE NOT EXISTS (SELECT 1 FROM seguridad.usuarios u WHERE u.identificador = s.dni);

        INSERT INTO operaciones.comerciantes (id_usuario, dni, telefono, direccion, giro_comercial, condicion_sisfoh)
        SELECT u.id_usuario, s.dni, s.telefono, s.direccion, s.giro_comercial, s.condicion_sisfoh
        FROM @staging s INNER JOIN seguridad.usuarios u ON u.identificador = s.dni
        WHERE NOT EXISTS (SELECT 1 FROM operaciones.comerciantes c WHERE c.dni = s.dni);

        SET @insertados_out = @@ROWCOUNT;
        COMMIT TRAN;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRAN;
        THROW;
    END CATCH
END;
GO

-- 4. Importar actas desde XML (.nodes / .value)
CREATE OR ALTER PROCEDURE operaciones.sp_importar_actas_xml
    @xml_payload XML,
    @insertadas_out INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF @xml_payload IS NULL THROW 50110, 'XML nulo.', 1;

    BEGIN TRY
        BEGIN TRAN;

        INSERT INTO operaciones.actas_infraccion (numero_acta, id_puesto, id_fiscalizador, id_infraccion, tipo_infraccion, observacion, foto_evidencia_url)
        SELECT
            x.nodo.value('(numero_acta/text())[1]', 'VARCHAR(30)'),
            p.id_puesto,
            x.nodo.value('(id_fiscalizador/text())[1]', 'INT'),
            ic.id_infraccion, ic.tipo_infraccion,
            x.nodo.value('(observacion/text())[1]', 'NVARCHAR(500)'),
            x.nodo.value('(foto_evidencia_url/text())[1]', 'NVARCHAR(500)')
        FROM @xml_payload.nodes('/actas/acta') AS x(nodo)
        INNER JOIN catastro.puestos p               ON p.codigo_puesto = x.nodo.value('(codigo_puesto/text())[1]', 'VARCHAR(20)')
        INNER JOIN operaciones.infracciones_catalogo ic ON ic.codigo_infraccion = x.nodo.value('(codigo_infraccion/text())[1]', 'VARCHAR(50)')
        WHERE NOT EXISTS (SELECT 1 FROM operaciones.actas_infraccion ai WHERE ai.numero_acta = x.nodo.value('(numero_acta/text())[1]', 'VARCHAR(30)'));

        SET @insertadas_out = @@ROWCOUNT;
        COMMIT TRAN;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRAN;
        THROW;
    END CATCH
END;
GO
