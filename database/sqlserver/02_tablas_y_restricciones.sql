-- ============================================================================
-- 02_tablas_y_restricciones.sql | FeriaSegura Huamanga (IS-382 - Grupo 10)
-- Crea las 16 tablas normalizadas (3FN) en 4 esquemas con PK, FK, CHECK e índices.
-- ============================================================================

USE FeriaSeguraDB;
GO

-- ============================================================================
-- ESQUEMA: seguridad (5 tablas)
-- ============================================================================

CREATE TABLE seguridad.roles (
    id_rol INT IDENTITY(1,1) NOT NULL,
    nombre_rol VARCHAR(30) NOT NULL,
    descripcion VARCHAR(200) NOT NULL,
    creado_en DATETIME2(0) NOT NULL CONSTRAINT DF_roles_creado_en DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_roles PRIMARY KEY CLUSTERED (id_rol),
    CONSTRAINT UQ_roles_nombre UNIQUE (nombre_rol)
);
GO

CREATE TABLE seguridad.permisos (
    id_permiso INT IDENTITY(1,1) NOT NULL,
    modulo VARCHAR(40) NOT NULL,
    clave_permiso VARCHAR(60) NOT NULL,
    nombre VARCHAR(100) NOT NULL,
    descripcion VARCHAR(250) NOT NULL,
    CONSTRAINT PK_permisos PRIMARY KEY CLUSTERED (id_permiso),
    CONSTRAINT UQ_permisos_clave UNIQUE (clave_permiso)
);
GO

CREATE TABLE seguridad.matriz_acl_rol (
    id_rol INT NOT NULL,
    id_permiso INT NOT NULL,
    estado_switch BIT NOT NULL CONSTRAINT DF_matriz_acl_estado DEFAULT (1),
    modificado_por VARCHAR(50) NOT NULL CONSTRAINT DF_matriz_acl_modificado DEFAULT ('SISTEMA'),
    actualizado_en DATETIME2(0) NOT NULL CONSTRAINT DF_matriz_acl_actualizado DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_matriz_acl_rol PRIMARY KEY CLUSTERED (id_rol, id_permiso),
    CONSTRAINT FK_matriz_acl_rol FOREIGN KEY (id_rol) REFERENCES seguridad.roles(id_rol) ON DELETE CASCADE,
    CONSTRAINT FK_matriz_acl_permiso FOREIGN KEY (id_permiso) REFERENCES seguridad.permisos(id_permiso) ON DELETE CASCADE
);
GO

CREATE TABLE seguridad.usuarios (
    id_usuario INT IDENTITY(1,1) NOT NULL,
    identificador VARCHAR(30) NOT NULL,
    tipo_identificador VARCHAR(25) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    nombres VARCHAR(80) NOT NULL,
    apellidos VARCHAR(80) NOT NULL,
    email VARCHAR(120) NULL,
    id_rol INT NOT NULL,
    activo BIT NOT NULL CONSTRAINT DF_usuarios_activo DEFAULT (1),
    creado_en DATETIME2(0) NOT NULL CONSTRAINT DF_usuarios_creado_en DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_usuarios PRIMARY KEY CLUSTERED (id_usuario),
    CONSTRAINT UQ_usuarios_identificador UNIQUE (identificador),
    CONSTRAINT FK_usuarios_rol FOREIGN KEY (id_rol) REFERENCES seguridad.roles(id_rol),
    CONSTRAINT CHK_usuarios_tipo_identificador CHECK (tipo_identificador IN ('DNI_CIUDADANO', 'CODIGO_INSTITUCIONAL', 'SUPERADMIN'))
);
GO

CREATE TABLE seguridad.funcionarios_perfil (
    id_funcionario INT IDENTITY(1,1) NOT NULL,
    id_usuario INT NOT NULL,
    codigo_institucional VARCHAR(20) NOT NULL,
    area_municipal VARCHAR(100) NOT NULL,
    cargo VARCHAR(80) NOT NULL,
    fecha_contratacion DATE NOT NULL CONSTRAINT DF_funcionarios_fecha DEFAULT (CAST(GETDATE() AS DATE)),
    CONSTRAINT PK_funcionarios_perfil PRIMARY KEY CLUSTERED (id_funcionario),
    CONSTRAINT UQ_funcionarios_usuario UNIQUE (id_usuario),
    CONSTRAINT UQ_funcionarios_codigo UNIQUE (codigo_institucional),
    CONSTRAINT FK_funcionarios_usuario FOREIGN KEY (id_usuario) REFERENCES seguridad.usuarios(id_usuario) ON DELETE CASCADE
);
GO

-- ============================================================================
-- ESQUEMA: catastro (4 tablas)
-- ============================================================================

