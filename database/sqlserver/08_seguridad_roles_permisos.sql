-- 08_seguridad_roles_permisos.sql | 4 logins, 4 roles y mínimo privilegio (RC-07)
USE master;
GO

IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'superadmin_login')
    CREATE LOGIN superadmin_login      WITH PASSWORD = N'Super#2026!',  CHECK_POLICY = OFF;
IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'admin_municipal_login')
    CREATE LOGIN admin_municipal_login WITH PASSWORD = N'Admin#2026!',  CHECK_POLICY = OFF;
IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'fiscalizador_login')
    CREATE LOGIN fiscalizador_login    WITH PASSWORD = N'Fiscal#2026!', CHECK_POLICY = OFF;
IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'comerciante_login')
    CREATE LOGIN comerciante_login     WITH PASSWORD = N'Comerc#2026!', CHECK_POLICY = OFF;
GO

USE FeriaSeguraDB;
GO

CREATE ROLE rl_superadmin;
CREATE ROLE rl_admin_municipal;
CREATE ROLE rl_fiscalizador;
CREATE ROLE rl_comerciante;
GO

CREATE USER usr_superadmin      FOR LOGIN superadmin_login;
CREATE USER usr_admin_municipal FOR LOGIN admin_municipal_login;
CREATE USER usr_fiscalizador    FOR LOGIN fiscalizador_login;
CREATE USER usr_comerciante     FOR LOGIN comerciante_login;
GO

ALTER ROLE rl_superadmin      ADD MEMBER usr_superadmin;
ALTER ROLE rl_admin_municipal ADD MEMBER usr_admin_municipal;
ALTER ROLE rl_fiscalizador    ADD MEMBER usr_fiscalizador;
ALTER ROLE rl_comerciante     ADD MEMBER usr_comerciante;
GO

-- SUPERADMIN
GRANT SELECT, INSERT, UPDATE, DELETE, EXECUTE ON SCHEMA::seguridad   TO rl_superadmin;
GRANT SELECT, INSERT, UPDATE, DELETE, EXECUTE ON SCHEMA::catastro    TO rl_superadmin;
GRANT SELECT, INSERT, UPDATE, DELETE, EXECUTE ON SCHEMA::operaciones TO rl_superadmin;
GRANT SELECT, INSERT ON SCHEMA::auditoria TO rl_superadmin;
DENY  UPDATE, DELETE ON SCHEMA::auditoria TO rl_superadmin;

-- ADMIN_MUNICIPAL
GRANT SELECT, INSERT, UPDATE ON SCHEMA::catastro TO rl_admin_municipal;
GRANT SELECT  ON operaciones.vw_reporte_consolidado_sectores TO rl_admin_municipal;
GRANT SELECT  ON operaciones.vw_recaudacion_tupa             TO rl_admin_municipal;
GRANT EXECUTE ON operaciones.sp_conciliar_pago_tupa          TO rl_admin_municipal;
GRANT EXECUTE ON operaciones.sp_exportar_padron_json         TO rl_admin_municipal;
GRANT EXECUTE ON operaciones.sp_exportar_padron_xml          TO rl_admin_municipal;
GRANT EXECUTE ON operaciones.sp_importar_comerciantes_json   TO rl_admin_municipal;
DENY  SELECT, INSERT, UPDATE, DELETE ON seguridad.matriz_acl_rol TO rl_admin_municipal;
DENY  INSERT, UPDATE, DELETE ON operaciones.actas_infraccion     TO rl_admin_municipal;

-- FISCALIZADOR
GRANT SELECT  ON catastro.vw_puestos_disponibles       TO rl_fiscalizador;
GRANT SELECT  ON operaciones.vw_infracciones_activas   TO rl_fiscalizador;
GRANT SELECT  ON operaciones.infracciones_catalogo     TO rl_fiscalizador;
GRANT EXECUTE ON operaciones.sp_emitir_acta_infraccion TO rl_fiscalizador;
GRANT EXECUTE ON operaciones.sp_importar_actas_xml     TO rl_fiscalizador;
DENY  SELECT, INSERT, UPDATE, DELETE ON operaciones.pagos_tupa TO rl_fiscalizador;
DENY  INSERT, UPDATE, DELETE ON SCHEMA::catastro               TO rl_fiscalizador;

-- COMERCIANTE
GRANT SELECT  ON catastro.vw_puestos_disponibles          TO rl_comerciante;
GRANT EXECUTE ON operaciones.sp_registrar_reserva_puesto  TO rl_comerciante;
GRANT EXECUTE ON operaciones.sp_registrar_pago_tupa       TO rl_comerciante;
DENY  SELECT, INSERT, UPDATE, DELETE ON SCHEMA::auditoria          TO rl_comerciante;
DENY  SELECT, INSERT, UPDATE, DELETE ON operaciones.actas_infraccion TO rl_comerciante;
GO

-- Pruebas de acceso permitido y denegado (descomentar para evidencias RC-07):
/*
EXECUTE AS USER = 'usr_fiscalizador';
    SELECT * FROM operaciones.vw_infracciones_activas; -- PERMITIDO
    SELECT * FROM operaciones.pagos_tupa;              -- DENEGADO (Error 229)
REVERT;
*/
