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
    ],

    // MÓDULO 2: CATASTRO DE VÍAS, FERIAS, SECTORES Y PUESTOS (HISTORIA FSAH-5 - Edson Huaman)
    // Alineado con 02_catastro_puestos.sql y Diccionario de Datos Oficial (3FN)
    ferias: [],

    vias: [
        {
            id_via: 1,
            nombre_via: 'Av. Mariscal Cáceres',
            tipo_via: 'AVENIDA',
            ancho_total_m: 14.50,
            ancho_evacuacion_libre_m: 3.50 // CHECK >= 3.00 (CENEPRED)
        },
        {
            id_via: 2,
            nombre_via: 'Jr. 28 de Julio',
            tipo_via: 'JIRON',
            ancho_total_m: 8.20,
            ancho_evacuacion_libre_m: 3.00 // CHECK >= 3.00 (CENEPRED)
        }
    ],

    sectores: [],

    // Puestos estandarizados de 2.00 m x 2.00 m (4.00 m²)
    puestos: [],

    // MÓDULO 3: EMPADRONAMIENTO DE COMERCIANTES (FSAH-6)
    comerciantes: [
        {
            id_comerciante: 1,
            id_usuario: 4,
            dni: '45871234',
            telefono: '966123456',
            direccion: 'Jr. 28 de Julio 450, Huamanga',
            giro_comercial: 'Artesanías y Retablos',
            condicion_sisfoh: 'POBRE',
            foto_url: '/imagenes/comerciantes/45871234.svg',
            fecha_empadronamiento: new Date('2026-11-04')
        },
        {
            id_comerciante: 2,
            id_usuario: 5,
            dni: '70891234',
            telefono: '966789123',
            direccion: 'Av. Mariscal Cáceres 120, Huamanga',
            giro_comercial: 'Textiles y Telares',
            condicion_sisfoh: 'NO POBRE',
            foto_url: '/imagenes/comerciantes/70891234.svg',
            fecha_empadronamiento: new Date('2026-11-05')
        },
        {
            id_comerciante: 3,
            id_usuario: 6,
            dni: '41239876',
            telefono: '966333444',
            direccion: 'Jr. Bellido 210, Huamanga',
            giro_comercial: 'Cerámica Tradicional',
            condicion_sisfoh: 'POBRE EXTREMO',
            foto_url: '/imagenes/comerciantes/41239876.svg',
            fecha_empadronamiento: new Date('2026-11-06')
        }
    ],

    // MÓDULO 4: TABLA TRANSACCIONAL DE RESERVAS Y CARGA ELÉCTRICA (FSAH-7, FSAH-8 y FSAH-11)
    reservas: [],

    // Catálogo reglamentario de artefactos eléctricos (DICCIONARIO_DATOS_FERIASEGURA.md)
    artefactos_catalogo: [
        { id_artefacto: 1, nombre_equipo: 'Foco LED de Alta Eficiencia (Iluminación básica)', potencia_nominal_w: 20 },
        { id_artefacto: 2, nombre_equipo: 'Balanza Digital Comercial', potencia_nominal_w: 30 },
        { id_artefacto: 3, nombre_equipo: 'Terminal Punto de Venta POS / Cobro', potencia_nominal_w: 50 },
        { id_artefacto: 4, nombre_equipo: 'Laptop / Sistema de Facturación', potencia_nominal_w: 100 },
        { id_artefacto: 5, nombre_equipo: 'Ventilador de Pedestal', potencia_nominal_w: 80 },
        { id_artefacto: 6, nombre_equipo: 'Licuadora Industrial / Extractor de Jugos', potencia_nominal_w: 600 },
        { id_artefacto: 7, nombre_equipo: 'Congeladora Pequeña para Helados/Carnes', potencia_nominal_w: 800 },
        { id_artefacto: 8, nombre_equipo: 'Freidora Eléctrica Comercial', potencia_nominal_w: 1500 },
        { id_artefacto: 9, nombre_equipo: 'Horno Microondas / Mantenedor de Calor', potencia_nominal_w: 1200 },
        { id_artefacto: 10, nombre_equipo: 'Máquina de Café / Hervidor Eléctrico', potencia_nominal_w: 1000 }
    ],

    // Artefactos eléctricos declarados por reserva (3FN)
    reserva_artefactos: [
        { id: 1, id_reserva: 101, id_artefacto: 1, cantidad: 2, potencia_subtotal_w: 40 },
        { id: 2, id_reserva: 101, id_artefacto: 2, cantidad: 1, potencia_subtotal_w: 15 }
    ],

    // MÓDULO 5: FISCALIZACIÓN EN CAMPO Y ACTAS DE INFRACCIÓN (FSAH-12 / HU-09 - Erik Ayala)
    infracciones_catalogo: [
        {
            id_infraccion: 1,
            codigo_infraccion: 'INF-ELEC-01',
            tipo_infraccion: 'SOBRECARGA_ELECTRICA',
            nombre: 'Sobrecarga eléctrica o artefactos no declarados',
            gravedad: 'MUY_GRAVE',
            descripcion: 'Conexión de artefactos eléctricos no declarados o sobrecarga superior al tope de 15 kW por sector.',
            base_legal: 'Ordenanza Municipal N° 014-2026-MPH / CENEPRED'
        },
        {
            id_infraccion: 2,
            codigo_infraccion: 'INF-VENTA-02',
            tipo_infraccion: 'VENTA_NO_AUTORIZADA',
            nombre: 'Venta no autorizada de mercadería o pirotecnia',
            gravedad: 'MUY_GRAVE',
            descripcion: 'Comercialización de pirotécnicos prohibidos, productos inflamables o artículos fuera del giro formalizado.',
            base_legal: 'Ley N° 30299 / Ordenanza Municipal N° 014-2026-MPH'
        },
        {
            id_infraccion: 3,
            codigo_infraccion: 'INF-VIAS-03',
            tipo_infraccion: 'INVASION_CORREDOR_PEATONAL',
            nombre: 'Invasión de corredor peatonal o vía de evacuación',
            gravedad: 'GRAVE',
            descripcion: 'Ocupación de vía pública fuera del puesto reglamentario 2.00x2.00m obstruyendo corredor de 3.00m.',
            base_legal: 'CENEPRED D.S. N° 002-2018-PCM'
        },
        {
            id_infraccion: 4,
            codigo_infraccion: 'INF-DOC-04',
            tipo_infraccion: 'SIN_CREDENCIAL_QR',
            nombre: 'Falta de credencial oficial o QR no válido',
            gravedad: 'GRAVE',
            descripcion: 'No exhibir la Ficha Municipal oficial con QR firmado en lugar visible o presentar código no registrado.',
            base_legal: 'TUPA Municipalidad Provincial de Huamanga'
        },
        {
            id_infraccion: 5,
            codigo_infraccion: 'INF-TIT-05',
            tipo_infraccion: 'CESION_NO_AUTORIZADA',
            nombre: 'Cesión o subarriendo no autorizado del puesto',
            gravedad: 'MUY_GRAVE',
            descripcion: 'Atención o transferencia no consentida del puesto por personas ajenas al comerciante titular empadronado.',
            base_legal: 'Reglamento de Ferias Temporales MPH'
        },
        {
            id_infraccion: 6,
            codigo_infraccion: 'INF-SEG-06',
            tipo_infraccion: 'OBSTRUCCION_HIDRANTE_SEGURIDAD',
            nombre: 'Obstrucción de hidrante o equipo de seguridad',
            gravedad: 'MUY_GRAVE',
            descripcion: 'Bloqueo u obstaculización de hidrantes contra incendios, botiquines o vías de auxilio rápido.',
            base_legal: 'Norma Técnica de Seguridad en Edificaciones A.130'
        }
    ],

    actas_infraccion: []
};

