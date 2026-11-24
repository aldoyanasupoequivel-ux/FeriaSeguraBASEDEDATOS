-- ============================================================================
-- SCRIPT: 05_control_electrico.sql
-- MÓDULO: MOTOR DE RESERVA Y CONTROL ELÉCTRICO 15 kW
-- HISTORIA: HU-05 / FSAH-8 (Responsable: Erik Hernando Ayala Cisneros)
-- CURSO: Construcción y Evaluación de Software (2026-II)
-- ENTIDAD: Municipalidad Provincial de Huamanga
-- ALINEADO CON DICCIONARIO DE DATOS OFICIAL (Normalización 3FN)
-- ============================================================================

-- 1. Catálogo oficial de artefactos eléctricos permitidos por Defensa Civil
CREATE TABLE IF NOT EXISTS artefactos_catalogo (
    id_artefacto SERIAL PRIMARY KEY,
    nombre_equipo VARCHAR(80) NOT NULL,
    potencia_nominal_w INT NOT NULL CHECK (potencia_nominal_w > 0)
);

-- 2. Declaración de artefactos asociados a una reserva activa
CREATE TABLE IF NOT EXISTS reserva_artefactos (
    id SERIAL PRIMARY KEY,
    id_reserva INT NOT NULL REFERENCES reservas(id_reserva) ON DELETE CASCADE,
    id_artefacto INT NOT NULL REFERENCES artefactos_catalogo(id_artefacto),
    cantidad INT NOT NULL CHECK (cantidad > 0),
    potencia_subtotal_w INT NOT NULL CHECK (potencia_subtotal_w >= 0)
);

-- 3. Inserción de catálogo de artefactos semilla típicos de ferias
INSERT INTO artefactos_catalogo (id_artefacto, nombre_equipo, potencia_nominal_w) VALUES
    (1, 'Foco LED de Alta Eficiencia (Iluminación básica)', 20),
    (2, 'Balanza Digital Comercial', 30),
    (3, 'Terminal Punto de Venta POS / Cobro', 50),
    (4, 'Laptop / Sistema de Facturación', 100),
    (5, 'Ventilador de Pedestal', 80),
    (6, 'Licuadora Industrial / Extractor de Jugos', 600),
    (7, 'Congeladora Pequeña para Helados/Carnes', 800),
    (8, 'Freidora Eléctrica Comercial', 1500),
    (9, 'Horno Microondas / Mantenedor de Calor', 1200),
    (10, 'Máquina de Café / Hervidor Eléctrico', 1000)
ON CONFLICT (id_artefacto) DO NOTHING;
