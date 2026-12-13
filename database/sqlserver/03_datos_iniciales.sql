-- 03_datos_iniciales.sql | Datos semilla de FeriaSeguraDB (Huamanga 2026)
USE FeriaSeguraDB;
GO

-- Roles
SET IDENTITY_INSERT seguridad.roles ON;
INSERT INTO seguridad.roles (id_rol, nombre_rol, descripcion) VALUES
(1, 'SUPERADMIN',      'Administrador técnico del sistema y Matriz ACL'),
(2, 'ADMIN_MUNICIPAL', 'Subgerencia de Comercio: ferias, puestos y pagos TUPA'),
(3, 'FISCALIZADOR',    'Inspector de Fiscalización: escaneo QR y actas'),
(4, 'COMERCIANTE',     'Ciudadano ambulante: empadronamiento, reserva y pago');
SET IDENTITY_INSERT seguridad.roles OFF;
GO

-- Permisos
SET IDENTITY_INSERT seguridad.permisos ON;
INSERT INTO seguridad.permisos (id_permiso, modulo, clave_permiso, nombre, descripcion) VALUES
(1,  'SEGURIDAD',       'ACL_GESTIONAR_MATRIZ',       'Gestionar Matriz ACL',        'Activa y revoca permisos por rol'),
(2,  'SEGURIDAD',       'USUARIOS_CREAR_FUNCIONARIO', 'Crear Funcionarios',          'Registra administradores y fiscalizadores'),
(3,  'SEGURIDAD',       'AUDITORIA_CONSULTAR',        'Ver Auditoría',               'Consulta la bitácora de auditoría'),
(4,  'CATASTRO',        'FERIAS_CONFIGURAR',          'Configurar Ferias y Vías',    'Delimita ferias temporales y vías'),
(5,  'CATASTRO',        'PUESTOS_GENERAR_MASIVO',     'Generar Puestos 2x2',         'Crea puestos reglamentarios 2x2 m'),
(6,  'CATASTRO',        'PUESTOS_BLOQUEAR',           'Bloquear Puestos',            'Inhabilita puestos por seguridad'),
(7,  'EMPADRONAMIENTO', 'COMERCIANTE_REGISTRAR',      'Registro de Ambulante',       'Empadronamiento con DNI único'),
(8,  'RESERVAS',        'PUESTO_POSTULAR',            'Postulación Concurrente',     'Reserva transaccional (1 por DNI)'),
(9,  'TUPA',            'PAGOS_SUBIR_VOUCHER',        'Adjuntar Comprobante TUPA',   'Carga de recibo de caja municipal'),
(10, 'TUPA',            'PAGOS_VALIDAR',              'Conciliar Pagos TUPA',        'Aprueba u observa pagos TUPA'),
(11, 'QR',              'CREDENCIAL_DESCARGAR',       'Descargar Ficha PDF QR',      'Descarga credencial con QR'),
(12, 'FISCALIZACION',   'QR_ESCANEAR_MOVIL',          'Lector QR Móvil',             'Verifica credenciales en campo'),
(13, 'FISCALIZACION',   'ACTAS_LEVANTAR_SANCION',     'Emitir Actas de Infracción',  'Registra multas con evidencia'),
(14, 'REPORTES',        'DASHBOARD_CONSOLIDADO',      'Ver Reportes Gerenciales',    'Ocupación, recaudación e infracciones');
SET IDENTITY_INSERT seguridad.permisos OFF;
GO

-- Matriz ACL inicial
INSERT INTO seguridad.matriz_acl_rol (id_rol, id_permiso, estado_switch, modificado_por)
SELECT 1, id_permiso, 1, 'INSTALADOR' FROM seguridad.permisos;

INSERT INTO seguridad.matriz_acl_rol (id_rol, id_permiso, estado_switch, modificado_por) VALUES
(2, 4, 1, 'INSTALADOR'), (2, 5, 1, 'INSTALADOR'), (2, 6, 1, 'INSTALADOR'), (2, 10, 1, 'INSTALADOR'), (2, 14, 1, 'INSTALADOR'),
(3, 12, 1, 'INSTALADOR'), (3, 13, 1, 'INSTALADOR'),
(4, 7, 1, 'INSTALADOR'), (4, 8, 1, 'INSTALADOR'), (4, 9, 1, 'INSTALADOR'), (4, 11, 1, 'INSTALADOR');

INSERT INTO seguridad.matriz_acl_rol (id_rol, id_permiso, estado_switch, modificado_por)
SELECT r.id_rol, p.id_permiso, 0, 'INSTALADOR'
FROM seguridad.roles r CROSS JOIN seguridad.permisos p
WHERE NOT EXISTS (SELECT 1 FROM seguridad.matriz_acl_rol m WHERE m.id_rol = r.id_rol AND m.id_permiso = p.id_permiso);
GO

-- Usuarios y funcionarios
SET IDENTITY_INSERT seguridad.usuarios ON;
INSERT INTO seguridad.usuarios (id_usuario, identificador, tipo_identificador, password_hash, nombres, apellidos, email, id_rol, activo) VALUES
(1, 'superadmin',  'SUPERADMIN',           'Admin2026#', 'Aldo Marcos', 'Yanasupo Esquivel', 'superadmin@munihuamanga.gob.pe', 1, 1),
(2, 'ADM-2026-01', 'CODIGO_INSTITUCIONAL', 'Muni2026#',  'Juan',        'Pérez Flores',      'jperez@munihuamanga.gob.pe',     2, 1),
(3, 'FIS-2026-05', 'CODIGO_INSTITUCIONAL', 'Muni2026#',  'María',       'Quispe Alanya',     'mquispe@munihuamanga.gob.pe',    3, 1),
(4, '45871234',    'DNI_CIUDADANO',        'Muni2026#',  'Rosa',        'Gutiérrez Prado',   'rgutierrez@gmail.com',           4, 1),
(5, '71234568',    'DNI_CIUDADANO',        'Muni2026#',  'Carlos',      'Mendoza Sulca',     'cmendoza@gmail.com',             4, 1);
SET IDENTITY_INSERT seguridad.usuarios OFF;
GO

