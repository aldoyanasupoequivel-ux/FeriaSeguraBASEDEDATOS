// ============================================================================
// MODULO DE BASE DE DATOS Y ESTADO (FSAH-4: Seguridad y ACL)
// Soporta almacenamiento transaccional en memoria sincronizado con el esquema SQL
// ============================================================================

const fs = require('fs');
const path = require('path');

// Estado inicial en memoria poblado con los datos semilla de 01_seguridad_acl.sql
const db = {
    roles: [
        { id_rol: 1, nombre_rol: 'SUPERADMIN', descripcion: 'Administrador técnico del sistema y gobernante de la Matriz ACL' },
        { id_rol: 2, nombre_rol: 'ADMIN_MUNICIPAL', descripcion: 'Funcionario de la Subgerencia de Comercio: delimita ferias, puestos y valida pagos' },
        { id_rol: 3, nombre_rol: 'FISCALIZADOR', descripcion: 'Inspector de Serenazgo y Fiscalización: escaneo móvil QR y actas de infracción' },
        { id_rol: 4, nombre_rol: 'COMERCIANTE', descripcion: 'Ciudadano ambulante: empadronamiento, postulación concurrente y carga de voucher' }
    ],

    permisos: [
        // Módulo Seguridad ACL
        { id_permiso: 1, modulo: 'SEGURIDAD', clave_permiso: 'ACL_GESTIONAR_MATRIZ', nombre: 'Gestionar Matriz ACL', descripcion: 'Permite activar y revocar permisos con switches en tiempo real' },
        { id_permiso: 2, modulo: 'SEGURIDAD', clave_permiso: 'USUARIOS_CREAR_FUNCIONARIO', nombre: 'Crear Funcionarios', descripcion: 'Permite dar de alta administradores y fiscalizadores con código institucional' },
        { id_permiso: 3, modulo: 'SEGURIDAD', clave_permiso: 'AUDITORIA_CONSULTAR', nombre: 'Ver Auditoría', descripcion: 'Consulta la bitácora de eventos y cambios de seguridad' },

        // Módulo Catastro y Puestos
        { id_permiso: 4, modulo: 'CATASTRO', clave_permiso: 'FERIAS_CONFIGURAR', nombre: 'Configurar Ferias y Vías', descripcion: 'Delimita avenidas y ferias temporales con corredor de evacuación de 3m' },
        { id_permiso: 5, modulo: 'CATASTRO', clave_permiso: 'PUESTOS_GENERAR_MASIVO', nombre: 'Generar Puestos 2x2', descripcion: 'Crea puestos reglamentarios numerados (2x2 m) en sectores autorizados' },
        { id_permiso: 6, modulo: 'CATASTRO', clave_permiso: 'PUESTOS_BLOQUEAR', nombre: 'Bloquear Puestos por Seguridad', descripcion: 'Inhabilita puestos por hidrantes de bomberos o zonas restringidas' },

        // Módulo Empadronamiento y Reservas
        { id_permiso: 7, modulo: 'EMPADRONAMIENTO', clave_permiso: 'COMERCIANTE_REGISTRAR', nombre: 'Registro de Ambulante', descripcion: 'Empadronamiento ciudadano con DNI único de 8 dígitos' },
        { id_permiso: 8, modulo: 'RESERVAS', clave_permiso: 'PUESTO_POSTULAR', nombre: 'Postulación Concurrente', descripcion: 'Reserva transaccional de puesto con regla de 1 por DNI' },
        { id_permiso: 9, modulo: 'RESERVAS', clave_permiso: 'CARGA_ELECTRICA_DECLARAR', nombre: 'Declarar Consumo Eléctrico', descripcion: 'Registra artefactos eléctricos dentro del tope de 15 kW por sector' },

        // Módulo TUPA, QR y Fiscalización
        { id_permiso: 10, modulo: 'TUPA', clave_permiso: 'PAGOS_SUBIR_VOUCHER', nombre: 'Adjuntar Comprobante TUPA', descripcion: 'Carga de recibo de pago de caja municipal por uso de vía' },
        { id_permiso: 11, modulo: 'TUPA', clave_permiso: 'PAGOS_VALIDAR', nombre: 'Conciliar Pagos TUPA', descripcion: 'Aprobación formal del comprobante para adjudicación definitiva' },
        { id_permiso: 12, modulo: 'QR', clave_permiso: 'CREDENCIAL_DESCARGAR', nombre: 'Descargar Ficha PDF QR', descripcion: 'Descarga de la credencial oficial con código QR firmado' },
        { id_permiso: 13, modulo: 'FISCALIZACION', clave_permiso: 'QR_ESCANEAR_MOVIL', nombre: 'Lector QR Móvil', descripcion: 'Escaneo de credencial en calle con verificación en tiempo real' },
        { id_permiso: 14, modulo: 'FISCALIZACION', clave_permiso: 'ACTAS_LEVANTAR_SANCION', nombre: 'Emitir Actas de Infracción', descripcion: 'Registro de multas tipificadas con foto de evidencia desde celular' },
        { id_permiso: 15, modulo: 'REPORTES', clave_permiso: 'DASHBOARD_CONSOLIDADO', nombre: 'Ver Reportes Gerenciales', descripcion: 'Métricas de ocupación, carga eléctrica acumulada e ingresos' }
    ],

    // Matriz ACL inicial: (id_rol, id_permiso, estado_switch, modificado_por)
    matriz_acl_rol: [],

    // Usuarios del sistema con soporte para DNI y Código Institucional
    usuarios: [
        {
            id_usuario: 1,
            identificador: 'superadmin',
            tipo_identificador: 'SUPERADMIN',
            password_hash: 'Admin2026#',
            nombres: 'Aldo Marcos',
            apellidos: 'Yanasupo Esquivel',
            email: 'superadmin@munihuamanga.gob.pe',
            id_rol: 1,
            activo: true,
            creado_en: new Date('2026-11-01T08:00:00Z')
        },
        {
            id_usuario: 2,
            identificador: 'ADM-2026-01',
            tipo_identificador: 'CODIGO_INSTITUCIONAL',
            password_hash: 'Muni2026#',
            nombres: 'Juan',
            apellidos: 'Pérez Flores',
            email: 'jperez@munihuamanga.gob.pe',
            id_rol: 2,
            activo: true,
            creado_en: new Date('2026-11-02T09:00:00Z')
        },
        {
            id_usuario: 3,
            identificador: 'FIS-2026-05',
            tipo_identificador: 'CODIGO_INSTITUCIONAL',
            password_hash: 'Muni2026#',
            nombres: 'María',
            apellidos: 'Quispe Alanya',
            email: 'mquispe@munihuamanga.gob.pe',
            id_rol: 3,
            activo: true,
            creado_en: new Date('2026-11-03T10:00:00Z')
        },
        {
            id_usuario: 4,
            identificador: '45871234',
            tipo_identificador: 'DNI_CIUDADANO',
            password_hash: 'Muni2026#',
            nombres: 'Rosa',
            apellidos: 'Gutiérrez Prado',
            email: 'rgutierrez@gmail.com',
            id_rol: 4,
            activo: true,
            creado_en: new Date('2026-11-04T11:00:00Z')
        }
    ],

    funcionarios_perfil: [
        {
            id_funcionario: 1,
            id_usuario: 2,
            codigo_institucional: 'ADM-2026-01',
            area_municipal: 'Subgerencia de Comercio y Mercados',
            cargo: 'Especialista en Catastro Comercial',
            fecha_contratacion: '2026-01-15'
        },
        {
            id_funcionario: 2,
            id_usuario: 3,
            codigo_institucional: 'FIS-2026-05',
            area_municipal: 'Subgerencia de Serenazgo y Fiscalización',
            cargo: 'Inspector de Campo - Policía Municipal',
            fecha_contratacion: '2026-02-01'
        }
    ],

    auditoria_seguridad: [
        {
            id_auditoria: 1,
            usuario_responsable: 'SISTEMA',
            accion: 'INICIALIZACION_MATRIZ_ACL',
            detalle: 'Se inicializó la Matriz ACL con configuración por defecto de ordenanza municipal.',
            ip_origen: '127.0.0.1',
            fecha_hora: new Date()
        }
    ]
};

