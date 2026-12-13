-- 10_mantenimiento_y_diagnostico.sql | Integridad, índices, estadísticas y diagnóstico (RC-10)
USE FeriaSeguraDB;
GO

-- 1. Revisión de integridad
DBCC CHECKDB (N'FeriaSeguraDB') WITH NO_INFOMSGS, ALL_ERRORMSGS;
GO

-- 2. Fragmentación de índices
SELECT
    OBJECT_SCHEMA_NAME(ips.object_id) + '.' + OBJECT_NAME(ips.object_id) AS tabla,
    i.name AS indice,
    ips.index_type_desc AS tipo,
    CAST(ips.avg_fragmentation_in_percent AS DECIMAL(5,2)) AS fragmentacion_pct
FROM sys.dm_db_index_physical_stats(DB_ID(N'FeriaSeguraDB'), NULL, NULL, NULL, 'LIMITED') ips
INNER JOIN sys.indexes i ON i.object_id = ips.object_id AND i.index_id = ips.index_id
WHERE i.name IS NOT NULL
ORDER BY ips.avg_fragmentation_in_percent DESC;
GO

-- 3. Mantenimiento de índices y estadísticas
ALTER INDEX ALL ON catastro.puestos REORGANIZE;
ALTER INDEX ALL ON operaciones.reservas REORGANIZE;
UPDATE STATISTICS catastro.puestos WITH FULLSCAN;
UPDATE STATISTICS operaciones.reservas WITH FULLSCAN;
GO

-- 4. Diagnóstico de consulta (activar Plan de Ejecución Real con Ctrl+M en SSMS)
SET STATISTICS IO ON;
SET STATISTICS TIME ON;

SELECT s.nombre_sector, p.codigo_puesto, p.estado, p.precio_tupa
FROM catastro.puestos p
INNER JOIN catastro.sectores s ON s.id_sector = p.id_sector
WHERE p.id_sector = 1 AND p.estado = 'DISPONIBLE';

SET STATISTICS IO OFF;
SET STATISTICS TIME OFF;
GO
