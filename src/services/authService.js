// ============================================================================
// SERVICIO DE AUTENTICACIÓN UNIFICADA (FSAH-4 / FSAH-15)
// Soporta DNI ciudadano (8 dígitos) y Códigos Institucionales (ADM-XX, FIS-XX)
// Autenticación con PostgreSQL y hashing seguro scrypt (OWASP)
// Con compatibilidad estricta para cuentas semilla demo autorizadas por Aldo
// ============================================================================

const { db } = require('../db');
const aclService = require('./aclService');
const connection = require('../db/connection');
const { verificarPassword } = require('./passwordService');
const securityConfig = require('../config/securityConfig');

// Cuentas semilla conocidas y autorizadas exclusivamente para demostración
const CUENTAS_SEMILLA_DEMO = Object.freeze([
    'superadmin',
    'adm-2026-01',
    'fis-2026-05',
    '45871234'
]);

class AuthService {
    /**
     * Inicio de sesión unificado asíncrono con soporte para PostgreSQL y scrypt.
     * Identifica automáticamente si se trata de un DNI o un Código Institucional.
     *
     * @param {string} identificador - DNI de 8 dígitos o Código Institucional
     * @param {string} password - Contraseña en texto plano enviada por el usuario
     * @returns {Promise<object>} Objeto con token JWT-like, datos de usuario y permisos efectivos
     */
    async login(identificador, password) {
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

        const idLower = idLimpio.toLowerCase();
        let usuario = null;
        let origenPostgreSQL = false;
        let perfilComerciante = null;
        let perfilFuncionario = null;

        // 1. Intentar consultar primeramente en PostgreSQL
        try {
            const sqlUser = `
                SELECT
                    u.id_usuario,
                    u.identificador,
                    u.tipo_identificador,
                    u.password_hash,
                    u.nombres,
                    u.apellidos,
                    u.email,
                    u.id_rol,
                    u.activo,
                    r.nombre_rol
                FROM usuarios u
                INNER JOIN roles r ON u.id_rol = r.id_rol
                WHERE LOWER(u.identificador) = LOWER($1)
                LIMIT 1;
            `;
            const resUser = await connection.query(sqlUser, [idLimpio]);
            if (resUser.rowCount > 0) {
                usuario = resUser.rows[0];
                origenPostgreSQL = true;
            }
        } catch (dbErr) {
            // Compatibilidad para pruebas offline, desarrollo y modo demostración:
            // Permite continuar hacia el fallback de cuentas semilla en memoria ante indisponibilidad de BD local
            const esModoPruebasODemo = !securityConfig.isProduction() && (
                process.env.NODE_ENV === 'test' ||
                process.env.NODE_ENV === 'development' ||
                process.env.MODO_OFFLINE === 'true' ||
                process.env.MODO_DEMO === 'true' ||
                Boolean(process.env.JEST_WORKER_ID) ||
                CUENTAS_SEMILLA_DEMO.includes(idLower) ||
                /^ADM-/i.test(idLower) ||
                /^FIS-/i.test(idLower)
            );

            if (esModoPruebasODemo) {
                usuario = null;
            } else {
                // En entorno de producción estricto: rechazo ante indisponibilidad de PostgreSQL
                console.error('[ERROR] Error de conexión consultando usuario en PostgreSQL:', dbErr.message);
                throw new Error('Error al conectar con la base de datos de autenticación.');
            }
        }

        // 2. Si no se encontró en PostgreSQL, verificar si es una cuenta semilla demo o funcionario de pruebas en memoria (solo fuera de producción)
        if (!usuario && securityConfig.allowDemoSeedPlaintext()) {
            const esSemillaAutorizada = CUENTAS_SEMILLA_DEMO.includes(idLower);
            const esFuncionarioPruebasMemoria = db.usuarios && db.usuarios.some(
                u => u.identificador.toLowerCase() === idLower && u.tipo_identificador === 'CODIGO_INSTITUCIONAL'
            );

            if (esSemillaAutorizada || esFuncionarioPruebasMemoria) {
                const usuarioMem = db.usuarios.find(u => u.identificador.toLowerCase() === idLower);
                if (usuarioMem) {
                    usuario = { ...usuarioMem };
                    origenPostgreSQL = false;
                }
            }
        }

        // 3. Si el usuario no existe ni en PostgreSQL ni en las semillas autorizadas
        if (!usuario) {
            this._registrarAuditoria(idLimpio, 'LOGIN_FALLIDO', `Intento de acceso fallido: Identificador no registrado (${idLimpio}).`);
            throw new Error('Credenciales incorrectas: El usuario o contraseña no coinciden.');
        }

        // 4. Verificación de estado activo (Nunca usar fallback para eludir cuenta inactiva)
        if (!usuario.activo) {
            this._registrarAuditoria(usuario.identificador, 'LOGIN_BLOQUEADO_INACTIVO', `Intento de acceso a cuenta inhabilitada (${usuario.identificador}).`);
            throw new Error('Esta cuenta ha sido inhabilitada por la administración municipal.');
        }

        // 5. Validación de contraseña: scrypt oficial o texto plano para semillas autorizadas
        let passwordValido = false;
        const storedHash = usuario.password_hash || '';

        if (storedHash.startsWith('scrypt$')) {
            // Hash oficial scrypt según lineamientos OWASP
            passwordValido = await verificarPassword(passLimpio, storedHash);
        } else if (securityConfig.allowDemoSeedPlaintext() && (CUENTAS_SEMILLA_DEMO.includes(idLower) || (usuario.tipo_identificador === 'CODIGO_INSTITUCIONAL' && !origenPostgreSQL))) {
            // Compatibilidad EXCLUSIVAMENTE fuera de producción para cuentas semilla y funcionarios de pruebas en memoria
            passwordValido = (storedHash === passLimpio);
        } else {
            // En producción o para usuarios reales en PostgreSQL JAMÁS se valida con texto plano
            passwordValido = false;
        }

        if (!passwordValido) {
            this._registrarAuditoria(usuario.identificador, 'LOGIN_PASSWORD_ERRONEO', `Contraseña incorrecta para el usuario ${usuario.identificador}.`);
            throw new Error('Credenciales incorrectas: El usuario o contraseña no coinciden.');
        }

        // 6. Obtener rol y perfil especializado (Comerciante o Funcionario)
        let nombreRol = usuario.nombre_rol;
        if (!nombreRol) {
            const rolObj = db.roles.find(r => r.id_rol === usuario.id_rol);
            nombreRol = rolObj ? rolObj.nombre_rol : 'DESCONOCIDO';
        }

        // Si es comerciante (rol 4 o DNI_CIUDADANO), cargar su ficha oficial
        if (usuario.id_rol === 4 || usuario.tipo_identificador === 'DNI_CIUDADANO') {
            if (origenPostgreSQL) {
                try {
                    const sqlCom = `
                        SELECT id_comerciante, dni, telefono, direccion, giro_comercial, condicion_sisfoh, fecha_empadronamiento
                        FROM comerciantes
                        WHERE id_usuario = $1
                        LIMIT 1;
                    `;
                    const resCom = await connection.query(sqlCom, [usuario.id_usuario]);
                    if (resCom.rowCount > 0) {
                        perfilComerciante = resCom.rows[0];
                    }
                } catch (comErr) {
                    console.error('[WARN] No se pudo cargar perfil de comerciante en PostgreSQL:', comErr.message);
                }
            }

            if (!perfilComerciante && db.comerciantes) {
                perfilComerciante = db.comerciantes.find(c => c.dni === usuario.identificador || c.id_usuario === usuario.id_usuario);
            }

            // Sincronizar por DNI único evitando colisión de id_comerciante entre PostgreSQL y memoria
            let fichaSincronizada = null;
            if (db.comerciantes) {
                const dniObjetivo = perfilComerciante ? perfilComerciante.dni : usuario.identificador;
                fichaSincronizada = db.comerciantes.find(c => c.dni === dniObjetivo);

                if (!fichaSincronizada && perfilComerciante) {
                    const idEnConflicto = db.comerciantes.some(
                        c => c.id_comerciante === perfilComerciante.id_comerciante && c.dni !== dniObjetivo
                    );
                    const idUnico = idEnConflicto
                        ? Math.max(1000, ...db.comerciantes.map(c => c.id_comerciante || 0)) + 1
                        : perfilComerciante.id_comerciante;

                    fichaSincronizada = {
                        ...perfilComerciante,
                        id_comerciante: idUnico,
                        id_usuario: usuario.id_usuario,
                        nombres: usuario.nombres,
                        apellidos: usuario.apellidos
                    };
                    db.comerciantes.push(fichaSincronizada);
                } else if (fichaSincronizada) {
                    fichaSincronizada.nombres = usuario.nombres;
                    fichaSincronizada.apellidos = usuario.apellidos;
                    if (perfilComerciante && perfilComerciante.giro_comercial) {
                        fichaSincronizada.giro_comercial = perfilComerciante.giro_comercial;
                    }
                }
                if (fichaSincronizada) {
                    perfilComerciante = fichaSincronizada;
                }
            }
            if (db.usuarios && !db.usuarios.some(u => u.identificador === usuario.identificador)) {
                db.usuarios.push({ ...usuario });
            }
        }

        // Si es funcionario, cargar su perfil institucional
        if (usuario.tipo_identificador === 'CODIGO_INSTITUCIONAL') {
            if (origenPostgreSQL) {
                try {
                    const sqlFunc = `
                        SELECT codigo_institucional, area_municipal, cargo
                        FROM funcionarios_perfil
                        WHERE id_usuario = $1
                        LIMIT 1;
                    `;
                    const resFunc = await connection.query(sqlFunc, [usuario.id_usuario]);
                    if (resFunc.rowCount > 0) {
                        perfilFuncionario = resFunc.rows[0];
                    }
                } catch (funcErr) {
                    console.error('[WARN] No se pudo cargar perfil de funcionario en PostgreSQL:', funcErr.message);
                }
            }

            if (!perfilFuncionario && db.funcionarios_perfil) {
                perfilFuncionario = db.funcionarios_perfil.find(f => f.id_usuario === usuario.id_usuario);
            }
        }

        // 7. Permisos efectivos en tiempo real desde la Matriz ACL
        const permisosEfectivos = aclService.obtenerPermisosEfectivos(usuario.id_rol);

        // 8. Auditoría de inicio de sesión exitoso
        this._registrarAuditoria(usuario.identificador, 'LOGIN_EXITOSO', `Inicio de sesión exitoso como ${nombreRol} (${usuario.tipo_identificador}).`);

        // 9. Token de sesión con id_comerciante único y aislado por ciudadano
        const idComerciante = perfilComerciante ? perfilComerciante.id_comerciante : undefined;
        const token = Buffer.from(JSON.stringify({
            id_usuario: usuario.id_usuario,
            identificador: usuario.identificador,
            id_rol: usuario.id_rol,
            id_comerciante: idComerciante,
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
                rol: nombreRol,
                funcionario: perfilFuncionario ? {
                    codigo_institucional: perfilFuncionario.codigo_institucional,
                    area_municipal: perfilFuncionario.area_municipal,
                    cargo: perfilFuncionario.cargo
                } : null,
                comerciante: perfilComerciante ? {
                    id_comerciante: perfilComerciante.id_comerciante,
                    dni: perfilComerciante.dni,
                    giro_comercial: perfilComerciante.giro_comercial,
                    condicion_sisfoh: perfilComerciante.condicion_sisfoh
                } : null
            },
            permisos: permisosEfectivos
        };
    }

    _registrarAuditoria(usuarioResponsable, accion, detalle) {
        if (db.auditoria_seguridad) {
            db.auditoria_seguridad.push({
                id_auditoria: db.auditoria_seguridad.length + 1,
                usuario_responsable: usuarioResponsable,
                accion,
                detalle,
                ip_origen: '127.0.0.1',
                fecha_hora: new Date()
            });
        }
    }

    /**
     * Genera un token base64 para sesiones y pruebas
     */
    generarToken(payload) {
        return Buffer.from(JSON.stringify({
            ...payload,
            exp: payload.exp || Date.now() + 8 * 60 * 60 * 1000
        })).toString('base64');
    }

    /**
     * Verifica y decodifica un token
     */
    verificarToken(token) {
        try {
            if (!token) return null;
            const payload = JSON.parse(Buffer.from(token, 'base64').toString('utf8'));
            if (payload.exp && Date.now() > payload.exp) return null;
            return payload;
        } catch {
            return null;
        }
    }

    /**
     * Middleware de verificación de permisos ACL en tiempo real
     */
    verificarAutorizacion(id_rol, clave_permiso) {
        return aclService.verificarPermiso(id_rol, clave_permiso);
    }
}

module.exports = new AuthService();
