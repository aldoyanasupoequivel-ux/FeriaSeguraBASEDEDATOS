-- ============================================================================
-- SCRIPT: 02_catastro_puestos.sql
-- MÓDULO: CATASTRO DE VÍAS, SECTORES Y PUESTOS REGLAMENTARIOS (2x2 m)
-- HISTORIA: FSAH-5 (Responsable: Edson Nain Huaman Huacre)
-- CURSO: Construcción y Evaluación de Software (2026-II)
-- ENTIDAD: Municipalidad Provincial de Huamanga
-- ALINEADO CON DICCIONARIO DE DATOS OFICIAL (Normalización 3FN y CENEPRED)
-- ============================================================================

-- Eliminar tablas en orden inverso si existen
DROP TABLE IF EXISTS puestos CASCADE;
DROP TABLE IF EXISTS sectores CASCADE;
DROP TABLE IF EXISTS vias CASCADE;
DROP TABLE IF EXISTS ferias CASCADE;

-- ----------------------------------------------------------------------------
-- 1. TABLA: ferias
-- Marco administrativo de ferias temporales aprobadas por Ordenanza Municipal
-- ----------------------------------------------------------------------------
CREATE TABLE ferias (
    id_feria SERIAL PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL,
    ordenanza_municipal VARCHAR(50) NOT NULL,
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE NOT NULL,
    activa BOOLEAN DEFAULT TRUE NOT NULL
);

-- ----------------------------------------------------------------------------
-- 2. TABLA: vias
-- Arterias viales autorizadas con corredor de evacuación libre >= 3.00 m (CENEPRED)
-- ----------------------------------------------------------------------------
CREATE TABLE vias (
    id_via SERIAL PRIMARY KEY,
    nombre_via VARCHAR(100) NOT NULL,
    tipo_via VARCHAR(20) NOT NULL CHECK (tipo_via IN ('AVENIDA', 'JIRON', 'CALLE')),
    ancho_total_m DECIMAL(5,2) NOT NULL,
    ancho_evacuacion_libre_m DECIMAL(5,2) NOT NULL CHECK (ancho_evacuacion_libre_m >= 3.00)
);

-- ----------------------------------------------------------------------------
-- 3. TABLA: sectores
-- Zonificación comercial dentro de una feria y vía con tope eléctrico de 15 kW
-- ----------------------------------------------------------------------------
CREATE TABLE sectores (
    id_sector SERIAL PRIMARY KEY,
    id_feria INT NOT NULL REFERENCES ferias(id_feria) ON DELETE CASCADE,
    id_via INT NOT NULL REFERENCES vias(id_via) ON DELETE RESTRICT,
    nombre_sector VARCHAR(60) NOT NULL,
    giro_comercial VARCHAR(60) NOT NULL,
    limite_potencia_kw DECIMAL(5,2) DEFAULT 15.00 NOT NULL CHECK (limite_potencia_kw <= 15.00)
);

-- ----------------------------------------------------------------------------
-- 4. TABLA: puestos
-- Casilleros feriales estandarizados de 2.00 m x 2.00 m (4.00 m²)
-- ----------------------------------------------------------------------------
CREATE TABLE puestos (
    id_puesto SERIAL PRIMARY KEY,
    id_sector INT NOT NULL REFERENCES sectores(id_sector) ON DELETE CASCADE,
    codigo_puesto VARCHAR(20) UNIQUE NOT NULL,
    ancho_m DECIMAL(3,2) DEFAULT 2.00 NOT NULL CHECK (ancho_m = 2.00),
    largo_m DECIMAL(3,2) DEFAULT 2.00 NOT NULL CHECK (largo_m = 2.00),
    area_m2 DECIMAL(4,2) DEFAULT 4.00 NOT NULL CHECK (area_m2 = 4.00),
    precio_tupa DECIMAL(6,2) DEFAULT 45.00 NOT NULL,
    descripcion VARCHAR(250) DEFAULT 'Puesto ferial estandarizado 2.00 m x 2.00 m',
    latitud DECIMAL(10,8),
    longitud DECIMAL(11,8),
    estado VARCHAR(20) DEFAULT 'DISPONIBLE' NOT NULL CHECK (estado IN ('DISPONIBLE', 'RESERVADO', 'AUTORIZADO', 'BLOQUEADO')),
    motivo_bloqueo VARCHAR(200)
);

-- ----------------------------------------------------------------------------
-- ÍNDICES DE RENDIMIENTO Y CONTROL
-- ----------------------------------------------------------------------------
CREATE INDEX idx_puestos_sector ON puestos(id_sector);
CREATE INDEX idx_puestos_estado ON puestos(estado);
CREATE INDEX idx_sectores_feria ON sectores(id_feria);

-- ----------------------------------------------------------------------------
-- DATOS SEMILLA (CATASTRO MUNICIPAL HUAMANGA 2026)
-- ----------------------------------------------------------------------------
INSERT INTO ferias (id_feria, nombre, ordenanza_municipal, fecha_inicio, fecha_fin, activa)
VALUES 
(1, 'Feria Huamanga Segura - Navidad 2026', 'OM-045-2026-MPH', '2026-12-15', '2026-12-31', TRUE);

INSERT INTO vias (id_via, nombre_via, tipo_via, ancho_total_m, ancho_evacuacion_libre_m)
VALUES
(1, 'Av. Mariscal Cáceres', 'AVENIDA', 14.50, 3.50),
(2, 'Jr. 28 de Julio', 'JIRON', 8.20, 3.00);

INSERT INTO sectores (id_sector, id_feria, id_via, nombre_sector, giro_comercial, limite_potencia_kw)
VALUES
(1, 1, 1, 'Sector Artesanías Cuadra 2', 'ARTESANIAS', 15.00),
(2, 1, 1, 'Sector Gastronomía Tradicional', 'GASTRONOMIA', 15.00),
(3, 1, 2, 'Sector Textiles y Telares', 'TEXTILES', 15.00);

-- Puestos iniciales correlativos del Sector 1 (MC-ART-01 al MC-ART-05)
INSERT INTO puestos (id_puesto, id_sector, codigo_puesto, ancho_m, largo_m, area_m2, estado, motivo_bloqueo)
VALUES
(1, 1, 'MC-ART-01', 2.00, 2.00, 4.00, 'DISPONIBLE', NULL),
(2, 1, 'MC-ART-02', 2.00, 2.00, 4.00, 'DISPONIBLE', NULL),
(3, 1, 'MC-ART-03', 2.00, 2.00, 4.00, 'DISPONIBLE', NULL),
(4, 1, 'MC-ART-04', 2.00, 2.00, 4.00, 'DISPONIBLE', NULL),
(5, 1, 'MC-ART-05', 2.00, 2.00, 4.00, 'BLOQUEADO', 'Hidrante de bomberos CENEPRED');
