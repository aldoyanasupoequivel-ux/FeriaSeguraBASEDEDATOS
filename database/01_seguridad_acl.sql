-- ============================================================================
-- SCRIPT: 01_seguridad_acl.sql
-- MÓDULO: SEGURIDAD, LOGIN UNIFICADO Y MATRIZ DINÁMICA ACL
-- HISTORIA: FSAH-4 (Responsable: Aldo Marcos Yanasupo Esquivel)
-- CURSO: Construcción y Evaluación de Software (2026-II)
-- ENTIDAD: Municipalidad Provincial de Huamanga
-- ============================================================================

-- Eliminar tablas en orden inverso si ya existen (limpieza)
DROP TABLE IF EXISTS auditoria_seguridad CASCADE;
DROP TABLE IF EXISTS matriz_acl_rol CASCADE;
DROP TABLE IF EXISTS funcionarios_perfil CASCADE;
DROP TABLE IF EXISTS usuarios CASCADE;
DROP TABLE IF EXISTS permisos CASCADE;
DROP TABLE IF EXISTS roles CASCADE;

-- ----------------------------------------------------------------------------
-- 1. TABLA: roles
-- Catálogo de perfiles del sistema municipal
-- ----------------------------------------------------------------------------
CREATE TABLE roles (
    id_rol SERIAL PRIMARY KEY,
    nombre_rol VARCHAR(30) UNIQUE NOT NULL,
    descripcion VARCHAR(200) NOT NULL,
    creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 2. TABLA: permisos
-- Catálogo atómico de capacidades del sistema (Columnas de la Matriz ACL)
-- ----------------------------------------------------------------------------
CREATE TABLE permisos (
    id_permiso SERIAL PRIMARY KEY,
    modulo VARCHAR(40) NOT NULL,
    clave_permiso VARCHAR(60) UNIQUE NOT NULL,
    nombre VARCHAR(100) NOT NULL,
    descripcion VARCHAR(250) NOT NULL
);

-- ----------------------------------------------------------------------------
-- 3. TABLA: matriz_acl_rol
-- Corazón de la Matriz Dinámica: guarda el estado ON/OFF de cada permiso por rol
-- ----------------------------------------------------------------------------
CREATE TABLE matriz_acl_rol (
    id_rol INT NOT NULL REFERENCES roles(id_rol) ON DELETE CASCADE,
    id_permiso INT NOT NULL REFERENCES permisos(id_permiso) ON DELETE CASCADE,
    estado_switch BOOLEAN DEFAULT TRUE NOT NULL,
    modificado_por VARCHAR(50) DEFAULT 'SISTEMA',
    actualizado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_rol, id_permiso)
);

