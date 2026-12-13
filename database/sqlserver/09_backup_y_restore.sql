-- 09_backup_y_restore.sql | Respaldo FULL/DIFF/LOG y recuperación (RC-08)
-- Política: FULL diario | DIFF cada 6h | LOG cada 15 min | RPO <= 15m | RTO <= 30m
USE master;
GO

BACKUP DATABASE FeriaSeguraDB TO DISK = N'FeriaSeguraDB_FULL.bak' WITH FORMAT, INIT, COMPRESSION, STATS = 10;
GO

BACKUP DATABASE FeriaSeguraDB TO DISK = N'FeriaSeguraDB_DIFF.bak' WITH DIFFERENTIAL, INIT, COMPRESSION, STATS = 10;
GO

BACKUP LOG FeriaSeguraDB TO DISK = N'FeriaSeguraDB_LOG.trn' WITH INIT, COMPRESSION, STATS = 10;
GO

RESTORE VERIFYONLY FROM DISK = N'FeriaSeguraDB_FULL.bak';
GO

-- Escenario de fallo y restauración (descomentar para ejecutar paso a paso):
/*
USE FeriaSeguraDB;
DELETE FROM catastro.puestos WHERE codigo_puesto = 'MC-ART-04';

USE master;
ALTER DATABASE FeriaSeguraDB SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
RESTORE DATABASE FeriaSeguraDB FROM DISK = N'FeriaSeguraDB_FULL.bak' WITH REPLACE, NORECOVERY;
RESTORE DATABASE FeriaSeguraDB FROM DISK = N'FeriaSeguraDB_DIFF.bak' WITH NORECOVERY;
RESTORE LOG      FeriaSeguraDB FROM DISK = N'FeriaSeguraDB_LOG.trn'  WITH RECOVERY;
ALTER DATABASE FeriaSeguraDB SET MULTI_USER;

USE FeriaSeguraDB;
SELECT codigo_puesto, estado FROM catastro.puestos WHERE codigo_puesto = 'MC-ART-04';
*/