CREATE TABLE catastro.ferias (
    id_feria INT IDENTITY(1,1) NOT NULL,
    nombre VARCHAR(120) NOT NULL,
    ordenanza_municipal VARCHAR(50) NOT NULL,
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE NOT NULL,
    activa BIT NOT NULL CONSTRAINT DF_ferias_activa DEFAULT (1),
    publicada BIT NOT NULL CONSTRAINT DF_ferias_publicada DEFAULT (0),
    trazado_linea_json NVARCHAR(MAX) NULL,
    lineas_json NVARCHAR(MAX) NULL,
    CONSTRAINT PK_ferias PRIMARY KEY CLUSTERED (id_feria),
    CONSTRAINT CHK_ferias_fechas CHECK (fecha_fin >= fecha_inicio)
);
GO

CREATE TABLE catastro.vias (
    id_via INT IDENTITY(1,1) NOT NULL,
    nombre_via VARCHAR(100) NOT NULL,
    tipo_via VARCHAR(20) NOT NULL,
    ancho_total_m DECIMAL(5,2) NOT NULL,
    ancho_evacuacion_libre_m DECIMAL(5,2) NOT NULL,
    CONSTRAINT PK_vias PRIMARY KEY CLUSTERED (id_via),
    CONSTRAINT CHK_vias_tipo CHECK (tipo_via IN ('AVENIDA', 'JIRON', 'CALLE')),
    CONSTRAINT CHK_vias_evacuacion CHECK (ancho_evacuacion_libre_m >= 3.00)
);
GO

CREATE TABLE catastro.sectores (
    id_sector INT IDENTITY(1,1) NOT NULL,
    id_feria INT NOT NULL,
    id_via INT NOT NULL,
    nombre_sector VARCHAR(60) NOT NULL,
    giro_comercial VARCHAR(60) NOT NULL,
    CONSTRAINT PK_sectores PRIMARY KEY CLUSTERED (id_sector),
    CONSTRAINT FK_sectores_feria FOREIGN KEY (id_feria) REFERENCES catastro.ferias(id_feria) ON DELETE CASCADE,
    CONSTRAINT FK_sectores_via FOREIGN KEY (id_via) REFERENCES catastro.vias(id_via)
);
GO

CREATE TABLE catastro.puestos (
    id_puesto INT IDENTITY(1,1) NOT NULL,
    id_sector INT NOT NULL,
    codigo_puesto VARCHAR(20) NOT NULL,
    ancho_m DECIMAL(3,2) NOT NULL CONSTRAINT DF_puestos_ancho DEFAULT (2.00),
    largo_m DECIMAL(3,2) NOT NULL CONSTRAINT DF_puestos_largo DEFAULT (2.00),
    area_m2 DECIMAL(4,2) NOT NULL CONSTRAINT DF_puestos_area DEFAULT (4.00),
    precio_tupa DECIMAL(6,2) NOT NULL CONSTRAINT DF_puestos_precio DEFAULT (45.00),
    descripcion VARCHAR(250) NULL CONSTRAINT DF_puestos_desc DEFAULT ('Puesto ferial estandarizado 2.00 m x 2.00 m'),
    latitud DECIMAL(10,8) NULL,
    longitud DECIMAL(11,8) NULL,
    tipo_espacio VARCHAR(30) NOT NULL CONSTRAINT DF_puestos_tipo_espacio DEFAULT ('COMERCIAL'),
    acera VARCHAR(20) NULL,
    id_linea VARCHAR(50) NULL,
    poligono_json NVARCHAR(MAX) NULL,
    estado VARCHAR(20) NOT NULL CONSTRAINT DF_puestos_estado DEFAULT ('DISPONIBLE'),
    motivo_bloqueo VARCHAR(200) NULL,
    CONSTRAINT PK_puestos PRIMARY KEY CLUSTERED (id_puesto),
    CONSTRAINT UQ_puestos_codigo UNIQUE (codigo_puesto),
    CONSTRAINT FK_puestos_sector FOREIGN KEY (id_sector) REFERENCES catastro.sectores(id_sector) ON DELETE CASCADE,
    CONSTRAINT CHK_puestos_ancho CHECK (ancho_m = 2.00),
    CONSTRAINT CHK_puestos_largo CHECK (largo_m = 2.00),
    CONSTRAINT CHK_puestos_area CHECK (area_m2 = 4.00),
    CONSTRAINT CHK_puestos_precio CHECK (precio_tupa > 0),
    CONSTRAINT CHK_puestos_estado CHECK (estado IN ('DISPONIBLE', 'RESERVADO', 'AUTORIZADO', 'BLOQUEADO'))
);
GO

-- ============================================================================
-- ESQUEMA: operaciones (5 tablas)
-- ============================================================================

