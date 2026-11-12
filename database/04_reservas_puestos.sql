-- SCRIPT: 04_reservas_puestos.sql
-- MÓDULO: RESERVAS Y EMPADRONAMIENTO
-- HISTORIA: FSAH-7 (Responsable: Erik Hernando Ayala Cisneros)

-- Garantiza que un DNI solo pueda tener un puesto en estado 'RESERVADO' o 'AUTORIZADO'
CREATE UNIQUE INDEX idx_unico_puesto_por_dni 
ON puestos_feria (dni_comerciante) 
WHERE estado IN ('RESERVADO', 'AUTORIZADO');