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
const { db, inicializarMatrizACL } = require('./src/db');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares globales
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/imagenes', express.static(path.join(__dirname, 'imagenes')));

// ----------------------------------------------------------------------------
// MIDDLEWARE DE AUTORIZACIÓN DINÁMICA ACL
// Verifica que la solicitud contenga un token y que el rol tenga el permiso activo
// ----------------------------------------------------------------------------
function requerirPermiso(clavePermiso) {
    return (req, res, next) => {
        const authHeader = req.headers['authorization'];
        if (!authHeader) {
            return res.status(401).json({
                error: 'No autorizado',
                mensaje: 'Debe iniciar sesión para acceder a este recurso.'
            });
        }

        try {
            const token = authHeader.replace('Bearer ', '');
            const payload = JSON.parse(Buffer.from(token, 'base64').toString('utf8'));

            // Verificar si el token sigue vigente
            if (payload.exp && Date.now() > payload.exp) {
                return res.status(401).json({ error: 'Sesión expirada', mensaje: 'Su sesión ha vencido. Vuelva a ingresar.' });
            }

            // Consultar la Matriz ACL en tiempo real (Base de Datos)
            const tienePermiso = aclService.verificarPermiso(payload.id_rol, clavePermiso);

            if (!tienePermiso) {
                // Registrar intento en auditoría
                db.auditoria_seguridad.push({
                    id_auditoria: db.auditoria_seguridad.length + 1,
                    usuario_responsable: payload.identificador,
                    accion: 'ACCESO_DENEGADO_ACL',
                    detalle: `El usuario intentó ejecutar '${clavePermiso}' pero el permiso está REVOCADO en la Matriz ACL.`,
                    ip_origen: req.ip || '127.0.0.1',
                    fecha_hora: new Date()
                });

                return res.status(403).json({
                    error: 'Acceso Denegado (403 Forbidden)',
                    mensaje: `Su rol no cuenta con el permiso activo '${clavePermiso}' en la Matriz ACL. Consulte al Superadministrador.`,
                    permiso_requerido: clavePermiso,
                    id_rol: payload.id_rol
                });
            }

            req.usuario = payload;
            next();
        } catch (err) {
            return res.status(401).json({ error: 'Token inválido', mensaje: 'El token de autenticación no es válido.' });
        }
    };
}

// ============================================================================
// RUTAS DE LA API (ENDPOINTS)
// ============================================================================

// 1. Login Unificado (DNI o Código Institucional)
app.post('/api/auth/login', (req, res) => {
    try {
        const { identificador, password } = req.body;
        const resultado = authService.login(identificador, password);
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
app.post('/api/acl/probar-permiso', (req, res) => {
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

// 6. Consultar Bitácora de Auditoría de Seguridad
app.get('/api/auditoria', requerirPermiso('AUDITORIA_CONSULTAR'), (req, res) => {
    try {
        const bitacora = aclService.obtenerAuditoria();
        return res.json({ ok: true, data: bitacora });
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

// 8. HISTORIA FSAH-7: RESERVAS CONCURRENTES Y ANTI-ACAPARAMIENTO (Erik Ayala)
// Ruta protegida por la Matriz Dinámica ACL (Clave: PUESTO_POSTULAR)
app.post('/api/reservas', requerirPermiso('PUESTO_POSTULAR'), async (req, res) => {
    try {
        let { id_puesto, id_comerciante } = req.body;

        // Si no se envía id_comerciante, asociarlo al usuario autenticado
        if (!id_comerciante && req.usuario) {
            const com = (db.comerciantes || []).find(c => c.id_usuario === req.usuario.id_usuario);
            if (com) {
                id_comerciante = com.id_comerciante;
            } else if (req.usuario.id_rol === 4) {
                id_comerciante = 1;
            }
        }

        const resultado = await reservaService.reservarPuesto(id_puesto, id_comerciante);
        return res.status(201).json(resultado);
    } catch (error) {
        // Si el puesto ya fue tomado concurrentemente milisegundos antes
        if (error.message.includes('acaba de ser tomado')) {
            return res.status(409).json({ error: error.message, codigo: 'CONFLICTO_CONCURRENCIA' });
        }
        // Si viola la regla anti-acaparamiento (1 puesto por DNI)
        if (error.message.includes('Límite alcanzado')) {
            return res.status(400).json({ error: error.message, codigo: 'LIMITE_PUESTO_EXCEDIDO' });
        }
        return res.status(500).json({ error: error.message });
    }
});

// Endpoint de consulta de puestos para el selector y grilla del comerciante
app.get('/api/puestos', (req, res) => {
    try {
        return res.json({ ok: true, data: db.puestos || [] });
    } catch (error) {
        return res.status(500).json({ ok: false, error: error.message });
    }
});

// Iniciar servidor solo si es ejecutado directamente (permite importarlo en pruebas Jest)
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`================================================================`);
        console.log(`🏛️  SISTEMA FERIASEGURA AYACUCHO HUAMANGA (FSAH)`);
        console.log(`🛡️  Módulo de Seguridad y Matriz ACL activo en el puerto ${PORT}`);
        console.log(`🌐  URL Local: http://localhost:${PORT}`);
        console.log(`================================================================`);
    });
}

module.exports = app;