// Mutex en memoria para emular 'SELECT ... FOR UPDATE' en PostgreSQL
const mutexPuestos = new Map();

const pool = {
    async connect() {
        let locksHeld = [];

        return {
            async query(sqlText, params = []) {
                const sql = sqlText.trim();

                if (sql.startsWith('BEGIN')) {
                    return { rows: [] };
                }

                if (sql.startsWith('COMMIT') || sql.startsWith('ROLLBACK')) {
                    locksHeld.forEach(unlock => unlock());
                    locksHeld = [];
                    return { rows: [] };
                }

                // 1. Bloqueo pesimista: SELECT ... FROM puestos WHERE id_puesto = $1 FOR UPDATE
                if (sql.includes('puestos') && sql.includes('FOR UPDATE')) {
                    const idPuesto = parseInt(params[0], 10);

                    // Esperar si otro cliente tiene bloqueado el mismo puesto
                    while (mutexPuestos.has(idPuesto)) {
                        await mutexPuestos.get(idPuesto);
                    }

                    let resolver;
                    const lockPromise = new Promise(resolve => { resolver = resolve; });
                    mutexPuestos.set(idPuesto, lockPromise);

                    const unlock = () => {
                        if (mutexPuestos.get(idPuesto) === lockPromise) {
                            mutexPuestos.delete(idPuesto);
                        }
                        resolver();
                    };
                    locksHeld.push(unlock);

                    const puesto = db.puestos.find(p => p.id_puesto === idPuesto);
                    if (!puesto) {
                        return { rows: [] };
                    }
                    return { rows: [{ ...puesto }] };
                }

                // 2. Inserción en tabla reservas (3FN) con verificación de índice único uq_un_puesto_activo_por_comerciante
                if (sql.startsWith('INSERT INTO reservas')) {
                    const idComerciante = parseInt(params[0], 10);
                    const idPuesto = parseInt(params[1], 10);

                    // Regla Anti-Acaparamiento: WHERE estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA', 'AUTORIZADO')
                    const reservaActiva = db.reservas.find(r =>
                        r.id_comerciante === idComerciante &&
                        ['PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA', 'AUTORIZADO'].includes(r.estado_reserva)
                    );

                    if (reservaActiva) {
                        const err = new Error('duplicate key value violates unique constraint "uq_un_puesto_activo_por_comerciante"');
                        err.code = '23505';
                        throw err;
                    }

                    const nuevaReserva = {
                        id_reserva: db.reservas.length + 1,
                        id_comerciante: idComerciante,
                        id_puesto: idPuesto,
                        fecha_reserva: new Date(),
                        fecha_vencimiento_24h: new Date(Date.now() + 24 * 60 * 60 * 1000),
                        estado_reserva: 'PENDIENTE_PAGO',
                        total_potencia_w: 0
                    };
                    db.reservas.push(nuevaReserva);
                    return { rows: [nuevaReserva] };
                }

                // 3. Actualizar estado del puesto en la tabla puestos (3FN)
                if (sql.includes('UPDATE puestos') && sql.includes('RESERVADO')) {
                    const idPuesto = parseInt(params[0], 10);
                    const puesto = db.puestos.find(p => p.id_puesto === idPuesto);
                    if (puesto) {
                        puesto.estado = 'RESERVADO';
                    }
                    return { rows: [] };
                }

                if (sql.includes('UPDATE puestos') && sql.includes('DISPONIBLE')) {
                    const idPuesto = parseInt(params[0], 10);
                    const puesto = db.puestos.find(p => p.id_puesto === idPuesto);
                    if (puesto) {
                        puesto.estado = 'DISPONIBLE';
                    }
                    return { rows: [] };
                }

                // 4. Consultar reserva activa de comerciante
                if (sql.includes('reservas') && sql.includes('id_comerciante') && sql.includes('SELECT')) {
                    const idComerciante = parseInt(params[0], 10);
                    const reservaActiva = db.reservas.find(r =>
                        r.id_comerciante === idComerciante &&
                        ['PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA', 'AUTORIZADO'].includes(r.estado_reserva)
                    );
                    return { rows: reservaActiva ? [{ ...reservaActiva }] : [] };
                }

                // 4.b Actualizar estado de reserva (ej: aprobación de pago TUPA)
                if (sql.includes('UPDATE reservas') && sql.includes('estado_reserva')) {
                    const idReserva = parseInt(params[1] !== undefined ? params[1] : params[0], 10);
                    const nuevoEstado = String(params[0]);
                    const res = db.reservas.find(r => r.id_reserva === idReserva);
                    if (res) {
                        res.estado_reserva = nuevoEstado;
                    }
                    return { rows: [] };
                }

                // 4.c Actualizar puesto a AUTORIZADO
                if (sql.includes('UPDATE puestos') && sql.includes('AUTORIZADO')) {
                    const idPuesto = parseInt(params[0], 10);
                    const puesto = db.puestos.find(p => p.id_puesto === idPuesto);
                    if (puesto) {
                        puesto.estado = 'AUTORIZADO';
                    }
                    return { rows: [] };
                }

                // 5. Cancelar reserva existente
                if (sql.includes('UPDATE reservas') && sql.includes('CANCELADA')) {
                    const idReserva = parseInt(params[0], 10);
                    const res = db.reservas.find(r => r.id_reserva === idReserva);
                    if (res) {
                        res.estado_reserva = 'CANCELADA';
                    }
                    return { rows: [] };
                }

                return { rows: [] };
            },

            release() {
                locksHeld.forEach(unlock => unlock());
                locksHeld = [];
            }
        };
    }
};

