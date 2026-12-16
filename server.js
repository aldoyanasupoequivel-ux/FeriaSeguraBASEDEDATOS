// ============================================================================
// SERVIDOR PRINCIPAL: FERIASEGURA AYACUCHO HUAMANGA (FSAH)
// Módulo: Seguridad, Autenticación Unificada y Matriz ACL (FSAH-4)
// Autor: Aldo Marcos Yanasupo Esquivel (Product Owner / Dev 1)
// ============================================================================

const express = require('express');
const cors = require('cors');
const path = require('path');
const authService = require('./src/services/authService');
const aclService = require('./src/services/aclService');
const reservaService = require('./src/services/reservaService');
const catastroService = require('./src/services/catastroService');
const auditoriaService = require('./src/services/auditoriaService');
const apiV1SqlServerRoutes = require('./src/routes/apiV1Routes');
const { hidratarEstadoDesdeSqlServer, programarSyncSqlServer } = require('./src/config/sqlServerSync');
const credencialService = require('./src/services/credencialService');
const fiscalizacionService = require('./src/services/fiscalizacionService');
const pagoService = require('./src/services/pagoService');
const infraccionService = require('./src/services/infraccionService');
const reporteService = require('./src/services/reporteService');
const passwordService = require('./src/services/passwordService');
const captchaService = require('./src/services/captchaService');
const comerciantesRouter = require('./src/routes/comerciantes');
const { db, inicializarMatrizACL } = require('./src/db');

const {
    crearRateLimiter,
    securityHeadersMiddleware,
    crearCorsOptions,
    errorHandlerMiddleware
} = require('./src/middleware/securityMiddleware');

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;

app.disable('x-powered-by');

// Middlewares globales de seguridad HTTP, CORS, límites de carga y estáticos (PATCH-005)
app.use(securityHeadersMiddleware);
app.use(cors(crearCorsOptions()));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/imagenes', express.static(path.join(__dirname, 'imagenes')));
// API REST Multinivel v1 conectada directamente a SQL Server (IS-382 Grupo 10: XML/JSON)
app.use('/api/v1', apiV1SqlServerRoutes);

// Sincronización automática en tiempo real de cambios de server.js hacia SQL Server (FeriaSeguraDB)
app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !req.originalUrl.startsWith('/api/v1')) {
        res.on('finish', () => {
            if (res.statusCode >= 200 && res.statusCode < 400) {
                programarSyncSqlServer(db);
            }
        });
    }
    next();
});

const uploadJsonParser = express.json({ limit: '10mb' });
const loginRateLimiter = crearRateLimiter({
    windowMs: 60 * 1000,
    max: Number(process.env.RATE_LIMIT_LOGIN_MAX) || 25,
    keyPrefix: 'login',
    mensaje: 'Demasiados intentos de inicio de sesión. Espere un minuto antes de reintentar.'
});
const sensitiveWriteLimiter = crearRateLimiter({
    windowMs: 60 * 1000,
    max: Number(process.env.RATE_LIMIT_WRITE_MAX) || 60,
    keyPrefix: 'write',
    mensaje: 'Límite de solicitudes de escritura excedido temporalmente.'
});
const apiGeneralLimiter = crearRateLimiter({
    windowMs: 60 * 1000,
    max: Number(process.env.RATE_LIMIT_API_MAX) || 300,
    keyPrefix: 'api',
    mensaje: 'Límite general de solicitudes a la API excedido.'
});

app.use('/api', apiGeneralLimiter);

let ultimaVerificacionExpiracionMs = 0;
const EXPIRACION_COOLDOWN_MS = 30 * 1000;
function verificarExpiracionConCooldown(ipOrigen) {
    const now = Date.now();
    if (now - ultimaVerificacionExpiracionMs < EXPIRACION_COOLDOWN_MS) {
        return;
    }
    ultimaVerificacionExpiracionMs = now;
    pagoService.verificarExpiracionReservas({ ipOrigen: ipOrigen || '127.0.0.1' });
}

// ----------------------------------------------------------------------------
// MIDDLEWARE CENTRALIZADO DE AUTENTICACIÓN Y AUTORIZACIÓN ACL (PATCH-003)
// ----------------------------------------------------------------------------
const {
    requerirAutenticacion,
    requerirPermiso,
    requerirAccesoFiscalizacion
} = require('./src/middleware/authMiddleware');

// ============================================================================
// RUTAS DE LA API (ENDPOINTS)
// ============================================================================

// Rutas de Empadronamiento Digital de Comerciantes (FSAH-6 / FSAH-15)
app.use('/api/comerciantes', comerciantesRouter);

// 0. Generación de CAPTCHA SVG de un solo uso (Anti-Bot / Anti-Fuerza Bruta)
app.get('/api/auth/captcha', (req, res) => {
    const captcha = captchaService.generarCaptcha();
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    return res.json({
        ok: true,
        data: captcha
    });
});

// 1. Login Unificado (DNI o Código Institucional)
app.post('/api/auth/login', loginRateLimiter, async (req, res) => {
    try {
        const { identificador, password, captcha_id, captcha_codigo } = req.body || {};
        if (captchaService.debeExigirCaptcha(req.body)) {
            const valCap = captchaService.validarCaptcha(captcha_id, captcha_codigo);
            if (!valCap.ok) {
                return res.status(400).json({
                    ok: false,
                    code: 'CAPTCHA_INVALIDO',
                    error: valCap.error
                });
            }
        }
        const resultado = await authService.login(identificador, password);
        return res.json({
            ok: true,
            mensaje: 'Inicio de sesión exitoso.',
            data: resultado
        });
    } catch (err) {
        return res.status(400).json({
            ok: false,
            error: err.message
        });
    }
});

// 1b. Cierre de sesión con revocación criptográfica de token en servidor
app.post('/api/auth/logout', requerirAutenticacion(), (req, res) => {
    authService.revocarToken(req.authToken);
    return res.json({
        ok: true,
        mensaje: 'Sesión cerrada y token revocado correctamente.'
    });
});