// Inicializar la Matriz ACL completa (4 roles x 15 permisos)
function inicializarMatrizACL() {
    db.matriz_acl_rol = [];

    // 1. SUPERADMIN (id_rol: 1) -> Tiene acceso a TODOS los permisos
    db.permisos.forEach(p => {
        db.matriz_acl_rol.push({
            id_rol: 1,
            id_permiso: p.id_permiso,
            estado_switch: true,
            modificado_por: 'INSTALADOR',
            actualizado_en: new Date()
        });
    });

    // 2. ADMIN_MUNICIPAL (id_rol: 2) -> Catastro, Bloqueo de Puestos, Validar TUPA, Dashboard
    const permisosAdmin = [4, 5, 6, 11, 15];
    db.permisos.forEach(p => {
        db.matriz_acl_rol.push({
            id_rol: 2,
            id_permiso: p.id_permiso,
            estado_switch: permisosAdmin.includes(p.id_permiso),
            modificado_por: 'INSTALADOR',
            actualizado_en: new Date()
        });
    });

    // 3. FISCALIZADOR (id_rol: 3) -> Lector QR y Actas de Infracción
    const permisosFiscal = [13, 14];
    db.permisos.forEach(p => {
        db.matriz_acl_rol.push({
            id_rol: 3,
            id_permiso: p.id_permiso,
            estado_switch: permisosFiscal.includes(p.id_permiso),
            modificado_por: 'INSTALADOR',
            actualizado_en: new Date()
        });
    });

    // 4. COMERCIANTE (id_rol: 4) -> Registro, Postular Puesto, Declarar Luz, Subir Voucher, Descargar QR
    const permisosComerciante = [7, 8, 9, 10, 12];
    db.permisos.forEach(p => {
        db.matriz_acl_rol.push({
            id_rol: 4,
            id_permiso: p.id_permiso,
            estado_switch: permisosComerciante.includes(p.id_permiso),
            modificado_por: 'INSTALADOR',
            actualizado_en: new Date()
        });
    });
}

inicializarMatrizACL();

module.exports = {
    db,
    inicializarMatrizACL
};