SET IDENTITY_INSERT seguridad.funcionarios_perfil ON;
INSERT INTO seguridad.funcionarios_perfil (id_funcionario, id_usuario, codigo_institucional, area_municipal, cargo) VALUES
(1, 2, 'ADM-2026-01', 'Subgerencia de Comercio y Mercados',       'Especialista en Catastro'),
(2, 3, 'FIS-2026-05', 'Subgerencia de Serenazgo y Fiscalización', 'Inspector de Campo');
SET IDENTITY_INSERT seguridad.funcionarios_perfil OFF;
GO

-- Catastro Huamanga 2026
SET IDENTITY_INSERT catastro.ferias ON;
INSERT INTO catastro.ferias (id_feria, nombre, ordenanza_municipal, fecha_inicio, fecha_fin, activa) VALUES
(1, 'Feria Huamanga Segura - Navidad 2026', 'OM-045-2026-MPH', '2026-12-15', '2026-12-31', 1);
SET IDENTITY_INSERT catastro.ferias OFF;
GO

SET IDENTITY_INSERT catastro.vias ON;
INSERT INTO catastro.vias (id_via, nombre_via, tipo_via, ancho_total_m, ancho_evacuacion_libre_m) VALUES
(1, 'Av. Mariscal Cáceres', 'AVENIDA', 14.50, 3.50),
(2, 'Jr. 28 de Julio',      'JIRON',    8.20, 3.00);
SET IDENTITY_INSERT catastro.vias OFF;
GO

SET IDENTITY_INSERT catastro.sectores ON;
INSERT INTO catastro.sectores (id_sector, id_feria, id_via, nombre_sector, giro_comercial) VALUES
(1, 1, 1, 'Sector Artesanías Cuadra 2',     'ARTESANIAS'),
(2, 1, 1, 'Sector Gastronomía Tradicional', 'GASTRONOMIA'),
(3, 1, 2, 'Sector Textiles y Telares',      'TEXTILES');
SET IDENTITY_INSERT catastro.sectores OFF;
GO

SET IDENTITY_INSERT catastro.puestos ON;
INSERT INTO catastro.puestos (id_puesto, id_sector, codigo_puesto, precio_tupa, estado, motivo_bloqueo) VALUES
(1, 1, 'MC-ART-01', 45.00, 'DISPONIBLE', NULL),
(2, 1, 'MC-ART-02', 45.00, 'DISPONIBLE', NULL),
(3, 1, 'MC-ART-03', 45.00, 'DISPONIBLE', NULL),
(4, 1, 'MC-ART-04', 45.00, 'DISPONIBLE', NULL),
(5, 1, 'MC-ART-05', 45.00, 'BLOQUEADO',  'Hidrante de bomberos CENEPRED'),
(6, 2, 'MC-GAS-01', 55.00, 'DISPONIBLE', NULL),
(7, 3, 'J28-TEX-01', 40.00, 'DISPONIBLE', NULL);
SET IDENTITY_INSERT catastro.puestos OFF;
GO

-- Comerciantes e infracciones
SET IDENTITY_INSERT operaciones.comerciantes ON;
INSERT INTO operaciones.comerciantes (id_comerciante, id_usuario, dni, telefono, direccion, giro_comercial, condicion_sisfoh) VALUES
(1, 4, '45871234', '966123456', 'Jr. Libertad 420 - Ayacucho',    'ARTESANIAS', 'POBRE'),
(2, 5, '71234568', '966987654', 'Av. Independencia 115 - Ayacucho', 'TEXTILES',   'NO_POBRE');
SET IDENTITY_INSERT operaciones.comerciantes OFF;
GO

SET IDENTITY_INSERT operaciones.infracciones_catalogo ON;
INSERT INTO operaciones.infracciones_catalogo (id_infraccion, codigo_infraccion, tipo_infraccion, gravedad, descripcion, base_legal) VALUES
(1, 'INF-VENTA-01', 'VENTA_NO_AUTORIZADA',            'MUY_GRAVE', 'Venta de pirotécnicos o productos fuera del giro.', 'Ordenanza 014-2026-MPH'),
(2, 'INF-VIAS-02',  'INVASION_CORREDOR_PEATONAL',     'GRAVE',     'Ocupación fuera del puesto 2x2m obstruyendo paso.', 'CENEPRED D.S. 002-2018-PCM'),
(3, 'INF-DOC-03',   'SIN_CREDENCIAL_QR',              'GRAVE',     'No exhibir la Ficha Municipal con QR firmado.',     'TUPA MPH'),
(4, 'INF-TIT-04',   'CESION_NO_AUTORIZADA',           'MUY_GRAVE', 'Transferencia no autorizada del puesto.',           'Reglamento de Ferias MPH'),
(5, 'INF-SEG-05',   'OBSTRUCCION_HIDRANTE_SEGURIDAD', 'MUY_GRAVE', 'Bloqueo de hidrantes o vías de auxilio.',           'Norma Técnica A.130');
SET IDENTITY_INSERT operaciones.infracciones_catalogo OFF;
GO
