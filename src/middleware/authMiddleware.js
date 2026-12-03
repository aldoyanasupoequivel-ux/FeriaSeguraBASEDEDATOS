// ============================================================================
// MIDDLEWARE CENTRALIZADO DE AUTENTICACIÓN Y AUTORIZACIÓN ACL (PATCH-003)
// Valida firma HMAC-SHA256, expiración, revocación, usuario activo y rol vigente
// ============================================================================

const { db } = require('../db');
const authService = require('../services/authService');
const aclService = require('../services/aclService');

function extraerBearerToken(req) {
    const authHeader = req.headers && req.headers['authorization'];
    if (typeof authHeader !== 'string') return null;
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) return null;
    const token = match[1].trim();
    return token || null;
}

async function autenticarSolicitud(req, res) {
    const token = extraerBearerToken(req);
    if (!token) {
        res.status(401).json({
            ok: false,
            error: 'No autorizado',
            mensaje: 'Debe iniciar sesión para acceder a este recurso.'
        });
        return null;
    }

    const payload = authService.verificarToken(token);
    if (!payload) {
        res.status(401).json({
            ok: false,
            error: 'Sesión inválida o expirada',
            mensaje: 'Su token es inválido, fue manipulado o ha expirado. Vuelva a ingresar.'
        });
        return null;
    }

    const usuarioActivo = await authService.resolverUsuarioActivo(payload);
    if (!usuarioActivo || !usuarioActivo.activo) {
        res.status(401).json({
            ok: false,
            error: 'Sesión no válida',
            mensaje: (usuarioActivo && usuarioActivo.motivo) || 'Cuenta inhabilitada o no encontrada.'
        });
        return null;
    }

    // No confiar en roles o permisos declarados por el cliente; usar estado vigente del servidor
    req.usuario = {
        ...payload,
        id_usuario: usuarioActivo.id_usuario,
        identificador: usuarioActivo.identificador,
        id_rol: usuarioActivo.id_rol,
        tipo_identificador: usuarioActivo.tipo_identificador
    };
    req.authToken = token;
    return req.usuario;
}

function requerirAutenticacion() {
    return async (req, res, next) => {
        try {
            const usuario = await autenticarSolicitud(req, res);
            if (!usuario) return;
            next();
        } catch (err) {
            return res.status(401).json({ ok: false, error: 'Error de autenticación.' });
        }
    };
}

function requerirPermiso(clavePermiso) {
    return async (req, res, next) => {
        try {
            const usuario = await autenticarSolicitud(req, res);
            if (!usuario) return;

            const tienePermiso = aclService.verificarPermiso(usuario.id_rol, clavePermiso);
            if (!tienePermiso) {
                if (Array.isArray(db.auditoria_seguridad)) {
                    db.auditoria_seguridad.push({
                        id_auditoria: db.auditoria_seguridad.length + 1,
                        usuario_responsable: usuario.identificador,
                        accion: 'ACCESO_DENEGADO_ACL',
                        detalle: `Intento de acceso denegado al permiso ${clavePermiso} con rol ID ${usuario.id_rol}.`,
                        ip_origen: req.ip || '127.0.0.1',
                        fecha_hora: new Date()
                    });
                }
                return res.status(403).json({
                    ok: false,
                    error: 'Acceso Denegado (403 Forbidden)',
                    mensaje: `Su rol no cuenta con el permiso activo '${clavePermiso}' en la Matriz ACL. Consulte al Superadministrador.`,
                    permiso_requerido: clavePermiso,
                    id_rol: usuario.id_rol
                });
            }

            next();
        } catch (err) {
            return res.status(401).json({ ok: false, error: 'Token inválido.' });
        }
    };
}

async function requerirAccesoFiscalizacion(req, res, next) {
    try {
        const usuario = await autenticarSolicitud(req, res);
        if (!usuario) return;

        const permitido =
            aclService.verificarPermiso(usuario.id_rol, 'ACTAS_LEVANTAR_SANCION') ||
            aclService.verificarPermiso(usuario.id_rol, 'QR_ESCANEAR_MOVIL') ||
            aclService.verificarPermiso(usuario.id_rol, 'AUDITORIA_CONSULTAR');

        if (!permitido) {
            return res.status(403).json({
                ok: false,
                error: 'Acceso Denegado (403 Forbidden)',
                mensaje: 'Su rol no cuenta con permisos de fiscalización o auditoría en la Matriz ACL.'
            });
        }

        next();
    } catch (_) {
        return res.status(401).json({ ok: false, error: 'Token inválido.' });
    }
}

module.exports = {
    extraerBearerToken,
    autenticarSolicitud,
    requerirAutenticacion,
    requerirPermiso,
    requerirAccesoFiscalizacion
};