// 1c. Perfil propio del usuario autenticado (GET y PUT /api/perfil/me)
app.get('/api/perfil/me', requerirAutenticacion(), async (req, res) => {
    try {
        const uAuth = req.usuario || {};
        const ident = String(uAuth.identificador || '').trim();
        let perfil = {
            id_usuario: uAuth.id_usuario,
            identificador: ident,
            rol: uAuth.rol || uAuth.nombre_rol || 'USUARIO',
            id_rol: uAuth.id_rol,
            nombres: uAuth.nombres || '',
            apellidos: uAuth.apellidos || '',
            email: '',
            telefono: '',
            direccion: '',
            giro_comercial: '',
            area_municipal: '',
            cargo: ''
        };

        // Intentar leer desde PostgreSQL primero
        if (process.env.DATABASE_URL) {
            try {
                const dbConn = require('./src/db/connection');
                const rU = await dbConn.query(
                    'SELECT id_usuario, identificador, nombres, apellidos, email, id_rol FROM usuarios WHERE LOWER(identificador) = LOWER($1) LIMIT 1',
                    [ident]
                );
                if (rU.rows && rU.rows[0]) {
                    const row = rU.rows[0];
                    perfil.id_usuario = row.id_usuario;
                    perfil.nombres = row.nombres || perfil.nombres;
                    perfil.apellidos = row.apellidos || perfil.apellidos;
                    perfil.email = row.email || '';
                    perfil.id_rol = row.id_rol || perfil.id_rol;

                    const rC = await dbConn.query(
                        'SELECT telefono, direccion, giro_comercial FROM comerciantes WHERE id_usuario = $1 OR dni = $2 LIMIT 1',
                        [row.id_usuario, ident]
                    );
                    if (rC.rows && rC.rows[0]) {
                        perfil.telefono = rC.rows[0].telefono || '';
                        perfil.direccion = rC.rows[0].direccion || '';
                        perfil.giro_comercial = rC.rows[0].giro_comercial || '';
                    }

                    const rF = await dbConn.query(
                        'SELECT area_municipal, cargo FROM funcionarios_perfil WHERE id_usuario = $1 LIMIT 1',
                        [row.id_usuario]
                    );
                    if (rF.rows && rF.rows[0]) {
                        perfil.area_municipal = rF.rows[0].area_municipal || '';
                        perfil.cargo = rF.rows[0].cargo || '';
                    }
                }
            } catch {
                // Fallback a memoria
            }
        }

        // Completar desde memoria si faltan datos
        const uMem = (db.usuarios || []).find(u => String(u.identificador).toLowerCase() === ident.toLowerCase());
        if (uMem) {
            if (!perfil.nombres) perfil.nombres = uMem.nombres || '';
            if (!perfil.apellidos) perfil.apellidos = uMem.apellidos || '';
            if (!perfil.email) perfil.email = uMem.email || '';
        }
        const cMem = (db.comerciantes || []).find(c => c.dni === ident || c.id_usuario === perfil.id_usuario);
        if (cMem) {
            if (!perfil.telefono) perfil.telefono = cMem.telefono || '';
            if (!perfil.direccion) perfil.direccion = cMem.direccion || '';
            if (!perfil.giro_comercial) perfil.giro_comercial = cMem.giro_comercial || '';
        }
        const fMem = (db.funcionarios_perfil || []).find(f => f.id_usuario === perfil.id_usuario);
        if (fMem) {
            if (!perfil.area_municipal) perfil.area_municipal = fMem.area_municipal || '';
            if (!perfil.cargo) perfil.cargo = fMem.cargo || '';
        }

        const rolObj = (db.roles || []).find(r => r.id_rol === perfil.id_rol);
        if (rolObj) perfil.rol = rolObj.nombre_rol;

        return res.json({ ok: true, data: perfil });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

app.put('/api/perfil/me', requerirAutenticacion(), async (req, res) => {
    try {
        const uAuth = req.usuario || {};
        const ident = String(uAuth.identificador || '').trim();
        const {
            nombres,
            apellidos,
            email,
            telefono,
            direccion,
            giro_comercial,
            area_municipal,
            cargo,
            password_actual,
            nueva_password
        } = req.body || {};

        const nomLimpio = String(nombres || '').trim();
        const apeLimpio = String(apellidos || '').trim();
        const emailLimpio = String(email || '').trim();
        const telLimpio = String(telefono || '').trim();
        const dirLimpio = String(direccion || '').trim();
        const giroLimpio = String(giro_comercial || '').trim().toUpperCase();
        const areaLimpia = String(area_municipal || '').trim();
        const cargoLimpio = String(cargo || '').trim();

        if (nomLimpio.length < 2 || apeLimpio.length < 2) {
            return res.status(400).json({ ok: false, error: 'Ingrese nombres y apellidos válidos.' });
        }
        if (telLimpio && !/^9\d{8}$/.test(telLimpio)) {
            return res.status(400).json({ ok: false, error: 'El celular debe tener exactamente 9 dígitos y empezar con 9.' });
        }

        let nuevoHash = null;
        if (nueva_password && String(nueva_password).trim().length > 0) {
            const nueva = String(nueva_password).trim();
            const actual = String(password_actual || '').trim();
            if (!actual) {
                return res.status(400).json({ ok: false, error: 'Ingrese su contraseña actual para poder cambiarla.' });
            }
            if (nueva.length < 8) {
                return res.status(400).json({ ok: false, error: 'La nueva contraseña debe tener al menos 8 caracteres.' });
            }

            // Verificar contraseña actual (PostgreSQL o memoria)
            let storedHash = '';
            if (process.env.DATABASE_URL) {
                try {
                    const dbConn = require('./src/db/connection');
                    const rP = await dbConn.query('SELECT password_hash FROM usuarios WHERE LOWER(identificador) = LOWER($1) LIMIT 1', [ident]);
                    if (rP.rows && rP.rows[0]) storedHash = rP.rows[0].password_hash || '';
                } catch {
                    // fallback
                }
            }
            if (!storedHash) {
                const uMem = (db.usuarios || []).find(u => String(u.identificador).toLowerCase() === ident.toLowerCase());
                storedHash = uMem ? (uMem.password_hash || '') : '';
            }

            let actualValida = false;
            if (storedHash.startsWith('scrypt$')) {
                actualValida = await passwordService.verificarPassword(actual, storedHash);
            } else {
                actualValida = storedHash === actual;
            }
            if (!actualValida) {
                return res.status(400).json({ ok: false, error: 'La contraseña actual ingresada es incorrecta.' });
            }
            nuevoHash = await passwordService.hashearPassword(nueva);
        }

        // Persistir en PostgreSQL si está activo
        if (process.env.DATABASE_URL) {
            try {
                const dbConn = require('./src/db/connection');
                if (nuevoHash) {
                    await dbConn.query(
                        'UPDATE usuarios SET nombres = $1, apellidos = $2, email = $3, password_hash = $4 WHERE LOWER(identificador) = LOWER($5)',
                        [nomLimpio, apeLimpio, emailLimpio, nuevoHash, ident]
                    );
                } else {
                    await dbConn.query(
                        'UPDATE usuarios SET nombres = $1, apellidos = $2, email = $3 WHERE LOWER(identificador) = LOWER($4)',
                        [nomLimpio, apeLimpio, emailLimpio, ident]
                    );
                }
                if (uAuth.id_rol === 4) {
                    await dbConn.query(
                        'UPDATE comerciantes SET telefono = COALESCE(NULLIF($1, \'\'), telefono), direccion = COALESCE(NULLIF($2, \'\'), direccion), giro_comercial = COALESCE(NULLIF($3, \'\'), giro_comercial) WHERE id_usuario = $4 OR dni = $5',
                        [telLimpio, dirLimpio, giroLimpio, uAuth.id_usuario, ident]
                    );
                } else if (uAuth.id_rol === 2 || uAuth.id_rol === 3) {
                    await dbConn.query(
                        'UPDATE funcionarios_perfil SET area_municipal = COALESCE(NULLIF($1, \'\'), area_municipal), cargo = COALESCE(NULLIF($2, \'\'), cargo) WHERE id_usuario = $3',
                        [areaLimpia, cargoLimpio, uAuth.id_usuario]
                    );
                }
            } catch (errPg) {
                console.warn('[PERFIL-PG] Aviso al persistir perfil:', errPg.message);
            }
        }

        // Sincronizar en memoria
        const uMem = (db.usuarios || []).find(u => String(u.identificador).toLowerCase() === ident.toLowerCase());
        if (uMem) {
            uMem.nombres = nomLimpio;
            uMem.apellidos = apeLimpio;
            uMem.email = emailLimpio;
            if (nuevoHash) uMem.password_hash = nuevoHash;
        }
        const cMem = (db.comerciantes || []).find(c => c.dni === ident || c.id_usuario === uAuth.id_usuario);
        if (cMem) {
            cMem.nombres = nomLimpio;
            cMem.apellidos = apeLimpio;
            if (telLimpio) cMem.telefono = telLimpio;
            if (dirLimpio) cMem.direccion = dirLimpio;
            if (giroLimpio) cMem.giro_comercial = giroLimpio;
        }
        const fMem = (db.funcionarios_perfil || []).find(f => f.id_usuario === uAuth.id_usuario);
        if (fMem) {
            if (areaLimpia) fMem.area_municipal = areaLimpia;
            if (cargoLimpio) fMem.cargo = cargoLimpio;
        }

        auditoriaService.registrarEvento({
            usuario: ident,
            modulo: 'SEGURIDAD',
            accion: 'PERFIL_ACTUALIZADO',
            detalle: `El usuario ${ident} actualizó sus datos personales${nuevoHash ? ' y cambió su contraseña' : ''}.`
        });

        return res.json({
            ok: true,
            mensaje: nuevoHash ? 'Perfil y contraseña actualizados correctamente.' : 'Datos de perfil actualizados correctamente.',
            data: {
                identificador: ident,
                nombres: nomLimpio,
                apellidos: apeLimpio,
                nombre_completo: `${nomLimpio} ${apeLimpio}`.trim(),
                email: emailLimpio
            }
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 2. Obtener la Matriz Dinámica ACL completa (Filas: Roles / Columnas: Permisos)
app.get('/api/acl/matriz', requerirPermiso('ACL_GESTIONAR_MATRIZ'), (req, res) => {
    try {
        const matriz = aclService.obtenerMatriz();
        return res.json({ ok: true, data: matriz });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 3. Toggle de Permiso (El switch del Superadmin)
app.put('/api/acl/toggle', requerirPermiso('ACL_GESTIONAR_MATRIZ'), (req, res) => {
    try {
        const { id_rol, id_permiso } = req.body;
        if (!id_rol || !id_permiso) {
            return res.status(400).json({ ok: false, error: 'Se requiere id_rol e id_permiso.' });
        }

        const usuarioResponsable = req.usuario ? req.usuario.identificador : 'superadmin';
        const actualizado = aclService.togglePermiso(id_rol, id_permiso, usuarioResponsable);

        return res.json({
            ok: true,
            mensaje: `Permiso actualizado a ${actualizado.nuevo_estado ? 'ACTIVO' : 'REVOCADO'} en tiempo real.`,
            data: actualizado
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// 4. Simulador interactivo: Probar si un rol puede ejecutar una acción según la ACL
app.post('/api/acl/probar-permiso', requerirPermiso('ACL_GESTIONAR_MATRIZ'), (req, res) => {
    try {
        const { id_rol, clave_permiso } = req.body;
        const autorizado = aclService.verificarPermiso(id_rol, clave_permiso);
        const rolObj = db.roles.find(r => r.id_rol === parseInt(id_rol, 10));

        return res.json({
            ok: true,
            autorizado,
            mensaje: autorizado
                ? `HTTP 200 OK: El rol ${rolObj ? rolObj.nombre_rol : id_rol} TIENE PERMITIDO ejecutar '${clave_permiso}'.`
                : `HTTP 403 FORBIDDEN: El rol ${rolObj ? rolObj.nombre_rol : id_rol} TIENE DENEGADO ejecutar '${clave_permiso}' en la Matriz ACL.`
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// 5. Alta de Funcionario Municipal con generación de Código Institucional
app.post('/api/usuarios/funcionarios', requerirPermiso('USUARIOS_CREAR_FUNCIONARIO'), (req, res) => {
    try {
        const nuevoFuncionario = aclService.crearFuncionario({
            ...req.body,
            creado_por: req.usuario ? req.usuario.identificador : 'superadmin'
        });

        return res.status(201).json({
            ok: true,
            mensaje: `Funcionario creado exitosamente con Código Institucional ${nuevoFuncionario.codigo_institucional}.`,
            data: nuevoFuncionario
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// 6. Consultar Bitácora de Auditoría de Seguridad (Filtros, Búsqueda y Paginación AdminLTE)
app.get('/api/auditoria', requerirPermiso('AUDITORIA_CONSULTAR'), (req, res) => {
    try {
        const { modulo, busqueda, limite } = req.query;
        const bitacora = auditoriaService.listarAuditoria({ modulo, busqueda, limite });
        return res.json({ ok: true, data: bitacora, total: bitacora.length });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 6.b Métricas Consolidadas para el Dashboard Superadmin (Datos reales de la plataforma web)
app.get('/api/superadmin/dashboard-metricas', requerirPermiso('AUDITORIA_CONSULTAR'), (req, res) => {
    try {
        const usuarios = db.usuarios || [];
        const totalUsuarios = usuarios.length;
        const totalSuperadmins = usuarios.filter(u => u.id_rol === 1).length;
        const totalAdmins = usuarios.filter(u => u.id_rol === 2).length;
        const totalFiscalizadores = usuarios.filter(u => u.id_rol === 3).length;
        const totalFuncionarios = totalAdmins + totalFiscalizadores;
        const totalComerciantes = usuarios.filter(u => u.id_rol === 4).length;

        const totalFerias = (db.ferias || []).length;
        const totalPuestos = (db.puestos || []).length;
        const puestosDisponibles = (db.puestos || []).filter(p => p.estado === 'DISPONIBLE').length;
        const puestosReservados = (db.puestos || []).filter(p => p.estado === 'RESERVADO' || p.estado === 'AUTORIZADO').length;
        const puestosBloqueados = (db.puestos || []).filter(p => p.estado === 'BLOQUEADO').length;

        const reservasActivas = (db.reservas || []).filter(r => r.estado_reserva !== 'CANCELADO' && r.estado_reserva !== 'EXPIRADO').length;
        const pagos = db.pagos_tupa || [];
        const pagosConciliados = pagos.filter(p => p.estado_pago === 'CONCILIADO').length;
        const pagosEnRevision = pagos.filter(p => p.estado_pago === 'PENDIENTE').length;
        const recaudacionTotal = pagos
            .filter(p => p.estado_pago === 'CONCILIADO')
            .reduce((acc, p) => acc + Number(p.monto || 0), 0);
        const totalActas = (db.actas_infraccion || []).length;

        const totalPermisosActivos = (db.matriz_acl_rol || []).filter(m => m.estado_switch === true).length;
        const auditoria = db.auditoria_seguridad || [];
        const totalEventosAuditoria = auditoria.length;
        const eventosRecientes = auditoria.slice(-6).reverse();

        const accesosExitosos = auditoria.filter(ev =>
            String(ev.accion || '').toUpperCase().includes('LOGIN_EXITOSO')
        ).length;
        const intentosFallidos = auditoria.filter(ev => {
            const acc = String(ev.accion || '').toUpperCase();
            return acc.includes('FALLIDO') || acc.includes('ERROR') || acc.includes('DENEGADO');
        }).length;
        const eventosCriticos = auditoria.filter(ev => {
            const acc = String(ev.accion || '').toUpperCase();
            return acc.includes('CRITICO') || acc.includes('BLOQUEO') || acc.includes('DENEGADO') || acc.includes('CREDENCIALES');
        }).length;

        // Serie semanal (Lun..Dom) construida desde registros reales de auditoría, reservas y usuarios
        const diasSemana = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
        const serieSemanal = diasSemana.map((dia) => ({ dia, reservas: 0, registros: 0, operaciones: 0 }));
        const mapDiaIdx = (fechaVal) => {
            const d = fechaVal ? new Date(fechaVal) : new Date();
            if (isNaN(d.getTime())) return 0;
            const jsDay = d.getDay(); // 0=Dom..6=Sab
            return jsDay === 0 ? 6 : jsDay - 1;
        };

        (db.reservas || []).forEach(r => {
            serieSemanal[mapDiaIdx(r.fecha_reserva || r.created_at)].reservas += 1;
        });
        usuarios.forEach(u => {
            serieSemanal[mapDiaIdx(u.fecha_creacion || u.created_at)].registros += 1;
        });
        auditoria.forEach(ev => {
            serieSemanal[mapDiaIdx(ev.fecha_hora)].operaciones += 1;
        });

        const actividadModulos = {
            reservas: (db.reservas || []).length,
            catastro: totalPuestos + totalFerias,
            fiscalizacion: (db.fiscalizaciones || []).length + totalActas,
            cajaTupa: pagos.length,
            actas: totalActas
        };

        return res.json({
            ok: true,
            data: {
                usuarios: {
                    total: totalUsuarios,
                    funcionarios: totalFuncionarios,
                    comerciantes: totalComerciantes,
                    superadmins: totalSuperadmins,
                    administradores: totalAdmins,
                    fiscalizadores: totalFiscalizadores
                },
                catastro: {
                    ferias: totalFerias,
                    puestosTotal: totalPuestos,
                    disponibles: puestosDisponibles,
                    reservados: puestosReservados,
                    bloqueados: puestosBloqueados
                },
                operacion: {
                    feriasActivas: totalFerias,
                    reservasActivas,
                    pagosConciliados,
                    pagosEnRevision,
                    recaudacionTotal: Number(recaudacionTotal.toFixed(2)),
                    actasInfraccion: totalActas
                },
                plataforma: {
                    estadoApi: 'OPERATIVO',
                    motorDatos: process.env.DATABASE_URL ? 'PostgreSQL' : 'Memoria Local + ACL',
                    uptimeSegundos: Math.floor(process.uptime()),
                    erroresRegistrados: intentosFallidos
                },
                seguridad: {
                    permisosActivos: totalPermisosActivos,
                    totalEventosAuditoria,
                    accesosExitosos,
                    intentosFallidos,
                    eventosCriticos
                },
                actividadSemanal: serieSemanal,
                actividadModulos,
                eventosRecientes
            }
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 6.c Directorio Unificado de Usuarios y Servidores (Búsqueda por DNI, Código Institucional o Nombre)
app.get('/api/superadmin/usuarios', requerirPermiso('AUDITORIA_CONSULTAR'), (req, res) => {
    try {
        const q = (req.query.q || '').trim().toLowerCase();
        const rolFiltro = (req.query.rol || 'TODOS').trim().toUpperCase();

        const rolesMap = new Map((db.roles || []).map(r => [r.id_rol, r.nombre_rol || r.nombre || 'USUARIO']));
        let lista = (db.usuarios || []).map(u => {
            const rolNombre = rolesMap.get(u.id_rol) || 'USUARIO';
            const func = (db.funcionarios_perfil || []).find(f => f.id_usuario === u.id_usuario);
            const com = (db.comerciantes || []).find(c => c.id_usuario === u.id_usuario || c.dni === u.identificador);

            let areaOGiro = 'Oficina de Tecnologías de la Información';
            let cargoOTelefono = 'Administrador de Seguridad';
            if (func) {
                areaOGiro = func.area_municipal || 'Municipalidad Provincial de Huamanga';
                cargoOTelefono = func.cargo || 'Servidor Municipal';
            } else if (com) {
                areaOGiro = com.giro_comercial || 'Comercio Ferial';
                cargoOTelefono = com.telefono ? `Tel: ${com.telefono}` : 'Comerciante Empadronado';
            }

            return {
                id_usuario: u.id_usuario,
                identificador: u.identificador,
                tipo_identificador: u.tipo_identificador,
                nombres: u.nombres,
                apellidos: u.apellidos,
                nombre_completo: `${u.nombres || ''} ${u.apellidos || ''}`.trim(),
                email: u.email || '',
                id_rol: u.id_rol,
                rol: rolNombre,
                area_o_giro: areaOGiro,
                cargo_o_telefono: cargoOTelefono,
                activo: u.activo !== false
            };
        });

        if (rolFiltro && rolFiltro !== 'TODOS') {
            lista = lista.filter(u => u.rol === rolFiltro);
        }

        if (q) {
            lista = lista.filter(u =>
                String(u.identificador || '').toLowerCase().includes(q) ||
                String(u.nombre_completo || '').toLowerCase().includes(q) ||
                String(u.area_o_giro || '').toLowerCase().includes(q) ||
                String(u.cargo_o_telefono || '').toLowerCase().includes(q) ||
                String(u.rol || '').toLowerCase().includes(q)
            );
        }

        return res.json({
            ok: true,
            total: lista.length,
            data: lista
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 6.d Editar datos de acceso, perfil o contraseña de cualquier usuario (Superadmin)
app.put('/api/superadmin/usuarios/:id', requerirPermiso('USUARIOS_GESTIONAR'), async (req, res) => {
    try {
        const idUsuario = Number(req.params.id);
        const usuario = (db.usuarios || []).find(u => u.id_usuario === idUsuario);
        if (!usuario) {
            return res.status(404).json({ ok: false, error: 'Usuario no encontrado en el sistema.' });
        }

        const {
            identificador,
            nombres,
            apellidos,
            id_rol,
            activo,
            area_o_giro,
            cargo_o_telefono,
            nueva_password
        } = req.body || {};

        const nuevoIdent = identificador !== undefined ? String(identificador).trim() : usuario.identificador;
        if (!nuevoIdent || nuevoIdent.length < 3 || nuevoIdent.length > 30) {
            return res.status(400).json({ ok: false, error: 'El identificador de acceso debe tener entre 3 y 30 caracteres.' });
        }

        const duplicado = (db.usuarios || []).find(
            u => u.id_usuario !== idUsuario && String(u.identificador).toLowerCase() === nuevoIdent.toLowerCase()
        );
        if (duplicado) {
            return res.status(409).json({ ok: false, error: `El identificador "${nuevoIdent}" ya está asignado a otra cuenta.` });
        }

        if (nueva_password && String(nueva_password).trim().length > 0 && String(nueva_password).trim().length < 6) {
            return res.status(400).json({ ok: false, error: 'La nueva contraseña debe tener al menos 6 caracteres.' });
        }

        const identAnterior = usuario.identificador;
        usuario.identificador = nuevoIdent;
        if (nombres !== undefined && String(nombres).trim()) usuario.nombres = String(nombres).trim();
        if (apellidos !== undefined && String(apellidos).trim()) usuario.apellidos = String(apellidos).trim();

        // Proteger que el propio Superadmin en sesión no se quite su rol ni se desactive a sí mismo
        const esMismoSuperadmin = req.usuario && req.usuario.id_usuario === idUsuario;
        if (id_rol !== undefined && !esMismoSuperadmin) {
            const rolNum = Number(id_rol);
            if ([1, 2, 3, 4].includes(rolNum)) {
                usuario.id_rol = rolNum;
            }
        }
        if (activo !== undefined && !esMismoSuperadmin) {
            usuario.activo = Boolean(activo);
        }

        if (nueva_password && String(nueva_password).trim().length >= 6) {
            usuario.password_hash = await passwordService.hashearPassword(String(nueva_password).trim());
        }

        // Actualizar perfil asociado (funcionario o comerciante)
        const func = (db.funcionarios_perfil || []).find(f => f.id_usuario === idUsuario);
        if (func) {
            if (area_o_giro !== undefined) func.area_municipal = String(area_o_giro).trim();
            if (cargo_o_telefono !== undefined) func.cargo = String(cargo_o_telefono).trim();
        }
        const com = (db.comerciantes || []).find(c => c.id_usuario === idUsuario || c.dni === identAnterior);
        if (com) {
            if (/^\d{8}$/.test(nuevoIdent)) com.dni = nuevoIdent;
            if (usuario.nombres) com.nombres = usuario.nombres;
            if (usuario.apellidos) com.apellidos = usuario.apellidos;
            if (area_o_giro !== undefined) com.giro_comercial = String(area_o_giro).trim();
            if (cargo_o_telefono !== undefined) {
                com.telefono = String(cargo_o_telefono).replace(/^Tel:\s*/i, '').trim();
            }
        }

        const rolesMap = new Map((db.roles || []).map(r => [r.id_rol, r.nombre_rol || r.nombre || 'USUARIO']));
        const rolNombre = rolesMap.get(usuario.id_rol) || 'USUARIO';

        auditoriaService.registrarEvento({
            usuario: req.usuario ? req.usuario.identificador : 'superadmin',
            modulo: 'SEGURIDAD',
            accion: 'USUARIO_CREDENCIALES_ACTUALIZADAS',
            detalle: `Actualizó cuenta #${idUsuario} (${identAnterior} -> ${usuario.identificador}, rol ${rolNombre}${nueva_password ? ', contraseña restablecida' : ''}).`
        });

        return res.json({
            ok: true,
            mensaje: 'Datos de acceso actualizados correctamente.',
            data: {
                id_usuario: usuario.id_usuario,
                identificador: usuario.identificador,
                nombres: usuario.nombres,
                apellidos: usuario.apellidos,
                nombre_completo: `${usuario.nombres || ''} ${usuario.apellidos || ''}`.trim(),
                rol: rolNombre,
                id_rol: usuario.id_rol,
                activo: usuario.activo !== false
            }
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 7. Endpoint informativo de salud del sistema
app.get('/api/salud', (req, res) => {
    return res.json({
        estado: 'ACTIVO',
        proyecto: 'FeriaSegura Ayacucho Huamanga (FSAH)',
        historia: 'FSAH-4',
        arquitectura: 'Node.js + Express + ACL Relacional Dinámica',
        timestamp: new Date()
    });
});

// 7.b Documentación viva OpenAPI 3.0 y Swagger UI (/api/openapi.json y /api-docs)
app.get('/api/openapi.json', (req, res) => {
    return res.sendFile(path.join(__dirname, 'docs', 'openapi.json'));
});

// 7.c Libro de Reclamaciones Digital (D.S. N° 007-2020-PCM) con trazabilidad en Auditoría
app.post('/api/reclamos', (req, res) => {
    try {
        if (!db.reclamos) db.reclamos = [];
        const {
            dni,
            nombre_completo,
            contacto,
            tipo = 'RECLAMO',
            modulo_afectado = 'ATENCION_FERIAL',
            detalle
        } = req.body || {};

        const dniLimpio = String(dni || '').trim();
        const nombreLimpio = String(nombre_completo || '').trim();
        const contactoLimpio = String(contacto || '').trim();
        const detalleLimpio = String(detalle || '').trim();
        const tipoLimpio = String(tipo || 'RECLAMO').toUpperCase() === 'QUEJA' ? 'QUEJA' : 'RECLAMO';

        if (!/^\d{8}$/.test(dniLimpio)) {
            return res.status(400).json({ ok: false, error: 'Ingrese un DNI válido de 8 dígitos numéricos.' });
        }
        if (nombreLimpio.length < 3) {
            return res.status(400).json({ ok: false, error: 'Ingrese sus nombres y apellidos completos.' });
        }
        if (!/^9\d{8}$/.test(contactoLimpio)) {
            return res.status(400).json({ ok: false, error: 'Ingrese un número de celular válido de Perú (9 dígitos empezando con 9).' });
        }
        if (detalleLimpio.length < 10) {
            return res.status(400).json({ ok: false, error: 'Describa su reclamo o queja con al menos 10 caracteres.' });
        }

        const idReclamo = db.reclamos.length + 1;
        const codigoReclamo = `LR-2026-${String(idReclamo).padStart(4, '0')}`;
        const nuevo = {
            id_reclamo: idReclamo,
            codigo_reclamo: codigoReclamo,
            dni: dniLimpio,
            nombre_completo: nombreLimpio,
            contacto: contactoLimpio || '-',
            tipo: tipoLimpio,
            modulo_afectado: String(modulo_afectado || 'ATENCION_FERIAL').trim(),
            detalle: detalleLimpio,
            estado: 'PENDIENTE',
            respuesta_municipal: '',
            atendido_por: null,
            fecha_registro: new Date().toISOString(),
            fecha_respuesta: null
        };

        db.reclamos.push(nuevo);

        auditoriaService.registrarEvento({
            usuario: dniLimpio,
            modulo: 'RECLAMOS',
            accion: 'RECLAMO_REGISTRADO',
            detalle: `Hoja ${codigoReclamo} (${tipoLimpio} — ${nuevo.modulo_afectado}) registrada por ${nombreLimpio} (DNI ${dniLimpio}).`
        });

        return res.status(201).json({
            ok: true,
            mensaje: `Hoja de Reclamación ${codigoReclamo} registrada correctamente.`,
            data: nuevo
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

app.get('/api/reclamos', requerirAutenticacion(), (req, res) => {
    try {
        const lista = (db.reclamos || []).slice().reverse();
        const u = req.usuario || {};
        const rolStr = String(u.rol || u.nombre_rol || '').toUpperCase();
        const esGestor = u.id_rol === 1 || u.id_rol === 2 || rolStr === 'SUPERADMIN' || rolStr === 'ADMIN_MUNICIPAL';
        const ident = String(u.identificador || '').trim();

        if (esGestor) {
            return res.json({ ok: true, total: lista.length, data: lista });
        }

        const propios = lista.filter(r => r.dni === ident);
        return res.json({ ok: true, total: propios.length, data: propios });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

app.put('/api/reclamos/:id/responder', requerirAutenticacion(), (req, res) => {
    try {
        const u = req.usuario || {};
        const rolStr = String(u.rol || u.nombre_rol || '').toUpperCase();
        const esGestor = u.id_rol === 1 || u.id_rol === 2 || rolStr === 'SUPERADMIN' || rolStr === 'ADMIN_MUNICIPAL';
        if (!esGestor) {
            return res.status(403).json({ ok: false, error: 'Solo Superadmin o Administrador Municipal pueden responder hojas de reclamación.' });
        }

        const idReclamo = Number(req.params.id);
        const reclamo = (db.reclamos || []).find(r => r.id_reclamo === idReclamo);
        if (!reclamo) {
            return res.status(404).json({ ok: false, error: 'Hoja de reclamación no encontrada.' });
        }

        const respuesta = String((req.body && req.body.respuesta_municipal) || '').trim();
        if (respuesta.length < 5) {
            return res.status(400).json({ ok: false, error: 'Ingrese una respuesta municipal formal (mínimo 5 caracteres).' });
        }

        reclamo.respuesta_municipal = respuesta;
        reclamo.estado = 'ATENDIDO';
        reclamo.atendido_por = req.usuario.identificador;
        reclamo.fecha_respuesta = new Date().toISOString();

        auditoriaService.registrarEvento({
            usuario: req.usuario.identificador,
            modulo: 'RECLAMOS',
            accion: 'RECLAMO_ATENDIDO',
            detalle: `Hoja ${reclamo.codigo_reclamo} (DNI ${reclamo.dni}) atendida por ${req.usuario.identificador}.`
        });

        return res.json({
            ok: true,
            mensaje: `Hoja ${reclamo.codigo_reclamo} marcada como ATENDIDA.`,
            data: reclamo
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

app.get('/api-docs', (req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>API Docs (OpenAPI 3.0) — FeriaSegura Huamanga</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css">
  <style>
    body { margin: 0; background: #F8FAFC; }
    .topbar { background: #0B315E !important; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = function () {
      SwaggerUIBundle({
        url: '/api/openapi.json',
        dom_id: '#swagger-ui',
        deepLinking: true,
        presets: [SwaggerUIBundle.presets.apis]
      });
    };
  </script>
</body>
</html>`);
});

// Helper: Resolver de forma estricta y aislada el id_comerciante único de cada ciudadano autenticado (soporta miles de usuarios sin colisión)
function resolverIdComercianteAutenticado(usuario) {
    if (!usuario) return null;
    if (!db.comerciantes) db.comerciantes = [];

    const ident = usuario.identificador ? String(usuario.identificador).trim() : '';

    // 1. Búsqueda prioritaria por DNI exacto (clave natural única de ciudadano)
    if (/^\d{8}$/.test(ident)) {
        const porDni = db.comerciantes.find(c => c.dni === ident);
        if (porDni) return porDni.id_comerciante;
    }

    // 2. Búsqueda por id_comerciante embebido en token validando que no pertenezca a otro DNI
    if (usuario.id_comerciante) {
        const porId = db.comerciantes.find(c => c.id_comerciante === usuario.id_comerciante);
        if (porId && (!/^\d{8}$/.test(ident) || porId.dni === ident)) {
            return porId.id_comerciante;
        }
    }

    // 3. Búsqueda por id_usuario cuando coincide sin conflicto de DNI
    if (usuario.id_usuario) {
        const porUsuario = db.comerciantes.find(
            c => c.id_usuario === usuario.id_usuario && (!/^\d{8}$/.test(ident) || c.dni === ident)
        );
        if (porUsuario) return porUsuario.id_comerciante;
    }

    // 4. Si es un ciudadano autenticado (p.ej. tras reinicio del servidor) o SUPERADMIN operando reservas, crear ficha aislada propia
    if (usuario.id_rol === 4 || usuario.id_rol === 1 || /^\d{8}$/.test(ident)) {
        const nuevoId = Math.max(1000, ...db.comerciantes.map(c => c.id_comerciante || 0)) + 1;
        const uDb = (db.usuarios || []).find(u => u.identificador === ident || u.id_usuario === usuario.id_usuario);
        const dniSeguro = /^\d{8}$/.test(ident) ? ident : String(90000000 + (usuario.id_usuario || 1)).slice(0, 8);

        db.comerciantes.push({
            id_comerciante: nuevoId,
            id_usuario: usuario.id_usuario,
            dni: dniSeguro,
            nombres: uDb ? uDb.nombres : (usuario.nombres || 'Ciudadano'),
            apellidos: uDb ? uDb.apellidos : (usuario.apellidos || 'Empadronado'),
            telefono: '-',
            direccion: 'Huamanga',
            giro_comercial: 'ARTESANIAS',
            condicion_sisfoh: 'NO_EVALUADO',
            estado_registro: 'ACTIVO'
        });
        return nuevoId;
    }

    return null;
}

// 8. HISTORIA FSAH-7: RESERVAS CONCURRENTES Y ANTI-ACAPARAMIENTO (Erik Ayala)
// Ruta protegida por la Matriz Dinámica ACL (Clave: PUESTO_POSTULAR)
app.post('/api/reservas', sensitiveWriteLimiter, requerirPermiso('PUESTO_POSTULAR'), async (req, res) => {
    try {
        let { id_puesto, id_comerciante, artefactos } = req.body;

        // Si no se envía id_comerciante, asociarlo al usuario autenticado
        if (!id_comerciante && req.usuario) {
            id_comerciante = resolverIdComercianteAutenticado(req.usuario);
        }

        const resultado = await reservaService.reservarPuesto(id_puesto, id_comerciante);

        // Ejecutar SP transaccional real en SQL Server: operaciones.sp_registrar_reserva_puesto
        try {
            const { sql, getPool } = require('./src/config/sqlServerPool');
            const pool = await getPool();
            const puestoMem = (db.puestos || []).find(p => Number(p.id_puesto) === Number(id_puesto));
            const identUsuario = req.usuario ? String(req.usuario.identificador) : '45871234';

            // 1. Asegurar ficha en operaciones.comerciantes para el usuario autenticado
            let comRes = await pool.request()
                .input('ident', sql.VarChar(30), identUsuario)
                .query(`
                    SELECT c.id_comerciante
                    FROM operaciones.comerciantes c
                    INNER JOIN seguridad.usuarios u ON u.id_usuario = c.id_usuario
                    WHERE u.identificador = @ident
                `);
            let idComSql = comRes.recordset[0]?.id_comerciante;
            if (!idComSql) {
                const uSql = await pool.request()
                    .input('ident', sql.VarChar(30), identUsuario)
                    .query('SELECT TOP 1 id_usuario, identificador FROM seguridad.usuarios WHERE identificador = @ident');
                const idUsrSql = uSql.recordset[0]?.id_usuario || 4;
                const dniVal = /^\d{8}$/.test(identUsuario) ? identUsuario : String(10000000 + idUsrSql).slice(0, 8);
                const insCom = await pool.request()
                    .input('id_usuario', sql.Int, idUsrSql)
                    .input('dni', sql.Char(8), dniVal)
                    .query(`
                        IF EXISTS (SELECT 1 FROM operaciones.comerciantes WHERE id_usuario = @id_usuario)
                            SELECT id_comerciante FROM operaciones.comerciantes WHERE id_usuario = @id_usuario
                        ELSE
                            INSERT INTO operaciones.comerciantes (id_usuario, dni, telefono, direccion, giro_comercial)
                            OUTPUT INSERTED.id_comerciante
                            VALUES (@id_usuario, @dni, '966000000', 'Ayacucho - Huamanga', 'ARTESANIAS')
                    `);
                idComSql = insCom.recordset[0]?.id_comerciante;
            }

            // 2. Resolver id_puesto real en catastro.puestos (por codigo_puesto o id_puesto)
            let idPuestoSql = Number(id_puesto);
            if (puestoMem && puestoMem.codigo_puesto) {
                const pSql = await pool.request()
                    .input('cod', sql.VarChar(20), puestoMem.codigo_puesto)
                    .query('SELECT TOP 1 id_puesto FROM catastro.puestos WHERE codigo_puesto = @cod');
                if (pSql.recordset[0]) idPuestoSql = pSql.recordset[0].id_puesto;
            }

            // 3. Ejecutar el Procedimiento Almacenado 1 en SQL Server
            if (idComSql && idPuestoSql) {
                const spRes = await pool.request()
                    .input('id_comerciante', sql.Int, idComSql)
                    .input('id_puesto', sql.Int, idPuestoSql)
                    .output('id_reserva_out', sql.Int)
                    .execute('operaciones.sp_registrar_reserva_puesto');
                if (spRes.output && spRes.output.id_reserva_out) {
                    resultado.id_reserva_sql = spRes.output.id_reserva_out;
                    const resMem = (db.reservas || []).find(r => Number(r.id_puesto) === Number(id_puesto) && r.estado_reserva === 'PENDIENTE_PAGO');
                    if (resMem) resMem.id_reserva_sql = spRes.output.id_reserva_out;
                }
            }
        } catch (errSqlRes) {
            console.warn('[SQLServer SP Reserva] Aviso:', errSqlRes.message);
        }

        // Si el comerciante declaró artefactos eléctricos al postular (HU-05 / FSAH-8)
        if (artefactos && Array.isArray(artefactos) && artefactos.length > 0) {
            try {
                const miRes = await reservaService.obtenerMiReserva(id_comerciante);
                if (miRes) {
                    const declaracionElec = controlElectricoService.declararCargaElectrica(miRes.id_reserva, artefactos);
                    resultado.carga_electrica = declaracionElec;
                }
            } catch (errElec) {
                // Si la carga eléctrica sobrepasa los 15 kW según Defensa Civil, cancelar la reserva atómicamente
                await reservaService.cancelarReserva(id_comerciante);
                throw errElec;
            }
        }

        return res.status(201).json(resultado);
    } catch (error) {
        // Si tiene una sanción o acta pendiente de pago de otra feria
        if (error.codigo === 'SANCION_PENDIENTE_PAGO') {
            return res.status(403).json({ ok: false, error: error.message, codigo: 'SANCION_PENDIENTE_PAGO' });
        }
        // Si viola la capacidad eléctrica máxima de Defensa Civil (Criterio 2 HU-05)
        if (error.codigo === 'SOBRECARGA_ELECTRICA_DEFENSA_CIVIL') {
            return res.status(422).json({
                ok: false,
                error: error.message,
                codigo: error.codigo,
                limite_kw: error.limite_kw,
                actual_sector_kw: error.actual_sector_kw,
                solicitada_kw: error.solicitada_kw,
                excedente_kw: error.excedente_kw
            });
        }
        // Si el puesto ya fue tomado concurrentemente milisegundos antes o no está disponible
        if (error.message.includes('acaba de ser tomado') || error.message.includes('no está disponible') || error.message.includes('BLOQUEADO')) {
            return res.status(409).json({ ok: false, error: error.message, codigo: 'CONFLICTO_CONCURRENCIA' });
        }
        // Si el puesto no existe
        if (error.message.includes('no encontrado')) {
            return res.status(404).json({ ok: false, error: error.message, codigo: 'RECURSO_NO_ENCONTRADO' });
        }
        // Si viola la regla anti-acaparamiento (1 puesto por DNI) o parámetros inválidos
        if (error.message.includes('Límite alcanzado') || error.message.includes('requerido') || error.message.includes('inválido')) {
            return res.status(400).json({ ok: false, error: error.message, codigo: 'LIMITE_PUESTO_EXCEDIDO' });
        }
        const safeMsg = process.env.NODE_ENV === 'production' ? 'Error interno al procesar la reserva.' : error.message;
        return res.status(500).json({ ok: false, error: safeMsg });
    }
});

// 8.b Consultar si el comerciante actual tiene una reserva activa
app.get('/api/reservas/mi-reserva', requerirPermiso('PUESTO_POSTULAR'), async (req, res) => {
    try {
        verificarExpiracionConCooldown(req.ip);

        const id_comerciante = resolverIdComercianteAutenticado(req.usuario);
        const reserva = await reservaService.obtenerMiReserva(id_comerciante);
        if (reserva) {
            const puestoObj = (db.puestos || []).find(p => p.id_puesto === reserva.id_puesto);
            if (puestoObj) {
                reserva.codigo_puesto = puestoObj.codigo_puesto;
                reserva.precio_tupa = puestoObj.precio_tupa;
            }
            reserva.pago_tupa = pagoService.obtenerPagoPorReserva(reserva.id_reserva);

            const artefactos = (db.reserva_artefactos || []).filter(ra => ra.id_reserva === reserva.id_reserva);
            reserva.artefactos = artefactos.map(ra => {
                const cat = (db.artefactos_catalogo || []).find(a => a.id_artefacto === ra.id_artefacto);
                return {
                    ...ra,
                    nombre_equipo: cat ? cat.nombre_equipo : 'Artefacto Eléctrico',
                    potencia_nominal_w: cat ? cat.potencia_nominal_w : 0
                };
            });
            reserva.total_potencia_w = reserva.total_potencia_w || 0;
            reserva.total_potencia_kw = Number((reserva.total_potencia_w / 1000).toFixed(2));
        }
        return res.json({ ok: true, data: reserva });
    } catch (error) {
        return res.status(500).json({ ok: false, error: error.message });
    }
});

// 8.c Cancelar / liberar reserva activa para permitir postular a otro puesto (solo permitido antes de enviar pago a revisión o autorizar)
app.delete('/api/reservas/mi-reserva', requerirPermiso('PUESTO_POSTULAR'), async (req, res) => {
    try {
        const id_comerciante = resolverIdComercianteAutenticado(req.usuario);
        const reservaActual = await reservaService.obtenerMiReserva(id_comerciante);
        if (reservaActual && ['PAGO_EN_REVISION', 'AUTORIZADO', 'AUTORIZADA'].includes(reservaActual.estado_reserva)) {
            return res.status(400).json({
                ok: false,
                error: 'No es posible cancelar la reserva porque su comprobante TUPA ya se encuentra en revisión municipal o autorizado.'
            });
        }
        const resultado = await reservaService.cancelarReserva(id_comerciante);

        // Actualizar estado en SQL Server para disparar automáticamente el Trigger 1 (trg_liberar_puesto_reserva_cancelada)
        try {
            const { sql, getPool } = require('./src/config/sqlServerPool');
            const pool = await getPool();
            const identUsuario = req.usuario ? String(req.usuario.identificador) : '45871234';
            await pool.request()
                .input('ident', sql.VarChar(30), identUsuario)
                .query(`
                    UPDATE r
                    SET r.estado_reserva = 'CANCELADA'
                    FROM operaciones.reservas r
                    INNER JOIN operaciones.comerciantes c ON c.id_comerciante = r.id_comerciante
                    INNER JOIN seguridad.usuarios u ON u.id_usuario = c.id_usuario
                    WHERE u.identificador = @ident
                      AND r.estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION')
                `);
        } catch (errSqlCan) {
            console.warn('[SQLServer Trigger Cancelar] Aviso:', errSqlCan.message);
        }

        return res.json(resultado);
    } catch (error) {
        return res.status(400).json({ ok: false, error: error.message });
    }
});

// Endpoint de consulta de puestos para el selector y grilla del comerciante
app.get('/api/puestos', (req, res) => {
    try {
        verificarExpiracionConCooldown(req.ip);
        return res.json({ ok: true, data: db.puestos || [] });
    } catch (error) {
        return res.status(500).json({ ok: false, error: error.message });
    }
});

// ============================================================================
// HISTORIA HU-05 / FSAH-8: CONTROL DE SOBRECARGA ELÉCTRICA (Erik Ayala)
// Tope estricto de 15.00 kW por sector según normas de Defensa Civil / CENEPRED
// ============================================================================

// 8.d Catálogo oficial de artefactos eléctricos permitidos
app.get('/api/electricidad/catalogo', (req, res) => {
    try {
        const catalogo = controlElectricoService.listarCatalogoArtefactos();
        return res.json({ ok: true, data: catalogo });
    } catch (error) {
        return res.status(500).json({ ok: false, error: error.message });
    }
});

// 8.e Métricas de carga eléctrica acumulada por sector
app.get('/api/electricidad/sector/:id_sector', (req, res) => {
    try {
        const carga = controlElectricoService.obtenerCargaSector(req.params.id_sector);
        return res.json({ ok: true, data: carga });
    } catch (error) {
        return res.status(404).json({ ok: false, error: error.message });
    }
});

// 8.f Declarar artefactos eléctricos con validación de 15 kW (Criterios 1 y 2 de HU-05)
app.post('/api/electricidad/declarar', requerirPermiso('CARGA_ELECTRICA_DECLARAR'), (req, res) => {
    try {
        let { id_reserva, artefactos } = req.body;

        // Si no se envía id_reserva, buscar la reserva activa del comerciante autenticado
        if (!id_reserva && req.usuario) {
            const idComerciante = resolverIdComercianteAutenticado(req.usuario);
            if (idComerciante) {
                const resActiva = (db.reservas || []).find(r => 
                    r.id_comerciante === idComerciante && 
                    ['PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA', 'AUTORIZADO'].includes(r.estado_reserva)
                );
                if (resActiva) id_reserva = resActiva.id_reserva;
            }
        }

        if (!id_reserva) {
            return res.status(400).json({
                ok: false,
                error: 'No se especificó la reserva y el usuario no cuenta con una reserva activa.'
            });
        }

        const idReservaNum = parseInt(id_reserva, 10);
        const reservaObjetivo = (db.reservas || []).find(r => Number(r.id_reserva) === idReservaNum);
        if (!reservaObjetivo) {
            return res.status(404).json({
                ok: false,
                error: 'Reserva no encontrada.'
            });
        }

        const esGestorMunicipal =
            aclService.verificarPermiso(req.usuario.id_rol, 'ACL_GESTIONAR_MATRIZ') ||
            aclService.verificarPermiso(req.usuario.id_rol, 'FERIAS_CONFIGURAR');
        const idComercianteUsuario = resolverIdComercianteAutenticado(req.usuario);
        if (!esGestorMunicipal && Number(reservaObjetivo.id_comerciante) !== Number(idComercianteUsuario)) {
            db.auditoria_seguridad.push({
                id_auditoria: db.auditoria_seguridad.length + 1,
                usuario_responsable: req.usuario.identificador,
                accion: 'ACCESO_DENEGADO_IDOR',
                detalle: `Intento indebido de declarar carga eléctrica sobre reserva ${idReservaNum} de otro comerciante.`,
                ip_origen: req.ip || '127.0.0.1',
                fecha_hora: new Date()
            });
            return res.status(403).json({
                ok: false,
                error: 'No tiene autorización para declarar artefactos eléctricos en la reserva de otro comerciante.'
            });
        }

        const resultado = controlElectricoService.declararCargaElectrica(idReservaNum, artefactos || []);
        return res.json({
            ok: true,
            mensaje: resultado.mensaje,
            data: resultado
        });
    } catch (error) {
        if (error.codigo === 'SOBRECARGA_ELECTRICA_DEFENSA_CIVIL') {
            return res.status(422).json({
                ok: false,
                error: error.message,
                codigo: error.codigo,
                limite_kw: error.limite_kw,
                actual_sector_kw: error.actual_sector_kw,
                solicitada_kw: error.solicitada_kw,
                excedente_kw: error.excedente_kw
            });
        }
        return res.status(400).json({ ok: false, error: error.message });
    }
});

// HISTORIA FSAH-10: EMISIÓN DE FICHA MUNICIPAL OFICIAL CON QR FIRMADO EN PDF
// Autor: Aldo Marcos Yanasupo Esquivel (Product Owner / Dev 1)
// Criterio 1: Descarga de documento PDF oficial con membrete municipal y QR firmado (HMAC-SHA256)
// Criterio 2: Denegación estricta con mensaje oficial si el pago no está AUTORIZADO
// ============================================================================

function construirDatosCredencial(reserva) {
    const comerciante = (db.comerciantes || []).find(c => c.id_comerciante === reserva.id_comerciante);
    const usuario = comerciante ? (db.usuarios || []).find(u => u.id_usuario === comerciante.id_usuario) : null;
    const puesto = (db.puestos || []).find(p => p.id_puesto === reserva.id_puesto);
    const sector = puesto ? (db.sectores || []).find(s => s.id_sector === puesto.id_sector) : null;
    const feria = sector ? (db.ferias || []).find(f => f.id_feria === sector.id_feria) : (db.ferias && db.ferias[0] ? db.ferias[0] : null);

    const titular = usuario ? `${usuario.nombres} ${usuario.apellidos}` : 'Comerciante Empadronado';
    const dni = comerciante ? comerciante.dni : (usuario ? usuario.identificador : '45871234');
    const codigo_puesto = puesto ? puesto.codigo_puesto : `P-${reserva.id_puesto}`;
    const nombre_feria = feria ? feria.nombre : 'Feria Municipal Huamanga Segura 2026';
    const ordenanza = feria ? feria.ordenanza_municipal : 'OM-045-2026-MPH';
    const giro = comerciante ? (comerciante.giro_comercial || 'General') : (feria ? feria.giro_comercial : 'Artesanías y Escultura');
    const ubicacion = (feria && feria.calle_referencial) ? feria.calle_referencial : (sector ? sector.nombre_sector : 'Vía Pública Reglamentaria');

    return {
        id_reserva: reserva.id_reserva,
        id_puesto: reserva.id_puesto,
        codigo_puesto,
        id_feria: feria ? feria.id_feria : 1,
        feria: nombre_feria,
        ordenanza,
        titular,
        dni,
        giro_comercial: giro,
        ubicacion_calle: ubicacion,
        fecha_inicio: feria ? feria.fecha_inicio : '2026-11-23',
        fecha_fin: feria ? feria.fecha_fin : '2026-12-08',
        nro_operacion_tupa: reserva.nro_operacion_tupa || `TUPA-2026-00${reserva.id_reserva}`,
        estado: reserva.estado_reserva || reserva.estado,
        estado_reserva: reserva.estado_reserva || reserva.estado
    };
}

// Descargar credencial oficial en PDF por ID de reserva (requiere sesión y pertenencia o rol autorizado)
app.get('/api/reservas/:id/credencial.pdf', requerirAutenticacion(), async (req, res) => {
    try {
        const idReserva = parseInt(req.params.id, 10);
        if (!Number.isInteger(idReserva) || idReserva <= 0) {
            return res.status(400).json({ ok: false, error: 'Identificador de reserva inválido.' });
        }

        const reserva = (db.reservas || []).find(r => Number(r.id_reserva) === idReserva);

        if (!reserva) {
            return res.status(404).json({ ok: false, error: 'Reserva no encontrada en el sistema.' });
        }

        const idComercianteAuth = resolverIdComercianteAutenticado(req.usuario);
        const esPropietario = idComercianteAuth && Number(reserva.id_comerciante) === Number(idComercianteAuth);
        const esPersonalAutorizado =
            aclService.verificarPermiso(req.usuario.id_rol, 'PAGOS_VALIDAR') ||
            aclService.verificarPermiso(req.usuario.id_rol, 'AUDITORIA_CONSULTAR') ||
            aclService.verificarPermiso(req.usuario.id_rol, 'QR_ESCANEAR_MOVIL') ||
            aclService.verificarPermiso(req.usuario.id_rol, 'FERIAS_CONFIGURAR') ||
            aclService.verificarPermiso(req.usuario.id_rol, 'ACL_GESTIONAR_MATRIZ');

        if (!esPropietario && !esPersonalAutorizado) {
            db.auditoria_seguridad.push({
                id_auditoria: db.auditoria_seguridad.length + 1,
                usuario_responsable: req.usuario.identificador,
                accion: 'ACCESO_DENEGADO_IDOR',
                detalle: `Intento de descarga no autorizada de credencial PDF para reserva ${idReserva}.`,
                ip_origen: req.ip || '127.0.0.1',
                fecha_hora: new Date()
            });
            return res.status(403).json({
                ok: false,
                error: 'No tiene autorización para descargar la credencial de otro comerciante.'
            });
        }

        const estado = reserva.estado_reserva || reserva.estado;

        // Criterio 2: Validación estricta de estado AUTORIZADO
        if (estado !== 'AUTORIZADO' && estado !== 'AUTORIZADA') {
            return res.status(403).json({
                ok: false,
                error: credencialService.MENSAJE_PAGO_REQUERIDO
            });
        }

        // Criterio 1: Generar documento PDF oficial con QR firmado
        const datos = construirDatosCredencial(reserva);
        const pdfBuffer = await credencialService.generarCredencialPDF(datos);

        auditoriaService.registrarEvento({
            usuario_responsable: datos.titular,
            modulo: 'QR',
            accion: 'CREDENCIAL_DESCARGADA',
            detalle: `Descarga de credencial oficial en PDF para puesto ${datos.codigo_puesto} (FSAH-10).`
        });

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="Ficha_Municipal_Puesto_${datos.codigo_puesto}.pdf"`);
        return res.send(pdfBuffer);
    } catch (err) {
        if (err.message === credencialService.MENSAJE_PAGO_REQUERIDO) {
            return res.status(403).json({ ok: false, error: err.message });
        }
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// Descargar credencial activa en PDF del comerciante autenticado (solo cabecera Bearer)
app.get('/api/reservas/mi-credencial/pdf', requerirAutenticacion(), async (req, res) => {
    try {
        const id_comerciante = resolverIdComercianteAutenticado(req.usuario);
        if (!id_comerciante) {
            return res.status(401).json({ ok: false, error: 'Debe iniciar sesión con una cuenta de comerciante válida para descargar su credencial.' });
        }

        const reserva = (db.reservas || []).find(r =>
            r.id_comerciante === id_comerciante &&
            ['PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADO', 'AUTORIZADA'].includes(r.estado_reserva)
        );

        if (!reserva) {
            return res.status(404).json({ ok: false, error: 'No cuenta con ninguna postulación o reserva activa.' });
        }

        const estado = reserva.estado_reserva || reserva.estado;

        // Criterio 2: Si está en RESERVADO, PENDIENTE_PAGO o PAGO_EN_REVISION -> HTTP 403
        if (estado !== 'AUTORIZADO' && estado !== 'AUTORIZADA') {
            return res.status(403).json({
                ok: false,
                error: credencialService.MENSAJE_PAGO_REQUERIDO
            });
        }

        // Criterio 1: Emisión exitosa de Ficha Oficial
        const datos = construirDatosCredencial(reserva);
        const pdfBuffer = await credencialService.generarCredencialPDF(datos);

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="Ficha_Municipal_Puesto_${datos.codigo_puesto}.pdf"`);
        return res.send(pdfBuffer);
    } catch (err) {
        if (err.message === credencialService.MENSAJE_PAGO_REQUERIDO) {
            return res.status(403).json({ ok: false, error: err.message });
        }
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// Endpoint de verificación criptográfica de QR (compatibilidad FSAH-10)
app.post('/api/credenciales/verificar-qr', sensitiveWriteLimiter, (req, res) => {
    try {
        const { qrData } = req.body;
        if (!qrData) {
            return res.status(400).json({ ok: false, error: 'Falta la información del código QR a verificar.' });
        }

        const esValido = credencialService.verificarFirmaQR(qrData);
        return res.json({
            ok: true,
            valido: esValido,
            datos: esValido ? qrData : null,
            mensaje: esValido
                ? 'Firma digital válida: Credencial oficial legítima emitida por la Municipalidad Provincial de Huamanga.'
                : 'ALERTA DE SEGURIDAD: Firma digital inválida o credencial adulterada.'
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// ============================================================================
// HISTORIA FSAH-11: MÓDULO MÓVIL DE FISCALIZACIÓN EN CAMPO CON LECTOR QR
// Responsable: Jhover Erickson Vasquez Quispe
// ============================================================================

// Endpoint oficial de inspección móvil con verificación criptográfica y de base de datos
app.post('/api/fiscalizacion/verificar-qr', requerirPermiso('QR_ESCANEAR_MOVIL'), async (req, res) => {
    try {
        const resultado = await fiscalizacionService.verificarAutorizacionQR(req.body, {
            usuario: req.usuario,
            ipOrigen: req.ip || req.socket?.remoteAddress || '127.0.0.1'
        });

        return res.json(resultado);
    } catch (err) {
        return res.status(500).json({
            ok: false,
            valido: false,
            autorizado: false,
            estado: 'ERROR_INTERNO',
            mensaje: fiscalizacionService.MENSAJE_NO_AUTORIZADO,
            error: err.message
        });
    }
});

// Bitácora de inspecciones realizadas en campo por el fiscalizador
app.get('/api/fiscalizacion/historial', requerirPermiso('QR_ESCANEAR_MOVIL'), (req, res) => {
    try {
        const usuarioId = req.usuario ? req.usuario.identificador : null;
        const esSuperadmin = Boolean(req.usuario && req.usuario.id_rol === 1);
        const historial = (db.auditoria_seguridad || [])
            .filter(e => e.modulo === 'FISCALIZACION' && (!usuarioId || esSuperadmin || e.usuario_responsable === usuarioId))
            .slice(-20)
            .reverse();

        return res.json({ ok: true, data: historial });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// ============================================================================
// HISTORIA FSAH-5: CATASTRO DE VÍAS, SECTORES Y PUESTOS (Edson Huaman)
// Delimitación reglamentaria de vías, ferias, sectores y puestos 2.00 x 2.00 m
// ============================================================================

// 9. Crear feria municipal autorizada por ordenanza
app.post('/api/catastro/ferias', requerirPermiso('FERIAS_CONFIGURAR'), (req, res) => {
    try {
        const nuevaFeria = catastroService.crearFeria(req.body);
        return res.status(201).json({
            ok: true,
            mensaje: `Feria '${nuevaFeria.nombre}' registrada formalmente bajo ${nuevaFeria.ordenanza_municipal}.`,
            data: nuevaFeria
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

app.put('/api/catastro/ferias/:id', requerirPermiso('FERIAS_CONFIGURAR'), (req, res) => {
    try {
        const feriaActualizada = catastroService.actualizarFeria(req.params.id, req.body);
        return res.json({
            ok: true,
            mensaje: `Feria '${feriaActualizada.nombre}' actualizada exitosamente.`,
            data: feriaActualizada
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

app.delete('/api/catastro/ferias/:id', requerirPermiso('FERIAS_CONFIGURAR'), (req, res) => {
    try {
        const resultado = catastroService.eliminarFeria(req.params.id);
        return res.json({
            ok: true,
            mensaje: resultado.mensaje
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

app.post('/api/catastro/ferias/:id/plano', requerirPermiso('FERIAS_CONFIGURAR'), (req, res) => {
    try {
        const usuario = req.usuario ? req.usuario.identificador : 'ADMIN_MUNICIPAL';
        const resultado = catastroService.guardarPlanoFeria(req.params.id, req.body, usuario);
        return res.json({
            ok: true,
            mensaje: resultado.mensaje,
            data: resultado
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

app.get('/api/catastro/ferias', async (req, res) => {
    try {
        verificarExpiracionConCooldown(req.ip);
        const soloPublicadas = req.query.solo_publicadas === 'true' || (req.usuario && req.usuario.id_rol === 4);
        const enMemoria = catastroService.listarFerias(soloPublicadas);
        if (enMemoria.length > 0) {
            return res.json({ ok: true, data: enMemoria });
        }
        const { getPool } = require('./src/config/sqlServerPool');
        const pool = await getPool();
        const sqlRes = await pool.request().query(`
            SELECT f.id_feria, f.nombre, f.ordenanza_municipal, f.fecha_inicio, f.fecha_fin, f.activa,
                   COUNT(p.id_puesto) AS total_puestos,
                   SUM(CASE WHEN p.estado = 'DISPONIBLE' THEN 1 ELSE 0 END) AS puestos_disponibles
            FROM catastro.ferias f
            LEFT JOIN catastro.sectores s ON s.id_feria = f.id_feria
            LEFT JOIN catastro.puestos p  ON p.id_sector = s.id_sector
            GROUP BY f.id_feria, f.nombre, f.ordenanza_municipal, f.fecha_inicio, f.fecha_fin, f.activa
            ORDER BY f.id_feria
        `);
        const feriasSql = (sqlRes.recordset || []).map(f => ({
            ...f,
            publicada: Boolean(f.activa),
            ubicacion_calle: 'Av. Mariscal Cáceres / Jr. 28 de Julio',
            giro_comercial: 'ARTESANIAS / GASTRONOMIA / TEXTILES',
            trazado_linea: [],
            lineas: []
        }));
        return res.json({ ok: true, data: feriasSql });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 9.b Obtener datos y plano detallado de una feria individual
app.get('/api/catastro/ferias/:id', async (req, res) => {
    try {
        verificarExpiracionConCooldown(req.ip);
        const feriaMem = catastroService.obtenerFeria(req.params.id);
        if (feriaMem) {
            return res.json({ ok: true, data: feriaMem });
        }
        const { sql, getPool } = require('./src/config/sqlServerPool');
        const pool = await getPool();
        const idFeria = Number(req.params.id);
        const [fRes, pRes] = await Promise.all([
            pool.request().input('id', sql.Int, idFeria).query('SELECT * FROM catastro.ferias WHERE id_feria = @id'),
            pool.request().input('id', sql.Int, idFeria).query(`
                SELECT p.*, s.nombre_sector, s.giro_comercial
                FROM catastro.puestos p
                INNER JOIN catastro.sectores s ON s.id_sector = p.id_sector
                WHERE s.id_feria = @id
                ORDER BY p.id_puesto
            `)
        ]);
        const f = fRes.recordset[0];
        if (!f) {
            return res.status(404).json({ ok: false, error: `Feria con ID ${req.params.id} no encontrada.` });
        }
        let trazado = [], lineas = [];
        try { trazado = f.trazado_linea_json ? JSON.parse(f.trazado_linea_json) : []; } catch {}
        try { lineas = f.lineas_json ? JSON.parse(f.lineas_json) : []; } catch {}
        const puestos = (pRes.recordset || []).map(p => {
            let poligono = null;
            try { poligono = p.poligono_json ? JSON.parse(p.poligono_json) : null; } catch {}
            return { ...p, tipo_espacio: p.tipo_espacio || 'COMERCIAL', poligono };
        });
        return res.json({
            ok: true,
            data: { ...f, publicada: Boolean(f.publicada || f.activa), trazado_linea: trazado, lineas, puestos }
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 9.c Consultar reserva activa de un puesto para el Administrador Municipal
app.get('/api/catastro/puestos/:id_puesto/reserva', requerirPermiso('FERIAS_CONFIGURAR'), (req, res) => {
    try {
        verificarExpiracionConCooldown(req.ip);
        const idPuesto = parseInt(req.params.id_puesto, 10);
        const reserva = (db.reservas || []).find(r =>
            r.id_puesto === idPuesto &&
            ['PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADO', 'AUTORIZADA'].includes(r.estado_reserva)
        );
        if (!reserva) {
            return res.json({ ok: true, data: null });
        }
        const com = (db.comerciantes || []).find(c => c.id_comerciante === reserva.id_comerciante);
        return res.json({
            ok: true,
            data: {
                id_reserva: reserva.id_reserva,
                estado_reserva: reserva.estado_reserva,
                fecha_reserva: reserva.fecha_reserva,
                fecha_expiracion: reserva.fecha_expiracion,
                comerciante_nombre: com ? `${com.nombres} ${com.apellidos}` : 'Comerciante Empadronado',
                comerciante_dni: com ? com.dni : '-',
                comerciante_telefono: com ? com.telefono : '-'
            }
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 9.d Liberar un puesto reservado o autorizado para volverlo a DISPONIBLE (verde)
app.post('/api/catastro/puestos/:id_puesto/liberar', requerirPermiso('FERIAS_CONFIGURAR'), (req, res) => {
    try {
        const idPuesto = parseInt(req.params.id_puesto, 10);
        const puesto = (db.puestos || []).find(p => p.id_puesto === idPuesto);
        if (!puesto) {
            return res.status(404).json({ ok: false, error: `El puesto con ID ${req.params.id_puesto} no existe.` });
        }

        let reservaCancelada = null;
        (db.reservas || []).forEach(r => {
            if (r.id_puesto === idPuesto && ['PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADO', 'AUTORIZADA'].includes(r.estado_reserva)) {
                r.estado_reserva = 'CANCELADA_ADMIN';
                reservaCancelada = r;
            }
        });

        puesto.estado = 'DISPONIBLE';
        puesto.tipo_espacio = 'COMERCIAL';
        puesto.motivo_bloqueo = null;

        const usuario = req.usuario ? req.usuario.identificador : 'ADMIN_MUNICIPAL';
        auditoriaService.registrarEvento({
            modulo: 'CATASTRO',
            accion: 'PUESTO_LIBERADO_ADMIN',
            usuario_responsable: usuario,
            detalle: `Puesto ${puesto.codigo_puesto} liberado manualmente por Administración Municipal (vuelve a DISPONIBLE).${reservaCancelada ? ` Reserva #${reservaCancelada.id_reserva} cancelada.` : ''}`,
            ip_origen: req.ip || '127.0.0.1'
        });

        return res.json({
            ok: true,
            mensaje: `El puesto ${puesto.codigo_puesto} fue liberado y volvió a estado DISPONIBLE (verde).`,
            data: puesto
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// 10. Delimitar vía pública con corredor de evacuación CENEPRED (mínimo 3.00 m)
app.post('/api/catastro/vias', requerirPermiso('FERIAS_CONFIGURAR'), (req, res) => {
    try {
        const nuevaVia = catastroService.crearVia(req.body);
        return res.status(201).json({
            ok: true,
            mensaje: `Vía '${nuevaVia.nombre_via}' delimitada con corredor libre de ${nuevaVia.ancho_evacuacion_libre_m} m.`,
            data: nuevaVia
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

app.get('/api/catastro/vias', (req, res) => {
    try {
        return res.json({ ok: true, data: catastroService.listarVias() });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 11. Delimitar sector comercial con tope eléctrico de 15 kW (Defensa Civil)
app.post('/api/catastro/sectores', requerirPermiso('FERIAS_CONFIGURAR'), (req, res) => {
    try {
        const nuevoSector = catastroService.crearSector(req.body);
        return res.status(201).json({
            ok: true,
            mensaje: `Sector '${nuevoSector.nombre_sector}' zonificado con límite de ${nuevoSector.limite_potencia_kw} kW.`,
            data: nuevoSector
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

app.get('/api/catastro/sectores', (req, res) => {
    try {
        const idFeria = req.query.id_feria;
        return res.json({ ok: true, data: catastroService.listarSectores(idFeria) });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 12. Generación masiva de puestos reglamentarios de 2.00 m x 2.00 m (4.00 m²)
app.post('/api/catastro/puestos/generar-masivo', requerirPermiso('PUESTOS_GENERAR_MASIVO'), (req, res) => {
    try {
        const resultado = catastroService.generarPuestosMasivos(req.body);
        return res.status(201).json({
            ok: true,
            mensaje: `Se generaron exitosamente ${resultado.total_generados} puestos reglamentarios (2x2 m) en el sector '${resultado.sector}'.`,
            data: resultado
        });
    } catch (err) {
        // Si hay conflicto de código duplicado
        if (err.message.includes('ya se encuentra registrado')) {
            return res.status(409).json({ ok: false, error: err.message, codigo: 'CODIGO_PUESTO_DUPLICADO' });
        }
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// 13. Bloqueo de puestos por seguridad (hidrantes / rampas CENEPRED)
app.put('/api/catastro/puestos/:id/bloquear', requerirPermiso('PUESTOS_BLOQUEAR'), (req, res) => {
    try {
        const idPuesto = req.params.id;
        const { motivo } = req.body;
        const usuario = req.usuario ? req.usuario.identificador : 'ADMIN_MUNICIPAL';
        const puestoActualizado = catastroService.bloquearPuesto(idPuesto, motivo, usuario);

        return res.json({
            ok: true,
            mensaje: `Puesto '${puestoActualizado.codigo_puesto}' BLOQUEADO exitosamente por seguridad: ${puestoActualizado.motivo_bloqueo}.`,
            data: puestoActualizado
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// 14. Desbloqueo de puesto
app.put('/api/catastro/puestos/:id/desbloquear', requerirPermiso('PUESTOS_BLOQUEAR'), (req, res) => {
    try {
        const idPuesto = req.params.id;
        const usuario = req.usuario ? req.usuario.identificador : 'ADMIN_MUNICIPAL';
        const puestoActualizado = catastroService.desbloquearPuesto(idPuesto, usuario);

        return res.json({
            ok: true,
            mensaje: `Puesto '${puestoActualizado.codigo_puesto}' desbloqueado y disponible.`,
            data: puestoActualizado
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// 14.b Crear puesto individual en coordenadas específicas
app.post('/api/catastro/puestos', requerirPermiso('PUESTOS_GENERAR_MASIVO'), (req, res) => {
    try {
        const usuario = req.usuario ? req.usuario.identificador : 'ADMIN_MUNICIPAL';
        const puesto = catastroService.crearPuesto(req.body, usuario);
        return res.status(201).json({
            ok: true,
            mensaje: `Puesto '${puesto.codigo_puesto}' registrado en el catastro.`,
            data: puesto
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// 15. Listado de puestos catastrados (enriquecido con titular asignado para puestos RESERVADO/AUTORIZADO)
app.get('/api/catastro/puestos', (req, res) => {
    try {
        const idSector = req.query.id_sector;
        const puestos = catastroService.listarPuestos(idSector).map(p => {
            if (p.estado !== 'RESERVADO' && p.estado !== 'AUTORIZADO') {
                return p;
            }
            const reserva = (db.reservas || []).find(
                r => r.id_puesto === p.id_puesto && r.estado_reserva !== 'CANCELADO' && r.estado_reserva !== 'EXPIRADO'
            );
            if (!reserva) return p;
            const com = (db.comerciantes || []).find(c => c.id_comerciante === reserva.id_comerciante);
            if (!com) return p;
            return {
                ...p,
                asignado_a: {
                    nombre_completo: `${com.nombres || ''} ${com.apellidos || ''}`.trim(),
                    dni: com.dni || '',
                    giro_comercial: com.giro_comercial || '',
                    telefono: com.telefono || '',
                    estado_reserva: reserva.estado_reserva
                }
            };
        });
        return res.json({ ok: true, data: puestos });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 16. Actualizar datos de puesto (precio TUPA, descripción, coordenadas)
app.put('/api/catastro/puestos/:id', requerirPermiso('PUESTOS_GENERAR_MASIVO'), async (req, res) => {
    try {
        const idPuesto = req.params.id;
        const usuario = req.usuario ? req.usuario.identificador : 'ADMIN_MUNICIPAL';
        const puestoActualizado = await catastroService.actualizarPuesto(idPuesto, req.body, usuario);
        return res.json({
            ok: true,
            mensaje: `Puesto '${puestoActualizado.codigo_puesto}' actualizado con tarifa S/ ${puestoActualizado.precio_tupa}.`,
            data: puestoActualizado
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// 17. Eliminar puesto catastral (si no está reservado/autorizado)
app.delete('/api/catastro/puestos/:id', requerirPermiso('PUESTOS_GENERAR_MASIVO'), async (req, res) => {
    try {
        const idPuesto = req.params.id;
        const usuario = req.usuario ? req.usuario.identificador : 'ADMIN_MUNICIPAL';
        const resultado = await catastroService.eliminarPuesto(idPuesto, usuario);
        return res.json({
            ok: true,
            mensaje: resultado.mensaje
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// ============================================================================
// ENDPOINTS: MÓDULO DE PAGOS TUPA Y COMPROBANTES (FSAH-9 / HU-06 - Edson Huaman)
// ============================================================================

// 1. Registrar o adjuntar comprobante de pago TUPA (Criterio 1: pasa a PAGO_EN_REVISION)
app.post('/api/pagos/voucher', sensitiveWriteLimiter, uploadJsonParser, requerirPermiso('PAGOS_SUBIR_VOUCHER'), async (req, res) => {
    try {
        const { id_reserva, numero_recibo, voucher_foto_url, medio_pago, monto } = req.body;
        const idComerciante = req.usuario ? resolverIdComercianteAutenticado(req.usuario) : null;
        const ipOrigen = req.ip || req.connection.remoteAddress;

        const reservaObj = (db.reservas || []).find(r => Number(r.id_reserva) === Number(id_reserva));
        if (!reservaObj) {
            return res.status(404).json({
                ok: false,
                error: 'Reserva no encontrada.',
                codigo: 'RESERVA_NO_ENCONTRADA'
            });
        }
        const esValidador = aclService.verificarPermiso(req.usuario.id_rol, 'PAGOS_VALIDAR') || aclService.verificarPermiso(req.usuario.id_rol, 'ACL_GESTIONAR_MATRIZ');
        if (!esValidador && Number(reservaObj.id_comerciante) !== Number(idComerciante)) {
            return res.status(403).json({
                ok: false,
                error: 'No tiene autorización para adjuntar comprobantes a la reserva de otro comerciante.',
                codigo: 'ACCESO_DENEGADO_IDOR'
            });
        }

        const resultado = await pagoService.registrarComprobanteTupa(id_reserva, {
            numero_recibo,
            voucher_foto_url,
            medio_pago,
            monto,
            id_comerciante: idComerciante,
            ipOrigen
        });

        // Ejecutar SP 2 real en SQL Server: operaciones.sp_registrar_pago_tupa (y dispara Trigger de auditoría)
        try {
            const { sql, getPool } = require('./src/config/sqlServerPool');
            const pool = await getPool();
            const identUsuario = req.usuario ? String(req.usuario.identificador) : '45871234';
            let idReservaSql = reservaObj.id_reserva_sql;
            if (!idReservaSql) {
                const rSql = await pool.request()
                    .input('ident', sql.VarChar(30), identUsuario)
                    .query(`
                        SELECT TOP 1 r.id_reserva
                        FROM operaciones.reservas r
                        INNER JOIN operaciones.comerciantes c ON c.id_comerciante = r.id_comerciante
                        INNER JOIN seguridad.usuarios u ON u.id_usuario = c.id_usuario
                        WHERE u.identificador = @ident AND r.estado_reserva = 'PENDIENTE_PAGO'
                        ORDER BY r.id_reserva DESC
                    `);
                idReservaSql = rSql.recordset[0]?.id_reserva;
            }
            if (idReservaSql) {
                await pool.request()
                    .input('id_reserva', sql.Int, idReservaSql)
                    .input('numero_recibo', sql.VarChar(30), String(numero_recibo || `REC-${Date.now()}`).slice(0, 30))
                    .input('monto', sql.Decimal(6, 2), Number(monto) > 0 ? Number(monto) : 45.0)
                    .input('voucher_foto_url', sql.NVarChar(500), typeof voucher_foto_url === 'string' ? voucher_foto_url.slice(0, 500) : null)
                    .output('id_pago_out', sql.Int)
                    .execute('operaciones.sp_registrar_pago_tupa');
            }
        } catch (errSqlPago) {
            console.warn('[SQLServer SP Pago] Aviso:', errSqlPago.message);
        }

        return res.status(201).json(resultado);
    } catch (err) {
        const status = err.status || 400;
        return res.status(status).json({
            ok: false,
            error: err.message,
            codigo: err.codigo || 'ERROR_REGISTRO_VOUCHER'
        });
    }
});

// 2. Consultar comprobante y tiempo restante de una reserva (Protegido por sesión: titular o validador)
app.get('/api/pagos/reserva/:id_reserva', requerirAutenticacion(), async (req, res) => {
    try {
        const payload = req.usuario;

        const idReserva = parseInt(req.params.id_reserva, 10);
        const reserva = (db.reservas || []).find(r => r.id_reserva === idReserva);
        if (!reserva) {
            return res.status(404).json({ ok: false, error: 'Reserva no encontrada.' });
        }

        const puedeValidar = aclService.verificarPermiso(payload.id_rol, 'PAGOS_VALIDAR') || aclService.verificarPermiso(payload.id_rol, 'AUDITORIA_CONSULTAR');
        const idComToken = payload.id_comerciante || ((db.comerciantes || []).find(c => c.id_usuario === payload.id_usuario)?.id_comerciante);
        if (!puedeValidar && reserva.id_comerciante !== idComToken) {
            return res.status(403).json({ ok: false, error: 'No tiene autorización para consultar el comprobante de esta reserva.' });
        }

        const pago = pagoService.obtenerPagoPorReserva(idReserva);
        const tiempoRestante = pagoService.obtenerTiempoRestanteReserva(idReserva);

        return res.json({
            ok: true,
            pago,
            tiempo_restante: tiempoRestante
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 3. Evaluar y ejecutar expiración de reservas de 24 horas (Criterio 2: cancela y libera puesto a DISPONIBLE)
app.post('/api/pagos/verificar-expiracion', requerirPermiso('PAGOS_VALIDAR'), async (req, res) => {
    try {
        const ipOrigen = req.ip || req.connection.remoteAddress;
        const resultado = pagoService.verificarExpiracionReservas({ ipOrigen });
        return res.json(resultado);
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 4. Listar pagos pendientes de revisión municipal (Para funcionario ADMIN_MUNICIPAL)
app.get('/api/pagos/pendientes', requerirPermiso('PAGOS_VALIDAR'), async (req, res) => {
    try {
        // Lectura directa desde la vista SQL Server: operaciones.vw_recaudacion_tupa
        const { getPool } = require('./src/config/sqlServerPool');
        const pool = await getPool();
        const sqlPagos = await pool.request().query(`
            SELECT * FROM operaciones.vw_recaudacion_tupa
            WHERE estado_pago = 'PENDIENTE'
            ORDER BY fecha_registro DESC
        `);
        const pagosVista = (sqlPagos.recordset || []).map(p => ({
            ...p,
            comerciante_nombre: p.nombre_comerciante,
            comerciante_dni: p.dni_comerciante,
            nombre_feria: 'Feria Huamanga Segura - Navidad 2026',
            ordenanza_municipal: 'OM-045-2026-MPH',
            medio_pago: 'CAJA_MUNICIPAL'
        }));
        const pendientes = pagosVista.length > 0
            ? pagosVista
            : pagoService.listarPagos({
                estado: 'PENDIENTE',
                id_feria: req.query.id_feria || null
            });
        const ferias = (db.ferias || []).map(f => ({
            id_feria: f.id_feria,
            nombre: f.nombre,
            ordenanza_municipal: f.ordenanza_municipal
        }));

        // Reservas activas sin voucher TUPA subido aún (PENDIENTE_PAGO)
        verificarExpiracionConCooldown(req.ip);
        const reservasSinVoucher = (db.reservas || [])
            .filter(r => r.estado_reserva === 'PENDIENTE_PAGO')
            .map(r => {
                const puesto = (db.puestos || []).find(p => p.id_puesto === r.id_puesto);
                const sector = puesto ? (db.sectores || []).find(s => s.id_sector === puesto.id_sector) : null;
                const feria = sector ? (db.ferias || []).find(f => f.id_feria === sector.id_feria) : null;
                const com = (db.comerciantes || []).find(c => c.id_comerciante === r.id_comerciante);
                return {
                    id_reserva: r.id_reserva,
                    id_puesto: r.id_puesto,
                    codigo_puesto: puesto ? puesto.codigo_puesto : `P-${r.id_puesto}`,
                    precio_tupa: puesto ? (puesto.precio_tupa || 45) : 45,
                    id_feria: feria ? feria.id_feria : null,
                    nombre_feria: feria ? feria.nombre : 'Feria Municipal',
                    comerciante_nombre: com ? `${com.nombres} ${com.apellidos}` : 'Comerciante',
                    comerciante_dni: com ? com.dni : '-',
                    comerciante_telefono: com ? com.telefono : '-',
                    fecha_reserva: r.fecha_reserva,
                    fecha_expiracion: r.fecha_expiracion
                };
            })
            .filter(item => !req.query.id_feria || String(item.id_feria) === String(req.query.id_feria));

        return res.json({
            ok: true,
            total: pendientes.length,
            pagos: pendientes,
            reservas_sin_voucher: reservasSinVoucher,
            ferias
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 5. Conciliar o validar comprobante TUPA (Aprobar o Observar)
app.post('/api/pagos/:id_pago/conciliar', requerirPermiso('PAGOS_VALIDAR'), async (req, res) => {
    try {
        const idPago = Number(req.params.id_pago);
        const { accion, motivo_observacion } = req.body;
        const idFuncionario = req.usuario ? Number(req.usuario.id_usuario) : 2;
        const ipOrigen = req.ip || req.connection.remoteAddress;

        const pagoMemAntes = (db.pagos_tupa || []).find(p => Number(p.id_pago) === idPago);

        let resultado = null;
        try {
            resultado = pagoService.conciliarPago(idPago, {
                accion,
                id_funcionario: idFuncionario,
                motivo_observacion,
                ipOrigen
            });
        } catch (_) {
            // Si el pago solo existe en SQL Server, continuar directo con el SP
        }

        const accionNorm = String(accion || '').toUpperCase();
        const nuevoEstadoSql = (accionNorm === 'APROBAR' || accionNorm === 'CONCILIADO' || accionNorm === 'VALIDADO')
            ? 'CONCILIADO'
            : 'OBSERVADO';

        const { sql, getPool } = require('./src/config/sqlServerPool');
        const pool = await getPool();

        // 1. Resolver id_pago real en SQL Server (por id_pago, por numero_recibo o el último PENDIENTE)
        let idPagoSql = null;
        const byId = await pool.request().input('id_pago', sql.Int, idPago)
            .query('SELECT TOP 1 id_pago FROM operaciones.pagos_tupa WHERE id_pago = @id_pago');
        if (byId.recordset[0]) {
            idPagoSql = byId.recordset[0].id_pago;
        } else if (pagoMemAntes && pagoMemAntes.numero_recibo) {
            const byRec = await pool.request().input('rec', sql.VarChar(30), String(pagoMemAntes.numero_recibo).slice(0, 30))
                .query('SELECT TOP 1 id_pago FROM operaciones.pagos_tupa WHERE numero_recibo = @rec');
            if (byRec.recordset[0]) idPagoSql = byRec.recordset[0].id_pago;
        }
        if (!idPagoSql) {
            const lastPend = await pool.request().query("SELECT TOP 1 id_pago FROM operaciones.pagos_tupa WHERE estado_pago = 'PENDIENTE' ORDER BY id_pago DESC");
            if (lastPend.recordset[0]) idPagoSql = lastPend.recordset[0].id_pago;
        }

        // 2. Si el pago todavía no estaba insertado en SQL Server, insertarlo con SP 2 antes de conciliar con SP 3
        if (!idPagoSql && pagoMemAntes) {
            const resSql = await pool.request().query("SELECT TOP 1 id_reserva FROM operaciones.reservas WHERE estado_reserva IN ('PENDIENTE_PAGO','PAGO_EN_REVISION') ORDER BY id_reserva DESC");
            const idResSql = resSql.recordset[0]?.id_reserva;
            if (idResSql) {
                const insPago = await pool.request()
                    .input('id_reserva', sql.Int, idResSql)
                    .input('numero_recibo', sql.VarChar(30), String(pagoMemAntes.numero_recibo || `REC-${Date.now()}`).slice(0, 30))
                    .input('monto', sql.Decimal(6, 2), Number(pagoMemAntes.monto) > 0 ? Number(pagoMemAntes.monto) : 45.0)
                    .input('voucher_foto_url', sql.NVarChar(500), null)
                    .output('id_pago_out', sql.Int)
                    .execute('operaciones.sp_registrar_pago_tupa');
                idPagoSql = insPago.output?.id_pago_out;
            }
        }

        // 3. Ejecutar SP 3 real en SQL Server: operaciones.sp_conciliar_pago_tupa
        if (idPagoSql) {
            await pool
                .request()
                .input('id_pago', sql.Int, idPagoSql)
                .input('id_validador', sql.Int, idFuncionario)
                .input('nuevo_estado', sql.VarChar(20), nuevoEstadoSql)
                .input('motivo_observacion', sql.NVarChar(500), motivo_observacion || null)
                .execute('operaciones.sp_conciliar_pago_tupa');
        }

        return res.json(resultado || {
            ok: true,
            mensaje: `Comprobante #${idPagoSql || idPago} marcado como ${nuevoEstadoSql} en SQL Server.`,
            estado_pago: nuevoEstadoSql
        });
    } catch (err) {
        const status = err.status || 400;
        return res.status(status).json({
            ok: false,
            error: err.message
        });
    }
});

app.use(errorHandlerMiddleware);

// Iniciar servidor solo si es ejecutado directamente (permite importarlo en pruebas Jest)
// ============================================================================
// ENDPOINTS: REGISTRO MÓVIL DE ACTAS DE INFRACCIÓN (FSAH-12 / HU-09 - Erik Ayala)
// ============================================================================

// 1. Catálogo oficial de infracciones tipificadas
app.get('/api/infracciones/catalogo', (req, res) => {
    try {
        const catalogo = infraccionService.listarCatalogoInfracciones();
        return res.json({ ok: true, data: catalogo });
    } catch (error) {
        return res.status(500).json({ ok: false, error: error.message });
    }
});

// 2. Registrar acta de infracción en vía pública con foto (Criterios 1 y 2 de HU-09)
app.post('/api/infracciones/actas', sensitiveWriteLimiter, uploadJsonParser, requerirPermiso('ACTAS_LEVANTAR_SANCION'), (req, res) => {
    try {
        const { id_puesto, tipo_infraccion, observacion, foto_evidencia_url, foto_evidencia, monto_multa } = req.body;
        // Identidad tomada estrictamente del token autenticado (impide suplantación)
        const id_fiscalizador = req.usuario.id_usuario;

        const resultado = infraccionService.registrarActaInfraccion({
            id_puesto,
            id_fiscalizador,
            tipo_infraccion,
            observacion,
            foto_evidencia_url: foto_evidencia_url || foto_evidencia || null,
            monto_multa,
            ip_origen: req.ip || req.connection.remoteAddress || '127.0.0.1'
        });

        return res.status(201).json(resultado);
    } catch (error) {
        if (error.codigo === 'TIPIFICACION_REQUERIDA' || error.codigo === 'TIPIFICACION_INVALIDA' || error.codigo === 'MONTO_SANCION_INVALIDO') {
            return res.status(422).json({
                ok: false,
                error: error.message,
                codigo: error.codigo,
                campo: error.campo
            });
        }
        return res.status(400).json({ ok: false, error: error.message });
    }
});

// 3. Consultar actas levantadas por el fiscalizador en sesión
app.get('/api/infracciones/mis-actas', requerirPermiso('ACTAS_LEVANTAR_SANCION'), (req, res) => {
    try {
        const idFiscalizador = req.usuario ? req.usuario.id_usuario : null;
        const actas = infraccionService.listarActasPorFiscalizador(idFiscalizador);
        return res.json({ ok: true, data: actas });
    } catch (error) {
        return res.status(500).json({ ok: false, error: error.message });
    }
});

// 4. Consultar historial de actas y titular activo de un puesto específico
app.get('/api/infracciones/puesto/:id_puesto', requerirAccesoFiscalizacion, (req, res) => {
    try {
        const idPuestoNum = parseInt(req.params.id_puesto, 10);
        const actas = infraccionService.listarActasPorPuesto(req.params.id_puesto);
        const reservaActiva = (db.reservas || []).find(r =>
            r.id_puesto === idPuestoNum &&
            ['PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADO', 'AUTORIZADA'].includes(r.estado_reserva)
        );
        let titular_actual = null;
        if (reservaActiva) {
            const com = (db.comerciantes || []).find(c => c.id_comerciante === reservaActiva.id_comerciante);
            titular_actual = {
                id_reserva: reservaActiva.id_reserva,
                estado_reserva: reservaActiva.estado_reserva,
                total_potencia_w: reservaActiva.total_potencia_w || 0,
                nombre_completo: com ? `${com.nombres} ${com.apellidos}` : 'Comerciante Empadronado',
                dni: com ? com.dni : '-',
                giro_comercial: com ? com.giro_comercial : 'GENERAL'
            };
        }
        return res.json({ ok: true, data: actas, titular_actual });
    } catch (error) {
        return res.status(500).json({ ok: false, error: error.message });
    }
});

// 5. Consultar expediente sancionador del comerciante
app.get('/api/infracciones/comerciante/:id_comerciante', requerirAccesoFiscalizacion, (req, res) => {
    try {
        const expediente = infraccionService.obtenerExpedienteComerciante(req.params.id_comerciante);
        return res.json({ ok: true, data: expediente });
    } catch (error) {
        return res.status(404).json({ ok: false, error: error.message });
    }
});

// 5b. Consultar actas de infracción propias del comerciante autenticado
app.get('/api/infracciones/mis-infracciones', requerirPermiso('PUESTO_POSTULAR'), (req, res) => {
    try {
        const id_comerciante = resolverIdComercianteAutenticado(req.usuario);
        if (!id_comerciante) {
            return res.json({ ok: true, data: [], resumen: { total_actas: 0 } });
        }
        const expediente = infraccionService.obtenerExpedienteComerciante(id_comerciante);
        const actas = expediente.actas || expediente.actas_infraccion || [];
        return res.json({
            ok: true,
            data: actas,
            resumen: expediente.resumen || {
                total_actas: actas.length,
                infracciones_graves: expediente.infracciones_graves || 0
            }
        });
    } catch (error) {
        return res.status(500).json({ ok: false, error: error.message });
    }
});

// 6. Listado general de actas (fiscalización, admin municipal y superadmin)
app.get('/api/infracciones/todas', requerirAutenticacion(), async (req, res) => {
    try {
        const esAutorizado =
            aclService.verificarPermiso(req.usuario.id_rol, 'ACTAS_LEVANTAR_SANCION') ||
            aclService.verificarPermiso(req.usuario.id_rol, 'QR_ESCANEAR_MOVIL') ||
            aclService.verificarPermiso(req.usuario.id_rol, 'AUDITORIA_CONSULTAR') ||
            aclService.verificarPermiso(req.usuario.id_rol, 'PAGOS_VALIDAR') ||
            aclService.verificarPermiso(req.usuario.id_rol, 'FERIAS_CONFIGURAR');
        if (!esAutorizado) {
            return res.status(403).json({ ok: false, error: 'No tiene autorización para consultar el listado de actas.' });
        }
        // Lectura directa desde la vista SQL Server: operaciones.vw_infracciones_activas
        const { getPool } = require('./src/config/sqlServerPool');
        const pool = await getPool();
        const sqlActas = await pool.request().query(`
            SELECT * FROM operaciones.vw_infracciones_activas
            ORDER BY fecha_hora DESC
        `);
        return res.json({ ok: true, data: sqlActas.recordset || [] });
    } catch (error) {
        return res.status(500).json({ ok: false, error: error.message });
    }
});

// 7. Comerciante registra comprobante de pago de una infracción
app.post('/api/infracciones/actas/:id_acta/pagar', sensitiveWriteLimiter, uploadJsonParser, requerirPermiso('PUESTO_POSTULAR'), (req, res) => {
    try {
        const { numero_recibo, voucher_foto_url, medio_pago } = req.body;
        const id_comerciante = resolverIdComercianteAutenticado(req.usuario);
        const resultado = infraccionService.registrarPagoInfraccion(req.params.id_acta, {
            numero_recibo,
            voucher_foto_url,
            medio_pago,
            id_comerciante,
            ip_origen: req.ip || '127.0.0.1'
        });
        return res.status(201).json(resultado);
    } catch (error) {
        return res.status(error.status || 400).json({ ok: false, error: error.message });
    }
});

// 8. Admin Municipal / Superadmin aprueba u observa el pago de una infracción
app.post('/api/infracciones/actas/:id_acta/conciliar', requerirAutenticacion(), (req, res) => {
    try {
        const puedeValidar =
            aclService.verificarPermiso(req.usuario.id_rol, 'PAGOS_VALIDAR') ||
            aclService.verificarPermiso(req.usuario.id_rol, 'ACL_GESTIONAR_MATRIZ');
        if (!puedeValidar) {
            return res.status(403).json({ ok: false, error: 'Solo Administración Municipal o Superadmin pueden validar pagos de infracciones.' });
        }
        const { accion, motivo_observacion } = req.body;
        const userObj = (db.usuarios || []).find(u => u.id_usuario === req.usuario.id_usuario);
        const nombreFunc = userObj ? `${userObj.nombres} ${userObj.apellidos}`.trim() : req.usuario.identificador;
        const resultado = infraccionService.conciliarPagoInfraccion(req.params.id_acta, {
            accion,
            id_funcionario: req.usuario.id_usuario,
            identificador_funcionario: req.usuario.identificador,
            nombre_funcionario: nombreFunc,
            motivo_observacion,
            ip_origen: req.ip || '127.0.0.1'
        });
        return res.json(resultado);
    } catch (error) {
        return res.status(error.status || 400).json({ ok: false, error: error.message });
    }
});

// 9. Admin Municipal o Superadmin quita / anula una infracción emitida
function manejarAnularActa(req, res) {
    try {
        const esAdminOSuper =
            Number(req.usuario.id_rol) === 1 ||
            Number(req.usuario.id_rol) === 2 ||
            aclService.verificarPermiso(req.usuario.id_rol, 'PAGOS_VALIDAR') ||
            aclService.verificarPermiso(req.usuario.id_rol, 'ACL_GESTIONAR_MATRIZ');
        if (!esAdminOSuper) {
            return res.status(403).json({ ok: false, error: 'Solo el Administrador Municipal o el Superadministrador pueden quitar infracciones emitidas.' });
        }
        const userObj = (db.usuarios || []).find(u => u.id_usuario === req.usuario.id_usuario);
        const nombreFunc = userObj ? `${userObj.nombres} ${userObj.apellidos}`.trim() : req.usuario.identificador;
        const motivo = (req.body && req.body.motivo) ? req.body.motivo : 'Retirada por Administración Municipal / Superadmin.';
        const resultado = infraccionService.anularActaInfraccion(req.params.id_acta, {
            identificador_funcionario: req.usuario.identificador,
            nombre_funcionario: nombreFunc,
            motivo,
            ip_origen: req.ip || '127.0.0.1'
        });
        return res.json(resultado);
    } catch (error) {
        return res.status(error.status || 400).json({ ok: false, error: error.message });
    }
}
app.delete('/api/infracciones/actas/:id_acta', requerirAutenticacion(), manejarAnularActa);
app.post('/api/infracciones/actas/:id_acta/anular', requerirAutenticacion(), manejarAnularActa);

// ============================================================================
// ENDPOINTS: REPORTE ANALÍTICO CONSOLIDADO (FSAH-13 / HU-10 - Aldo Yanasupo)
// Ocupación de puestos, demanda eléctrica vs 15 kW, recaudación TUPA y actas
// Protegido por Matriz Dinámica ACL (Permiso 15: DASHBOARD_CONSOLIDADO)
// ============================================================================

app.get('/api/reportes/filtros', requerirPermiso('DASHBOARD_CONSOLIDADO'), (req, res) => {
    try {
        const filtros = reporteService.obtenerFiltrosReporte();
        return res.json({ ok: true, data: filtros });
    } catch (error) {
        return res.status(500).json({ ok: false, error: error.message });
    }
});

app.get('/api/reportes/consolidado', requerirPermiso('DASHBOARD_CONSOLIDADO'), async (req, res) => {
    try {
        verificarExpiracionConCooldown(req.ip);

        const { id_feria, id_via, id_sector } = req.query;
        const { sql, getPool } = require('./src/config/sqlServerPool');
        const pool = await getPool();
        const request = pool.request();
        let where = 'WHERE 1=1';
        if (id_feria) { request.input('id_feria', sql.Int, Number(id_feria)); where += ' AND id_feria = @id_feria'; }
        if (id_via)   { request.input('id_via', sql.Int, Number(id_via));     where += ' AND id_via = @id_via'; }
        if (id_sector){ request.input('id_sector', sql.Int, Number(id_sector)); where += ' AND id_sector = @id_sector'; }

        const sqlRes = await request.query(`SELECT * FROM operaciones.vw_reporte_consolidado_sectores ${where} ORDER BY id_sector`);
        const rows = sqlRes.recordset || [];

        const sectores = rows.map(r => ({
            ...r,
            ubicacion_calle: r.nombre_via || 'Vía Pública',
            puestos_comerciales_habilitados: Math.max(0, (r.total_puestos || 0) - (r.puestos_bloqueados || 0)),
            puestos_autorizados: 0,
            puestos_en_tramite: r.puestos_ocupados || 0,
            porcentaje_ocupacion: Number(r.porcentaje_ocupacion || 0),
            porcentaje_ocupacion_habilitados: Number(r.porcentaje_ocupacion || 0),
            recaudacion_tupa_soles: Number(r.recaudacion_tupa_soles || 0),
            recaudacion_en_revision_soles: 0,
            pagos_conciliados: Number(r.recaudacion_tupa_soles || 0) > 0 ? 1 : 0,
            pagos_en_revision: 0,
            actas_por_gravedad: { MUY_GRAVE: 0, GRAVE: r.total_actas_infraccion || 0, LEVE: 0 }
        }));

        const totalPuestos = sectores.reduce((a, s) => a + (s.total_puestos || 0), 0);
        const puestosDisp = sectores.reduce((a, s) => a + (s.puestos_disponibles || 0), 0);
        const puestosBloq = sectores.reduce((a, s) => a + (s.puestos_bloqueados || 0), 0);
        const puestosOcup = sectores.reduce((a, s) => a + (s.puestos_ocupados || 0), 0);
        const recaudacion = sectores.reduce((a, s) => a + (s.recaudacion_tupa_soles || 0), 0);
        const totalActas = sectores.reduce((a, s) => a + (s.total_actas_infraccion || 0), 0);
        const pctOcup = totalPuestos > 0 ? Number(((puestosOcup * 100) / totalPuestos).toFixed(2)) : 0;

        return res.json({
            ok: true,
            data: {
                generado_en: new Date().toISOString(),
                fuente: 'SQL Server: operaciones.vw_reporte_consolidado_sectores',
                filtros_aplicados: { id_feria: id_feria || null, id_via: id_via || null, id_sector: id_sector || null },
                resumen: {
                    total_sectores: sectores.length,
                    total_puestos: totalPuestos,
                    puestos_comerciales_habilitados: Math.max(0, totalPuestos - puestosBloq),
                    puestos_disponibles: puestosDisp,
                    puestos_ocupados: puestosOcup,
                    puestos_autorizados: 0,
                    puestos_en_tramite: puestosOcup,
                    puestos_bloqueados: puestosBloq,
                    porcentaje_ocupacion: pctOcup,
                    porcentaje_ocupacion_habilitados: pctOcup,
                    recaudacion_tupa_soles: recaudacion,
                    recaudacion_en_revision_soles: 0,
                    pagos_conciliados: recaudacion > 0 ? 1 : 0,
                    pagos_en_revision: 0,
                    total_actas_infraccion: totalActas,
                    actas_por_gravedad: { MUY_GRAVE: 0, GRAVE: totalActas, LEVE: 0 }
                },
                sectores
            }
        });
    } catch (error) {
        const status = error.status || 400;
        return res.status(status).json({
            ok: false,
            error: error.message
        });
    }
});

app.use(errorHandlerMiddleware);

async function inicializarEsquemaPostgreSQL() {
    if (!process.env.DATABASE_URL || process.env.NODE_ENV === 'test') return;
    try {
        const fs = require('fs');
        const dbConn = require('./src/db/connection');
        const check = await dbConn.query("SELECT to_regclass('public.comerciantes') AS tabla");
        if (!check.rows || !check.rows[0] || !check.rows[0].tabla) {
            const dbDir = path.join(__dirname, 'database');
            if (fs.existsSync(dbDir)) {
                const archivos = fs.readdirSync(dbDir).filter(f => f.endsWith('.sql')).sort();
                for (const archivo of archivos) {
                    const sql = fs.readFileSync(path.join(dbDir, archivo), 'utf8');
                    try {
                        await dbConn.query(sql);
                        console.log(`[PG-INIT] Script ejecutado: ${archivo}`);
                    } catch (errSql) {
                        console.warn(`[PG-INIT] Aviso en ${archivo}: ${errSql.message}`);
                    }
                }
            }
        }

        // Migrar automáticamente contraseñas semilla en texto plano a hash OWASP scrypt$ (requerido en producción)
        const sinHash = await dbConn.query("SELECT id_usuario, identificador, password_hash FROM usuarios WHERE password_hash IS NOT NULL AND password_hash NOT LIKE 'scrypt$%'");
        if (sinHash.rows && sinHash.rows.length > 0) {
            for (const row of sinHash.rows) {
                const hashed = await passwordService.hashearPassword(String(row.password_hash));
                await dbConn.query('UPDATE usuarios SET password_hash = $1 WHERE id_usuario = $2', [hashed, row.id_usuario]);
            }
            console.log(`[PG-INIT] ${sinHash.rows.length} cuenta(s) semilla migradas a hash scrypt$.`);
        }
    } catch (err) {
        console.error('[PG-INIT] No se pudo inicializar PostgreSQL:', err.message);
    }
}

// Iniciar servidor solo si es ejecutado directamente (permite importarlo en pruebas Jest)
if (require.main === module) {
    const { validateSecurityConfig } = require('./src/config/securityConfig');
    validateSecurityConfig();
    hidratarEstadoDesdeSqlServer(db).finally(() => {
        app.listen(PORT, () => {
            console.log(`================================================================`);
            console.log(`SISTEMA FERIASEGURA AYACUCHO HUAMANGA (FSAH) - SQL SERVER`);
            console.log(`Módulo de Seguridad, Catastro y API REST v1 activo en puerto ${PORT}`);
            console.log(`URL Local: http://localhost:${PORT}`);
            console.log(`================================================================`);
        });
    });
}

module.exports = app;
