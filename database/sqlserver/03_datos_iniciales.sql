-- 03_datos_iniciales.sql | Solo cuentas iniciales y catálogos base (sin ferias ni puestos precargados)
USE FeriaSeguraDB;
GO

-- 1. Roles oficiales
SET IDENTITY_INSERT seguridad.roles ON;
INSERT INTO seguridad.roles (id_rol, nombre_rol, descripcion) VALUES
(1, 'SUPERADMIN',      'Administrador técnico del sistema y Matriz ACL'),
(2, 'ADMIN_MUNICIPAL', 'Subgerencia de Comercio: ferias, puestos y pagos TUPA'),
(3, 'FISCALIZADOR',    'Inspector de Fiscalización: escaneo QR y actas'),
(4, 'COMERCIANTE',     'Ciudadano ambulante: empadronamiento, reserva y pago');
SET IDENTITY_INSERT seguridad.roles OFF;
GO

-- 2. Permisos ACL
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

-- 3. Matriz ACL inicial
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

-- 4. Cuentas semilla (las 4 cuentas oficiales)
SET IDENTITY_INSERT seguridad.usuarios ON;
INSERT INTO seguridad.usuarios (id_usuario, identificador, tipo_identificador, password_hash, nombres, apellidos, email, id_rol, activo) VALUES
(1, 'superadmin',  'SUPERADMIN',           'Admin2026#', 'Aldo Marcos', 'Yanasupo Esquivel', 'superadmin@munihuamanga.gob.pe', 1, 1),
(2, 'ADM-2026-01', 'CODIGO_INSTITUCIONAL', 'Muni2026#',  'Juan',        'Pérez Flores',      'jperez@munihuamanga.gob.pe',     2, 1),
(3, 'FIS-2026-05', 'CODIGO_INSTITUCIONAL', 'Muni2026#',  'María',       'Quispe Alanya',     'mquispe@munihuamanga.gob.pe',    3, 1),
(4, '45871234',    'DNI_CIUDADANO',        'Muni2026#',  'Rosa',        'Gutiérrez Prado',   'rgutierrez@gmail.com',           4, 1);
SET IDENTITY_INSERT seguridad.usuarios OFF;
GO

SET IDENTITY_INSERT seguridad.funcionarios_perfil ON;
INSERT INTO seguridad.funcionarios_perfil (id_funcionario, id_usuario, codigo_institucional, area_municipal, cargo) VALUES
(1, 2, 'ADM-2026-01', 'Subgerencia de Comercio y Mercados',       'Especialista en Catastro'),
(2, 3, 'FIS-2026-05', 'Subgerencia de Serenazgo y Fiscalización', 'Inspector de Campo');
SET IDENTITY_INSERT seguridad.funcionarios_perfil OFF;
GO

-- 5. Catálogo mínimo de vía base y catálogo de infracciones (sin ferias, puestos ni registros operativos)
SET IDENTITY_INSERT catastro.vias ON;
INSERT INTO catastro.vias (id_via, nombre_via, tipo_via, ancho_total_m, ancho_evacuacion_libre_m) VALUES
(1, 'Vía Pública Municipal', 'AVENIDA', 12.00, 3.00);
SET IDENTITY_INSERT catastro.vias OFF;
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