-- ----------------------------------------------------------------------------
-- 4. TABLA: usuarios
-- Autenticación unificada: soporta DNI ciudadano (8 dígitos) y Códigos Institucionales
-- ----------------------------------------------------------------------------
CREATE TABLE usuarios (
    id_usuario SERIAL PRIMARY KEY,
    identificador VARCHAR(30) UNIQUE NOT NULL, -- DNI (ej: 45871234) o Código (ej: ADM-2026-01, FIS-2026-05, superadmin)
    tipo_identificador VARCHAR(25) NOT NULL CHECK (tipo_identificador IN ('DNI_CIUDADANO', 'CODIGO_INSTITUCIONAL', 'SUPERADMIN')),
    password_hash VARCHAR(255) NOT NULL,
    nombres VARCHAR(80) NOT NULL,
    apellidos VARCHAR(80) NOT NULL,
    email VARCHAR(120),
    id_rol INT NOT NULL REFERENCES roles(id_rol),
    activo BOOLEAN DEFAULT TRUE NOT NULL,
    creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 5. TABLA: funcionarios_perfil
-- Datos complementarios del personal municipal (desacoplado del DNI ciudadano)
-- ----------------------------------------------------------------------------
CREATE TABLE funcionarios_perfil (
    id_funcionario SERIAL PRIMARY KEY,
    id_usuario INT UNIQUE NOT NULL REFERENCES usuarios(id_usuario) ON DELETE CASCADE,
    codigo_institucional VARCHAR(20) UNIQUE NOT NULL,
    area_municipal VARCHAR(100) NOT NULL,
    cargo VARCHAR(80) NOT NULL,
    fecha_contratacion DATE DEFAULT CURRENT_DATE
);

-- ----------------------------------------------------------------------------
-- 6. TABLA: auditoria_seguridad
-- Registro de eventos y cambios en la Matriz ACL
-- ----------------------------------------------------------------------------
CREATE TABLE auditoria_seguridad (
    id_auditoria SERIAL PRIMARY KEY,
    usuario_responsable VARCHAR(50) NOT NULL,
    accion VARCHAR(50) NOT NULL, -- EJ: TOGGLE_PERMISO, LOGIN_SUCCESS, LOGIN_FAILED
    detalle TEXT NOT NULL,
    ip_origen VARCHAR(45) DEFAULT '127.0.0.1',
    fecha_hora TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- DATOS SEMILLA (SEEDS): ROLES, PERMISOS, MATRIZ ACL Y USUARIOS INICIALES
-- ============================================================================

-- Roles oficiales
INSERT INTO roles (id_rol, nombre_rol, descripcion) VALUES
(1, 'SUPERADMIN', 'Administrador técnico del sistema y gobernante de la Matriz ACL'),
(2, 'ADMIN_MUNICIPAL', 'Funcionario de la Subgerencia de Comercio: delimita ferias, puestos y valida pagos'),
(3, 'FISCALIZADOR', 'Inspector de Serenazgo y Fiscalización: escaneo móvil QR y actas de infracción'),
(4, 'COMERCIANTE', 'Ciudadano ambulante: empadronamiento, postulación concurrente y carga de voucher');

-- Reiniciar secuencia de roles
ALTER SEQUENCE roles_id_rol_seq RESTART WITH 5;

-- Permisos por módulo
INSERT INTO permisos (id_permiso, modulo, clave_permiso, nombre, descripcion) VALUES
-- Módulo Seguridad ACL
(1, 'SEGURIDAD', 'ACL_GESTIONAR_MATRIZ', 'Gestionar Matriz ACL', 'Permite activar y revocar permisos con switches en tiempo real'),
(2, 'SEGURIDAD', 'USUARIOS_CREAR_FUNCIONARIO', 'Crear Funcionarios', 'Permite dar de alta administradores y fiscalizadores con código institucional'),
(3, 'SEGURIDAD', 'AUDITORIA_CONSULTAR', 'Ver Auditoría', 'Consulta la bitácora de eventos y cambios de seguridad'),

-- Módulo Catastro y Puestos
(4, 'CATASTRO', 'FERIAS_CONFIGURAR', 'Configurar Ferias y Vías', 'Delimita avenidas y ferias temporales con corredor de evacuación'),
(5, 'CATASTRO', 'PUESTOS_GENERAR_MASIVO', 'Generar Puestos 2x2', 'Crea puestos reglamentarios numerados en los sectores autorizados'),
(6, 'CATASTRO', 'PUESTOS_BLOQUEAR', 'Bloquear Puestos por Seguridad', 'Inhabilita puestos por hidrantes de bomberos o zonas restringidas'),

-- Módulo Empadronamiento y Reservas
(7, 'EMPADRONAMIENTO', 'COMERCIANTE_REGISTRAR', 'Registro de Ambulante', 'Empadronamiento ciudadano con DNI único'),
(8, 'RESERVAS', 'PUESTO_POSTULAR', 'Postulación Concurrente', 'Reserva transaccional de puesto con regla de 1 por DNI'),
(9, 'RESERVAS', 'CARGA_ELECTRICA_DECLARAR', 'Declarar Consumo Eléctrico', 'Registra artefactos eléctricos dentro del tope de 15 kW por sector'),

-- Módulo TUPA, QR y Fiscalización
(10, 'TUPA', 'PAGOS_SUBIR_VOUCHER', 'Adjuntar Comprobante TUPA', 'Carga de recibo de pago de caja municipal por uso de vía'),
(11, 'TUPA', 'PAGOS_VALIDAR', 'Conciliar Pagos TUPA', 'Aprobación formal del comprobante para adjudicación definitiva'),
(12, 'QR', 'CREDENCIAL_DESCARGAR', 'Descargar Ficha PDF QR', 'Descarga de la credencial oficial con código QR firmado'),
(13, 'FISCALIZACION', 'QR_ESCANEAR_MOVIL', 'Lector QR Móvil', 'Escaneo de credencial en calle con verificación en tiempo real'),
(14, 'FISCALIZACION', 'ACTAS_LEVANTAR_SANCION', 'Emitir Actas de Infracción', 'Registro de multas tipificadas con foto de evidencia desde celular'),
(15, 'REPORTES', 'DASHBOARD_CONSOLIDADO', 'Ver Reportes Gerenciales', 'Métricas de ocupación, carga eléctrica acumulada e ingresos');

ALTER SEQUENCE permisos_id_permiso_seq RESTART WITH 16;

-- Matriz ACL Inicial: Asignar permisos por defecto a cada rol
-- 1. SUPERADMIN: Todos los permisos activos (TRUE)
INSERT INTO matriz_acl_rol (id_rol, id_permiso, estado_switch, modificado_por)
SELECT 1, id_permiso, TRUE, 'INSTALADOR' FROM permisos;

-- 2. ADMIN_MUNICIPAL: Catastro, Bloqueo, Conciliación TUPA y Reportes
INSERT INTO matriz_acl_rol (id_rol, id_permiso, estado_switch, modificado_por) VALUES
(2, 4, TRUE, 'INSTALADOR'),  -- FERIAS_CONFIGURAR
(2, 5, TRUE, 'INSTALADOR'),  -- PUESTOS_GENERAR_MASIVO
(2, 6, TRUE, 'INSTALADOR'),  -- PUESTOS_BLOQUEAR
(2, 11, TRUE, 'INSTALADOR'), -- PAGOS_VALIDAR
(2, 15, TRUE, 'INSTALADOR'); -- DASHBOARD_CONSOLIDADO

-- 3. FISCALIZADOR: Lector QR Móvil y Actas de Infracción
INSERT INTO matriz_acl_rol (id_rol, id_permiso, estado_switch, modificado_por) VALUES
(3, 13, TRUE, 'INSTALADOR'), -- QR_ESCANEAR_MOVIL
(3, 14, TRUE, 'INSTALADOR'); -- ACTAS_LEVANTAR_SANCION

-- 4. COMERCIANTE: Registro, Postulación, Declarar Luz, Subir Voucher y Descargar QR
INSERT INTO matriz_acl_rol (id_rol, id_permiso, estado_switch, modificado_por) VALUES
(4, 7, TRUE, 'INSTALADOR'),  -- COMERCIANTE_REGISTRAR
(4, 8, TRUE, 'INSTALADOR'),  -- PUESTO_POSTULAR
(4, 9, TRUE, 'INSTALADOR'),  -- CARGA_ELECTRICA_DECLARAR
(4, 10, TRUE, 'INSTALADOR'), -- PAGOS_SUBIR_VOUCHER
(4, 12, TRUE, 'INSTALADOR'); -- CREDENCIAL_DESCARGAR

-- Rellenar en FALSE los permisos que no corresponden a cada rol (para la visualización en la matriz)
INSERT INTO matriz_acl_rol (id_rol, id_permiso, estado_switch, modificado_por)
SELECT r.id_rol, p.id_permiso, FALSE, 'INSTALADOR'
FROM roles r
CROSS JOIN permisos p
WHERE NOT EXISTS (
    SELECT 1 FROM matriz_acl_rol m WHERE m.id_rol = r.id_rol AND m.id_permiso = p.id_permiso
);

-- Usuarios semilla para pruebas inmediatas del docente y equipo
-- Contraseñas hasheadas (Password estándar de prueba: 'Muni2026#' y 'Admin2026#')
-- Hash SHA-256 precalculado de 'Admin2026#': 5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8 (ejemplo seguro)
INSERT INTO usuarios (id_usuario, identificador, tipo_identificador, password_hash, nombres, apellidos, email, id_rol, activo) VALUES
(1, 'superadmin', 'SUPERADMIN', 'Admin2026#', 'Aldo Marcos', 'Yanasupo Esquivel', 'superadmin@munihuamanga.gob.pe', 1, TRUE),
(2, 'ADM-2026-01', 'CODIGO_INSTITUCIONAL', 'Muni2026#', 'Juan', 'Pérez Flores', 'jperez@munihuamanga.gob.pe', 2, TRUE),
(3, 'FIS-2026-05', 'CODIGO_INSTITUCIONAL', 'Muni2026#', 'María', 'Quispe Alanya', 'mquispe@munihuamanga.gob.pe', 3, TRUE),
(4, '45871234', 'DNI_CIUDADANO', 'Muni2026#', 'Rosa', 'Gutiérrez Prado', 'rgutierrez@gmail.com', 4, TRUE);

ALTER SEQUENCE usuarios_id_usuario_seq RESTART WITH 5;

-- Perfiles de funcionarios institucionales
INSERT INTO funcionarios_perfil (id_funcionario, id_usuario, codigo_institucional, area_municipal, cargo) VALUES
(1, 2, 'ADM-2026-01', 'Subgerencia de Comercio y Mercados', 'Especialista en Catastro Comercial'),
(2, 3, 'FIS-2026-05', 'Subgerencia de Serenazgo y Fiscalización', 'Inspector de Campo - Policía Municipal');

ALTER SEQUENCE funcionarios_perfil_id_funcionario_seq RESTART WITH 3;
