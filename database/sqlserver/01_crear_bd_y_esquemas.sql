-- ============================================================================
-- 01_crear_bd_y_esquemas.sql | FeriaSegura Huamanga (IS-382 - Grupo 10)
-- Crea la base de datos FeriaSeguraDB (modo FULL) y sus 4 esquemas.
-- ============================================================================

USE master;
GO

CREATE DATABASE FeriaSeguraDB;
GO

ALTER DATABASE FeriaSeguraDB SET RECOVERY FULL;
GO

USE FeriaSeguraDB;
GO

CREATE SCHEMA seguridad;
GO
CREATE SCHEMA catastro;
GO
CREATE SCHEMA operaciones;
GO
CREATE SCHEMA auditoria;
GO