CREATE TABLE operaciones.comerciantes (
    id_comerciante INT IDENTITY(1,1) NOT NULL,
    id_usuario INT NOT NULL,
    dni CHAR(8) NOT NULL,
    telefono VARCHAR(15) NOT NULL,
    direccion VARCHAR(150) NOT NULL,
    giro_comercial VARCHAR(60) NOT NULL,
    condicion_sisfoh VARCHAR(30) NOT NULL CONSTRAINT DF_comerciantes_sisfoh DEFAULT ('NO_EVALUADO'),
    fecha_empadronamiento DATETIME2(0) NOT NULL CONSTRAINT DF_comerciantes_fecha DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_comerciantes PRIMARY KEY CLUSTERED (id_comerciante),
    CONSTRAINT UQ_comerciantes_usuario UNIQUE (id_usuario),
    CONSTRAINT UQ_comerciantes_dni UNIQUE (dni),
    CONSTRAINT FK_comerciantes_usuario FOREIGN KEY (id_usuario) REFERENCES seguridad.usuarios(id_usuario),
    CONSTRAINT CHK_comerciantes_dni CHECK (dni NOT LIKE '%[^0-9]%' AND LEN(dni) = 8),
    CONSTRAINT CHK_comerciantes_giro CHECK (giro_comercial IN ('ARTESANIAS', 'TEXTILES', 'GASTRONOMIA', 'BAZAR', 'OTROS'))
);
GO

