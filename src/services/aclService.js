// ============================================================================
// SERVICIO DE GESTIÓN DE LA MATRIZ ACL Y FUNCIONARIOS (FSAH-4)
// ============================================================================

const { db } = require('../db');

class AclService {
    /**
     * Retorna la matriz completa estructurada para la visualización en la UI
     * Filas: Roles | Columnas: Permisos agrupados por módulo | Celdas: Switches ON/OFF
     */
    obtenerMatriz() {
        // Agrupar permisos por módulo
        const modulos = {};
        db.permisos.forEach(p => {
            if (!modulos[p.modulo]) {
                modulos[p.modulo] = [];
            }
            modulos[p.modulo].push(p);
        });

        // Mapear cada rol con el estado de cada uno de sus permisos
        const filas = db.roles.map(rol => {
            const permisosRol = {};
            db.permisos.forEach(p => {
                const celda = db.matriz_acl_rol.find(
                    m => m.id_rol === rol.id_rol && m.id_permiso === p.id_permiso
                );
                permisosRol[p.clave_permiso] = {
                    id_permiso: p.id_permiso,
                    estado: celda ? celda.estado_switch : false,
                    modificado_por: celda ? celda.modificado_por : null,
                    actualizado_en: celda ? celda.actualizado_en : null
                };
            });

            return {
                id_rol: rol.id_rol,
                nombre_rol: rol.nombre_rol,
                descripcion: rol.descripcion,
                permisos: permisosRol
            };
        });

        return {
            roles: db.roles,
            modulos: modulos,
            permisos: db.permisos,
            filas: filas
        };
    }

    /**
     * Alterna (toggle) el estado ON/OFF de un permiso para un rol específico
     * Esta función responde al clic de los switches del Superadministrador
     */
    togglePermiso(id_rol, id_permiso, usuario_responsable = 'superadmin') {
        const idRolNum = parseInt(id_rol, 10);
        const idPermisoNum = parseInt(id_permiso, 10);

        const celda = db.matriz_acl_rol.find(
            m => m.id_rol === idRolNum && m.id_permiso === idPermisoNum
        );

        if (!celda) {
            throw new Error(`No se encontró la celda para Rol ${idRolNum} y Permiso ${idPermisoNum}`);
        }

        // Regla de seguridad: El SUPERADMIN no puede revocar su propio acceso a gestionar la matriz
        if (idRolNum === 1 && idPermisoNum === 1) {
            throw new Error('Por seguridad, no se puede revocar el permiso de gestión ACL al Superadministrador.');
        }

        // Cambiar el valor booleano
        celda.estado_switch = !celda.estado_switch;
        celda.modificado_por = usuario_responsable;
        celda.actualizado_en = new Date();

        const rolObj = db.roles.find(r => r.id_rol === idRolNum);
        const permObj = db.permisos.find(p => p.id_permiso === idPermisoNum);

        // Registrar en la auditoría inmutable
        const nuevoIdAudit = db.auditoria_seguridad.length + 1;
        db.auditoria_seguridad.push({
            id_auditoria: nuevoIdAudit,
            usuario_responsable: usuario_responsable,
            accion: 'TOGGLE_PERMISO_ACL',
            detalle: `Permiso '${permObj ? permObj.clave_permiso : idPermisoNum}' cambiado a [${celda.estado_switch ? 'ACTIVO' : 'REVOCADO'}] para el rol '${rolObj ? rolObj.nombre_rol : idRolNum}'.`,
            ip_origen: '127.0.0.1',
            fecha_hora: new Date()
        });

        return {
            id_rol: idRolNum,
            id_permiso: idPermisoNum,
            nuevo_estado: celda.estado_switch,
            rol: rolObj ? rolObj.nombre_rol : null,
            permiso: permObj ? permObj.clave_permiso : null
        };
    }

    /**
     * Valida en tiempo real si un rol tiene activo un permiso específico
     */
    verificarPermiso(id_rol, clave_permiso) {
        const rolNum = parseInt(id_rol, 10);
        const permObj = db.permisos.find(p => p.clave_permiso === clave_permiso);

        if (!permObj) return false;

        const celda = db.matriz_acl_rol.find(
            m => m.id_rol === rolNum && m.id_permiso === permObj.id_permiso
        );

        return celda ? celda.estado_switch : false;
    }