function reiniciarCatastro() {
    db.ferias = [
        {
            id_feria: 1,
            nombre: 'Feria Huamanga Segura - Navidad 2026',
            ordenanza_municipal: 'OM-045-2026-MPH',
            fecha_inicio: '2026-12-15',
            fecha_fin: '2026-12-31',
            descripcion: 'Feria tradicional navideña de artesanías, nacimientos y textiles en aceras de Av. Mariscal Cáceres.',
            giro_comercial: 'ARTESANIAS',
            imagen_url: 'https://images.unsplash.com/photo-1513151233558-d860c5398176?w=600&auto=format&fit=crop&q=80',
            ubicacion_calle: 'Av. Mariscal Cáceres (Cuadra 2)',
            trazado_linea: [[-13.162700, -74.223250], [-13.163450, -74.223850]],
            activa: true,
            publicada: true
        },
        {
            id_feria: 2,
            nombre: 'Feria Gastronómica Tradicional Huamanga',
            ordenanza_municipal: 'OM-018-2026-MPH',
            fecha_inicio: '2026-11-20',
            fecha_fin: '2026-11-30',
            descripcion: 'Feria de platos típicos, puca picante, qapchi y dulces tradicionales ayacuchanos en Jr. 28 de Julio.',
            giro_comercial: 'GASTRONOMIA',
            imagen_url: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
            ubicacion_calle: 'Jr. 28 de Julio (Cuadra 3)',
            trazado_linea: [[-13.160800, -74.225900], [-13.161400, -74.225400]],
            activa: true,
            publicada: true
        },
        {
            id_feria: 3,
            nombre: 'Feria de Arte y Escultura en Piedra de Huamanga',
            ordenanza_municipal: 'OM-022-2026-MPH',
            fecha_inicio: '2026-12-01',
            fecha_fin: '2026-12-14',
            descripcion: 'Exposición y venta exclusiva de maestros artesanos, retablistas y talladores de piedra en Jr. Bellido.',
            giro_comercial: 'ARTESANIAS',
            imagen_url: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?w=600&auto=format&fit=crop&q=80',
            ubicacion_calle: 'Jr. Bellido (Cuadra 1)',
            trazado_linea: [[-13.164100, -74.222700], [-13.164700, -74.222200]],
            activa: true,
            publicada: true
        }
    ];

    db.vias = [
        {
            id_via: 1,
            nombre_via: 'Av. Mariscal Cáceres',
            tipo_via: 'AVENIDA',
            ancho_total_m: 14.50,
            ancho_evacuacion_libre_m: 3.50
        },
        {
            id_via: 2,
            nombre_via: 'Jr. 28 de Julio',
            tipo_via: 'JIRON',
            ancho_total_m: 8.20,
            ancho_evacuacion_libre_m: 3.00
        }
    ];

    db.sectores = [
        {
            id_sector: 1,
            id_feria: 1,
            id_via: 1,
            nombre_sector: 'Sector Artesanías Cuadra 2',
            giro_comercial: 'ARTESANIAS',
            limite_potencia_kw: 15.00
        },
        {
            id_sector: 2,
            id_feria: 1,
            id_via: 1,
            nombre_sector: 'Sector Gastronomía Tradicional',
            giro_comercial: 'GASTRONOMIA',
            limite_potencia_kw: 15.00
        },
        {
            id_sector: 3,
            id_feria: 1,
            id_via: 2,
            nombre_sector: 'Sector Textiles y Telares',
            giro_comercial: 'TEXTILES',
            limite_potencia_kw: 15.00
        }
    ];

    db.puestos = [
        { id_puesto: 1, id_sector: 1, codigo_puesto: 'MC-ART-01', ancho_m: 2.00, largo_m: 2.00, area_m2: 4.00, precio_tupa: 45.00, descripcion: 'Puesto preferencial acceso norte - Cuadra 2', latitud: -13.162850, longitud: -74.223400, estado: 'DISPONIBLE', motivo_bloqueo: null },
        { id_puesto: 2, id_sector: 1, codigo_puesto: 'MC-ART-02', ancho_m: 2.00, largo_m: 2.00, area_m2: 4.00, precio_tupa: 45.00, descripcion: 'Puesto artesanal estándar - Acera este', latitud: -13.162950, longitud: -74.223480, estado: 'DISPONIBLE', motivo_bloqueo: null },
        { id_puesto: 3, id_sector: 1, codigo_puesto: 'MC-ART-03', ancho_m: 2.00, largo_m: 2.00, area_m2: 4.00, precio_tupa: 50.00, descripcion: 'Puesto céntrico con punto de energía', latitud: -13.163050, longitud: -74.223560, estado: 'DISPONIBLE', motivo_bloqueo: null },
        { id_puesto: 4, id_sector: 1, codigo_puesto: 'MC-ART-04', ancho_m: 2.00, largo_m: 2.00, area_m2: 4.00, precio_tupa: 45.00, descripcion: 'Puesto artesanal estándar - Acera este', latitud: -13.163150, longitud: -74.223640, estado: 'DISPONIBLE', motivo_bloqueo: null },
        { id_puesto: 5, id_sector: 1, codigo_puesto: 'MC-ART-05', ancho_m: 2.00, largo_m: 2.00, area_m2: 4.00, precio_tupa: 45.00, descripcion: 'Casillero inhabilitado por hidrante de bomberos', latitud: -13.163250, longitud: -74.223720, estado: 'BLOQUEADO', motivo_bloqueo: 'Hidrante de bomberos CENEPRED' }
    ];

    db.reservas = [];
    db.reserva_artefactos = [
        { id: 1, id_reserva: 101, id_artefacto: 1, cantidad: 2, potencia_subtotal_w: 40 },
        { id: 2, id_reserva: 101, id_artefacto: 2, cantidad: 1, potencia_subtotal_w: 15 }
    ];
    db.actas_infraccion = [];
    mutexPuestos.clear();
}

function reiniciarReservasYPuestos() {
    reiniciarCatastro();
}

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
reiniciarCatastro();

// Semilla de reserva autorizada para demostración en entorno de desarrollo local (FSAH-10 / FSAH-11)
// Limitada estrictamente a desarrollo y ejecución manual (excluye entorno de pruebas 'test')
if (process.env.NODE_ENV !== 'test') {
    db.reservas.push({
        id_reserva: 101,
        id_comerciante: 1,
        id_puesto: 1,
        fecha_reserva: new Date('2026-11-20T10:00:00Z'),
        fecha_vencimiento_24h: new Date('2026-12-31T23:59:59Z'),
        estado_reserva: 'AUTORIZADO',
        total_potencia_w: 55
    });
}

module.exports = {
    db,
    pool,
    inicializarMatrizACL,
    reiniciarCatastro,
    reiniciarReservasYPuestos
};