CREATE TABLE operaciones.reservas (
    id_reserva INT IDENTITY(1,1) NOT NULL,
    id_comerciante INT NOT NULL,
    id_puesto INT NOT NULL,
    fecha_reserva DATETIME2(0) NOT NULL CONSTRAINT DF_reservas_fecha DEFAULT SYSUTCDATETIME(),
    fecha_vencimiento_24h DATETIME2(0) NOT NULL,
    estado_reserva VARCHAR(20) NOT NULL CONSTRAINT DF_reservas_estado DEFAULT ('PENDIENTE_PAGO'),
    CONSTRAINT PK_reservas PRIMARY KEY CLUSTERED (id_reserva),
    CONSTRAINT FK_reservas_comerciante FOREIGN KEY (id_comerciante) REFERENCES operaciones.comerciantes(id_comerciante),
    CONSTRAINT FK_reservas_puesto FOREIGN KEY (id_puesto) REFERENCES catastro.puestos(id_puesto),
    CONSTRAINT CHK_reservas_estado CHECK (estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA', 'VENCIDA', 'CANCELADA'))
);
GO

CREATE TABLE operaciones.pagos_tupa (
    id_pago INT IDENTITY(1,1) NOT NULL,
    id_reserva INT NOT NULL,
    numero_recibo VARCHAR(30) NOT NULL,
    monto DECIMAL(6,2) NOT NULL,
    voucher_foto_url NVARCHAR(500) NULL,
    estado_pago VARCHAR(20) NOT NULL CONSTRAINT DF_pagos_estado DEFAULT ('PENDIENTE'),
    validado_por INT NULL,
    fecha_registro DATETIME2(0) NOT NULL CONSTRAINT DF_pagos_fecha_reg DEFAULT SYSUTCDATETIME(),
    fecha_validacion DATETIME2(0) NULL,
    motivo_observacion NVARCHAR(500) NULL,
    CONSTRAINT PK_pagos_tupa PRIMARY KEY CLUSTERED (id_pago),
    CONSTRAINT UQ_pagos_reserva UNIQUE (id_reserva),
    CONSTRAINT UQ_pagos_recibo UNIQUE (numero_recibo),
    CONSTRAINT FK_pagos_reserva FOREIGN KEY (id_reserva) REFERENCES operaciones.reservas(id_reserva) ON DELETE CASCADE,
    CONSTRAINT FK_pagos_validador FOREIGN KEY (validado_por) REFERENCES seguridad.usuarios(id_usuario),
    CONSTRAINT CHK_pagos_monto CHECK (monto > 0),
    CONSTRAINT CHK_pagos_estado CHECK (estado_pago IN ('PENDIENTE', 'CONCILIADO', 'OBSERVADO'))
);
GO

CREATE TABLE operaciones.infracciones_catalogo (
    id_infraccion INT IDENTITY(1,1) NOT NULL,
    codigo_infraccion VARCHAR(50) NOT NULL,
    tipo_infraccion VARCHAR(80) NOT NULL,
    gravedad VARCHAR(20) NOT NULL,
    descripcion NVARCHAR(500) NOT NULL,
    base_legal VARCHAR(120) NOT NULL,
    CONSTRAINT PK_infracciones_catalogo PRIMARY KEY CLUSTERED (id_infraccion),
    CONSTRAINT UQ_infracciones_codigo UNIQUE (codigo_infraccion),
    CONSTRAINT CHK_infracciones_gravedad CHECK (gravedad IN ('LEVE', 'GRAVE', 'MUY_GRAVE'))
);
GO

CREATE TABLE operaciones.actas_infraccion (
    id_acta INT IDENTITY(1,1) NOT NULL,
    numero_acta VARCHAR(30) NOT NULL,
    id_puesto INT NOT NULL,
    id_fiscalizador INT NOT NULL,
    id_infraccion INT NULL,
    tipo_infraccion VARCHAR(80) NOT NULL,
    observacion NVARCHAR(500) NOT NULL,
    foto_evidencia_url NVARCHAR(500) NULL,
    fecha_hora DATETIME2(0) NOT NULL CONSTRAINT DF_actas_fecha DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_actas_infraccion PRIMARY KEY CLUSTERED (id_acta),
    CONSTRAINT UQ_actas_numero UNIQUE (numero_acta),
    CONSTRAINT FK_actas_puesto FOREIGN KEY (id_puesto) REFERENCES catastro.puestos(id_puesto) ON DELETE CASCADE,
    CONSTRAINT FK_actas_fiscalizador FOREIGN KEY (id_fiscalizador) REFERENCES seguridad.usuarios(id_usuario),
    CONSTRAINT FK_actas_infraccion FOREIGN KEY (id_infraccion) REFERENCES operaciones.infracciones_catalogo(id_infraccion)
);
GO

-- ============================================================================
-- ESQUEMA: auditoria (2 tablas)
-- ============================================================================

CREATE TABLE auditoria.auditoria_seguridad (
    id_auditoria INT IDENTITY(1,1) NOT NULL,
    usuario_responsable VARCHAR(50) NOT NULL,
    accion VARCHAR(50) NOT NULL,
    detalle NVARCHAR(MAX) NOT NULL,
    ip_origen VARCHAR(45) NOT NULL CONSTRAINT DF_aud_seg_ip DEFAULT ('127.0.0.1'),
    fecha_hora DATETIME2(0) NOT NULL CONSTRAINT DF_aud_seg_fecha DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_auditoria_seguridad PRIMARY KEY CLUSTERED (id_auditoria)
);
GO

CREATE TABLE auditoria.auditoria_operaciones (
    id_evento BIGINT IDENTITY(1,1) NOT NULL,
    tabla_afectada VARCHAR(100) NOT NULL,
    operacion VARCHAR(15) NOT NULL,
    clave_registro VARCHAR(50) NOT NULL,
    usuario_sql NVARCHAR(128) NOT NULL CONSTRAINT DF_aud_op_sqluser DEFAULT SUSER_SNAME(),
    datos_anteriores_json NVARCHAR(MAX) NULL,
    datos_nuevos_json NVARCHAR(MAX) NULL,
    fecha_evento DATETIME2(0) NOT NULL CONSTRAINT DF_aud_op_fecha DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_auditoria_operaciones PRIMARY KEY CLUSTERED (id_evento),
    CONSTRAINT CHK_aud_op_tipo CHECK (operacion IN ('INSERT', 'UPDATE', 'DELETE'))
);
GO

-- ============================================================================
-- ÍNDICES JUSTIFICADOS (RC-03 / RC-10)
-- ============================================================================

-- Regla Anti-Acaparamiento: 1 solo puesto activo por comerciante (Filtered Unique Index)
CREATE UNIQUE NONCLUSTERED INDEX UQ_reservas_un_puesto_activo_comerciante
ON operaciones.reservas (id_comerciante)
WHERE estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA');
GO

-- Regla de Exclusividad de Puesto: 1 sola reserva activa por puesto
CREATE UNIQUE NONCLUSTERED INDEX UQ_reservas_un_comerciante_activo_puesto
ON operaciones.reservas (id_puesto)
WHERE estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA');
GO

-- Índices de consulta frecuente en catastro y operaciones
CREATE NONCLUSTERED INDEX IX_puestos_sector_estado ON catastro.puestos (id_sector, estado) INCLUDE (codigo_puesto, precio_tupa);
CREATE NONCLUSTERED INDEX IX_sectores_feria ON catastro.sectores (id_feria);
CREATE NONCLUSTERED INDEX IX_pagos_tupa_estado ON operaciones.pagos_tupa (estado_pago) INCLUDE (id_reserva, monto, numero_recibo);
CREATE NONCLUSTERED INDEX IX_actas_puesto_fecha ON operaciones.actas_infraccion (id_puesto, fecha_hora DESC);
CREATE NONCLUSTERED INDEX IX_auditoria_operaciones_tabla_fecha ON auditoria.auditoria_operaciones (tabla_afectada, fecha_evento DESC);
GO

PRINT 'Las 16 tablas, restricciones e índices fueron creados correctamente.';
GO