    /**
     * Retorna todos los permisos activos para un usuario según su rol
     */
    obtenerPermisosEfectivos(id_rol) {
        const rolNum = parseInt(id_rol, 10);
        const permisosActivos = [];

        db.permisos.forEach(p => {
            const celda = db.matriz_acl_rol.find(
                m => m.id_rol === rolNum && m.id_permiso === p.id_permiso
            );
            if (celda && celda.estado_switch) {
                permisosActivos.push(p.clave_permiso);
            }
        });

        return permisosActivos;
    }

    /**
     * Da de alta a un nuevo funcionario municipal y genera automáticamente su Código Institucional
     * Ej: ADM-2026-02, FIS-2026-06
     */
    crearFuncionario({ nombres, apellidos, email, id_rol, area_municipal, cargo, password, creado_por = 'superadmin' }) {
        const rolNum = parseInt(id_rol, 10);
        const rolObj = db.roles.find(r => r.id_rol === rolNum);

        if (!rolObj || (rolNum !== 2 && rolNum !== 3)) {
            throw new Error('Solo se pueden crear funcionarios con rol ADMIN_MUNICIPAL o FISCALIZADOR.');
        }

        const passInicial = password !== undefined && password !== null && String(password) !== ''
            ? String(password)
            : 'Muni2026#';
        if (passInicial.length < 8) {
            throw new Error('La contraseña debe contener al menos 8 caracteres.');
        }

        // Generar correlativo institucional
        const prefijo = rolNum === 2 ? 'ADM' : 'FIS';
        const year = new Date().getFullYear();
        const correlativo = String(db.funcionarios_perfil.length + 1).padStart(2, '0');
        const codigoInstitucional = `${prefijo}-${year}-${correlativo}`;

        const nuevoIdUsuario = db.usuarios.length + 1;
        const nuevoUsuario = {
            id_usuario: nuevoIdUsuario,
            identificador: codigoInstitucional,
            tipo_identificador: 'CODIGO_INSTITUCIONAL',
            password_hash: passInicial,
            nombres: nombres.trim(),
            apellidos: apellidos.trim(),
            email: email ? email.trim() : `${codigoInstitucional.toLowerCase()}@munihuamanga.gob.pe`,
            id_rol: rolNum,
            activo: true,
            creado_en: new Date()
        };

        db.usuarios.push(nuevoUsuario);

        const nuevoIdFuncionario = db.funcionarios_perfil.length + 1;
        const nuevoPerfil = {
            id_funcionario: nuevoIdFuncionario,
            id_usuario: nuevoIdUsuario,
            codigo_institucional: codigoInstitucional,
            area_municipal: area_municipal.trim(),
            cargo: cargo.trim(),
            fecha_contratacion: new Date().toISOString().split('T')[0]
        };

        db.funcionarios_perfil.push(nuevoPerfil);

        // Registro de auditoría
        db.auditoria_seguridad.push({
            id_auditoria: db.auditoria_seguridad.length + 1,
            usuario_responsable: creado_por,
            accion: 'ALTA_FUNCIONARIO_MUNICIPAL',
            detalle: `Se dio de alta al funcionario ${nombres} ${apellidos} con Código Institucional ${codigoInstitucional} (Rol: ${rolObj.nombre_rol}).`,
            ip_origen: '127.0.0.1',
            fecha_hora: new Date()
        });

        return {
            id_usuario: nuevoIdUsuario,
            codigo_institucional: codigoInstitucional,
            nombres: nuevoUsuario.nombres,
            apellidos: nuevoUsuario.apellidos,
            rol: rolObj.nombre_rol,
            cargo: nuevoPerfil.cargo,
            area_municipal: nuevoPerfil.area_municipal
        };
    }

    obtenerAuditoria() {
        return [...db.auditoria_seguridad].reverse();
    }
}

module.exports = new AclService();
