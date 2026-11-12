// ============================================================================
// SERVICIO DE AUTENTICACIÓN UNIFICADA (FSAH-4)
// Soporta DNI ciudadano (8 dígitos) y Códigos Institucionales (ADM-XX, FIS-XX)
// ============================================================================

const { db } = require('../db');
const aclService = require('./aclService');

class AuthService {
    /**
     * Inicio de sesión unificado sin pestañas tontas de roles
     * Identifica automáticamente si se trata de un DNI o un Código Institucional
     */
    login(identificador, password) {
        if (!identificador || !password) {
            throw new Error('Debe proporcionar su identificador (DNI o Código Institucional) y contraseña.');
        }

        const idLimpio = String(identificador).trim();
        const passLimpio = String(password).trim();

        // VALIDACIÓN DE SEGURIDAD ESTRICTA (Defensa en Profundidad)
        // 1. Longitud límite: DNI (8 dígitos) o Códigos institucionales (máximo 15 caracteres)
        if (idLimpio.length < 4 || idLimpio.length > 15) {
            throw new Error('Identificador no válido: Debe ser un DNI de 8 dígitos numéricos o un Código Institucional válido (máx. 15 caracteres).');
        }

        // 2. Caracteres permitidos: Solo alfanuméricos y guiones (evita inyecciones)
        if (!/^[a-zA-Z0-9-]+$/.test(idLimpio)) {
            throw new Error('Identificador contiene caracteres inválidos. Solo se permiten números, letras y guiones.');
        }

        // 3. Si son solo dígitos, DEBE ser exactamente de 8 números (Formato DNI peruano)
        if (/^\d+$/.test(idLimpio) && idLimpio.length !== 8) {
            throw new Error(`El DNI ingresado tiene ${idLimpio.length} dígitos. Debe tener exactamente 8 dígitos.`);
        }

        // Buscar al usuario por su identificador único (ignora mayúsculas/minúsculas para códigos)
        const usuario = db.usuarios.find(
            u => u.identificador.toLowerCase() === idLimpio.toLowerCase()
        );

        if (!usuario) {
            // Auditoría de intento fallido
            db.auditoria_seguridad.push({
                id_auditoria: db.auditoria_seguridad.length + 1,
                usuario_responsable: idLimpio,
                accion: 'LOGIN_FALLIDO',
                detalle: `Intento de acceso fallido: Identificador no registrado (${idLimpio}).`,
                ip_origen: '127.0.0.1',
                fecha_hora: new Date()
            });
            throw new Error('Credenciales incorrectas: El usuario o contraseña no coinciden.');
        }

        if (!usuario.activo) {
            throw new Error('Esta cuenta ha sido inhabilitada por la administración municipal.');
        }

        // Validación de contraseña
        if (usuario.password_hash !== passLimpio) {
            db.auditoria_seguridad.push({
                id_auditoria: db.auditoria_seguridad.length + 1,
                usuario_responsable: usuario.identificador,
                accion: 'LOGIN_PASSWORD_ERRONEO',
                detalle: `Contraseña incorrecta para el usuario ${usuario.identificador}.`,
                ip_origen: '127.0.0.1',
                fecha_hora: new Date()
            });
            throw new Error('Credenciales incorrectas: El usuario o contraseña no coinciden.');
        }

        // Obtener rol y permisos efectivos en tiempo real desde la Matriz ACL
        const rolObj = db.roles.find(r => r.id_rol === usuario.id_rol);
        const permisosEfectivos = aclService.obtenerPermisosEfectivos(usuario.id_rol);

        // Si es funcionario, anexar su información laboral
        let perfilFuncionario = null;
        if (usuario.tipo_identificador === 'CODIGO_INSTITUCIONAL') {
            perfilFuncionario = db.funcionarios_perfil.find(f => f.id_usuario === usuario.id_usuario);
        }

        // Auditoría de login exitoso
        db.auditoria_seguridad.push({
            id_auditoria: db.auditoria_seguridad.length + 1,
            usuario_responsable: usuario.identificador,
            accion: 'LOGIN_EXITOSO',
            detalle: `Inicio de sesión exitoso como ${rolObj ? rolObj.nombre_rol : 'USUARIO'} (${usuario.tipo_identificador}).`,
            ip_origen: '127.0.0.1',
            fecha_hora: new Date()
        });

        // Token de sesión simulado (para demo universitaria limpia)
        const token = Buffer.from(JSON.stringify({
            id_usuario: usuario.id_usuario,
            identificador: usuario.identificador,
            id_rol: usuario.id_rol,
            exp: Date.now() + 8 * 60 * 60 * 1000 // 8 horas
        })).toString('base64');

        return {
            token,
            usuario: {
                id_usuario: usuario.id_usuario,
                identificador: usuario.identificador,
                tipo_identificador: usuario.tipo_identificador,
                nombres: usuario.nombres,
                apellidos: usuario.apellidos,
                nombre_completo: `${usuario.nombres} ${usuario.apellidos}`,
                email: usuario.email,
                id_rol: usuario.id_rol,
                rol: rolObj ? rolObj.nombre_rol : 'DESCONOCIDO',
                funcionario: perfilFuncionario ? {
                    codigo_institucional: perfilFuncionario.codigo_institucional,
                    area_municipal: perfilFuncionario.area_municipal,
                    cargo: perfilFuncionario.cargo
                } : null
            },
            permisos: permisosEfectivos
        };
    }

    /**
     * Middleware de verificación de permisos ACL en tiempo real
     */
    verificarAutorizacion(id_rol, clave_permiso) {
        return aclService.verificarPermiso(id_rol, clave_permiso);
    }
}

module.exports = new AuthService();

