// ============================================================================
// SERVICIO DE COMERCIANTES Y EMPADRONAMIENTO (FSAH-6 / FSAH-15)
// Historia: FSAH-6 (HU-03) | Subtareas: FSAH-14, FSAH-15
// Modulo: Empadronamiento Digital Ciudadano
// Entidad: Municipalidad Provincial de Huamanga
// ============================================================================

const connection = require('../db/connection');
const auditoriaService = require('./auditoriaService');
const { hashearPassword, validarPoliticaPassword } = require('./passwordService');

// Categorías de giros comerciales documentadas para el proyecto FeriaSegura
const GIROS_PERMITIDOS = Object.freeze([
    'ARTESANIAS',
    'TEXTILES',
    'GASTRONOMIA',
    'BAZAR',
    'OTROS'
]);

// Longitudes maximas definidas en el esquema relacional de PostgreSQL
const LIMITES_ESQUEMA = Object.freeze({
    DNI_LONGITUD: 8,
    NOMBRES_MAX: 80,
    APELLIDOS_MAX: 80,
    TELEFONO_MAX: 15,
    DIRECCION_MAX: 150,
    GIRO_MAX: 60
});

// Mensaje oficial exigido por los criterios de aceptacion en Jira
const MENSAJE_DNI_DUPLICADO = 'El DNI ingresado ya cuenta con un registro activo en el sistema';

/**
 * Valida si un valor cumple estrictamente la estructura formal de un DNI peruano:
 * - Debe ser de tipo string primitivo.
 * - Debe tener exactamente 8 caracteres.
 * - Debe estar compuesto exclusivamente por dígitos numéricos ASCII (0-9).
 * - Conserva y valida ceros iniciales (ej. '01234567').
 * - Rechaza letras, espacios, caracteres especiales, saltos de línea y dígitos no ASCII.
 * - Rechaza valores nulos, indefinidos, números, arreglos u objetos.
 *
 * @param {any} dni - Valor a evaluar
 * @returns {boolean} true si el formato es estrictamente válido, false en caso contrario
 */
function validarFormatoDni(dni) {
    // 1. Verificación estricta de tipo de dato: solo acepta string primitivo
    if (typeof dni !== 'string') {
        return false;
    }

    // 2. Verificación de longitud exacta: exactamente 8 caracteres
    if (dni.length !== 8) {
        return false;
    }

    // 3. Verificación de dígitos numéricos ASCII puros (del 0 al 9)
    // El patrón ^[0-9]{8}$ con anclas de inicio y fin garantiza que:
    // - No existan espacios en blanco al inicio, al final ni intermedios.
    // - No existan letras ni caracteres especiales (guiones, símbolos).
    // - No existan saltos de línea (\n, \r).
    // - No se acepten dígitos no ASCII (como dígitos arábigos o fullwidth unicode).
    return /^[0-9]{8}$/.test(dni);
}

/**
 * Valida integralmente el conjunto de datos requeridos para el empadronamiento de un comerciante.
 * No normaliza silenciosamente ni recorta contraseñas.
 *
 * @param {object} datos - Objeto con datos del formulario de empadronamiento
 * @returns {{ valido: boolean, errores: string[] }}
 */
function validarDatosRegistro(datos) {
    const errores = [];

    if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
        return { valido: false, errores: ['Los datos de registro deben ser un objeto válido.'] };
    }

    // 1. Validacion de DNI
    if (!validarFormatoDni(datos.dni)) {
        errores.push('El DNI debe contener exactamente 8 dígitos numéricos.');
    }

    // 2. Validacion de Nombres
    if (typeof datos.nombres !== 'string' || datos.nombres.trim().length === 0) {
        errores.push('Los nombres son obligatorios y no pueden estar vacíos.');
    } else if (datos.nombres.length > LIMITES_ESQUEMA.NOMBRES_MAX) {
        errores.push(`Los nombres no deben superar los ${LIMITES_ESQUEMA.NOMBRES_MAX} caracteres.`);
    }

    // 3. Validacion de Apellidos
    if (typeof datos.apellidos !== 'string' || datos.apellidos.trim().length === 0) {
        errores.push('Los apellidos son obligatorios y no pueden estar vacíos.');
    } else if (datos.apellidos.length > LIMITES_ESQUEMA.APELLIDOS_MAX) {
        errores.push(`Los apellidos no deben superar los ${LIMITES_ESQUEMA.APELLIDOS_MAX} caracteres.`);
    }

    // 4. Validacion de Telefono
    if (typeof datos.telefono !== 'string' || datos.telefono.trim().length === 0) {
        errores.push('El teléfono es obligatorio y no puede estar vacío.');
    } else if (datos.telefono.length > LIMITES_ESQUEMA.TELEFONO_MAX) {
        errores.push(`El teléfono no debe superar los ${LIMITES_ESQUEMA.TELEFONO_MAX} caracteres.`);
    }

    // 5. Validacion de Direccion
    if (typeof datos.direccion !== 'string' || datos.direccion.trim().length === 0) {
        errores.push('La dirección es obligatoria y no puede estar vacía.');
    } else if (datos.direccion.length > LIMITES_ESQUEMA.DIRECCION_MAX) {
        errores.push(`La dirección no debe superar los ${LIMITES_ESQUEMA.DIRECCION_MAX} caracteres.`);
    }

    // 6. Validacion de Giro Comercial
    if (typeof datos.giro_comercial !== 'string' || !GIROS_PERMITIDOS.includes(datos.giro_comercial)) {
        errores.push(`El giro comercial debe ser uno de los permitidos: ${GIROS_PERMITIDOS.join(', ')}.`);
    }

    // 7. Validacion de Contraseña (politica de seguridad)
    const validacionPassword = validarPoliticaPassword(datos.password);
    if (!validacionPassword.valido) {
        errores.push(validacionPassword.mensaje);
    }

    return {
        valido: errores.length === 0,
        errores
    };
}

/**
 * Consulta la disponibilidad de un DNI en las tablas de usuarios y comerciantes.
 * Si el formato del DNI es inválido, arroja un error controlado con código INVALID_DNI_FORMAT
 * sin realizar consultas a la base de datos.
 *
 * @param {string} dni - DNI de 8 dígitos a consultar
 * @param {import('pg').PoolClient} [client] - Cliente transaccional opcional
 * @returns {Promise<{ existeEnComerciantes: boolean, existeEnUsuarios: boolean, existe: boolean, usuario?: object }>}
 */
async function existeDni(dni, client = null) {
    if (!validarFormatoDni(dni)) {
        const error = new Error('El formato del DNI debe ser exactamente de 8 dígitos numéricos.');
        error.code = 'INVALID_DNI_FORMAT';
        throw error;
    }

    const ejecutor = client ? client.query.bind(client) : connection.query;

    // Consulta atomica en un unico snapshot MVCC para evitar lecturas inconsistentes en concurrencia
    const sqlVerificacion = `
        SELECT
            (SELECT id_comerciante FROM comerciantes WHERE dni = $1 LIMIT 1) AS id_comerciante,
            (SELECT id_usuario FROM usuarios WHERE identificador = $1 LIMIT 1) AS id_usuario,
            (SELECT activo FROM usuarios WHERE identificador = $1 LIMIT 1) AS activo;
    `;

    const res = await ejecutor(sqlVerificacion, [dni]);
    const row = res.rows && res.rows.length > 0 ? res.rows[0] : {};

    const existeEnComerciantes = row.id_comerciante !== null && row.id_comerciante !== undefined;
    const existeEnUsuarios = row.id_usuario !== null && row.id_usuario !== undefined;
    const usuarioEncontrado = existeEnUsuarios ? { id_usuario: row.id_usuario, activo: row.activo } : null;

    return {
        existeEnComerciantes,
        existeEnUsuarios,
        existe: existeEnComerciantes || existeEnUsuarios,
        usuario: usuarioEncontrado
    };
}

/**
 * Obtiene la ficha completa de un comerciante empadronado a partir de su DNI.
 * Omite deliberadamente contraseñas y hashes de seguridad.
 *
 * @param {string} dni - DNI de 8 dígitos
 * @returns {Promise<object|null>} Ficha del comerciante o null si no existe
 */
async function obtenerPorDni(dni) {
    if (!validarFormatoDni(dni)) {
        return null;
    }

    const sql = `
        SELECT
            c.id_comerciante,
            c.id_usuario,
            c.dni,
            u.nombres,
            u.apellidos,
            u.email,
            c.telefono,
            c.direccion,
            c.giro_comercial,
            c.condicion_sisfoh,
            c.fecha_empadronamiento,
            u.activo,
            r.nombre_rol
        FROM comerciantes c
        INNER JOIN usuarios u ON c.id_usuario = u.id_usuario
        INNER JOIN roles r ON u.id_rol = r.id_rol
        WHERE c.dni = $1;
    `;

    const res = await connection.query(sql, [dni]);
    if (res.rowCount === 0) {
        return null;
    }

    return res.rows[0];
}

/**
 * Registra de manera atomica una cuenta ciudadana en 'usuarios' y su ficha oficial en 'comerciantes'.
 * Utiliza una unica transaccion SQL con el cliente del pool (BEGIN ... COMMIT / ROLLBACK).
 *
 * @param {object} datos - Datos del comerciante a empadronar
 * @returns {Promise<object>} Ficha resultante del empadronamiento
 */
async function registrarComerciante(datos) {
    // 1. Validacion exhaustiva de datos de entrada
    const validacion = validarDatosRegistro(datos);
    if (!validacion.valido) {
        const error = new Error(validacion.errores.join(' '));
        error.code = 'VALIDATION_ERROR';
        error.detalles = validacion.errores;
        throw error;
    }

    // 2. Generar el hash seguro de la contraseña mediante scrypt asincrono
    const passwordHash = await hashearPassword(datos.password);

    // 3. Adquirir cliente dedicado del pool para control transaccional
    const client = await connection.getClient();
    let errorEnRollback = false;

    try {
        // 4. Iniciar transaccion atomica
        await client.query('BEGIN');

        // 5. Verificacion previa en ambas tablas dentro de la transaccion
        const disponibilidad = await existeDni(datos.dni, client);

        // Caso C: Cuenta inactiva (usuario existente desactivado previamente)
        // No se permite reactivacion automatica ni sobrescritura de credenciales
        if (disponibilidad.usuario && disponibilidad.usuario.activo === false) {
            const errInactivo = new Error('La cuenta asociada al DNI ingresado se encuentra inactiva. Comuníquese con la administración municipal para su reactivación.');
            errInactivo.code = 'INACTIVE_ACCOUNT';
            throw errInactivo;
        }

        // Caso A: Comerciante activo con ficha existente (criterio oficial Jira)
        if (disponibilidad.existeEnComerciantes) {
            const errDuplicado = new Error(MENSAJE_DNI_DUPLICADO);
            errDuplicado.code = 'DUPLICATE_DNI';
            throw errDuplicado;
        }

        // Caso B: Usuario existente sin ficha de comerciante (activo)
        if (disponibilidad.existeEnUsuarios) {
            const errConflicto = new Error('El DNI ingresado ya se encuentra registrado como usuario del sistema. Requiere asociar la ficha mediante un flujo autenticado.');
            errConflicto.code = 'USER_EXISTS_NO_MERCHANT';
            throw errConflicto;
        }

        // 6. Obtener dinamicamente el id_rol para COMERCIANTE
        const rolRes = await client.query(
            "SELECT id_rol FROM roles WHERE nombre_rol = 'COMERCIANTE' LIMIT 1;"
        );
        if (rolRes.rowCount === 0) {
            throw new Error('No se encontró el rol COMERCIANTE configurado en el catálogo.');
        }
        const idRolComerciante = rolRes.rows[0].id_rol;

        // 7. Insertar cuenta de usuario ciudadano
        const insertUserSql = `
            INSERT INTO usuarios (
                identificador, tipo_identificador, password_hash, nombres, apellidos, id_rol, activo
            ) VALUES (
                $1, 'DNI_CIUDADANO', $2, $3, $4, $5, TRUE
            ) RETURNING id_usuario;
        `;
        const userRes = await client.query(insertUserSql, [
            datos.dni,
            passwordHash,
            datos.nombres.trim(),
            datos.apellidos.trim(),
            idRolComerciante
        ]);
        const idUsuario = userRes.rows[0].id_usuario;

        // 8. Insertar ficha de comerciante con el mismo DNI
        // Omitir deliberadamente condicion_sisfoh para aplicar siempre el DEFAULT 'NO_EVALUADO'
        // El registro publico no permite que el usuario manipule su condicion socioeconomica
        const insertComercianteSql = `
            INSERT INTO comerciantes (
                id_usuario, dni, telefono, direccion, giro_comercial
            ) VALUES (
                $1, $2, $3, $4, $5
            ) RETURNING id_comerciante, fecha_empadronamiento, condicion_sisfoh;
        `;
        const comercianteRes = await client.query(insertComercianteSql, [
            idUsuario,
            datos.dni,
            datos.telefono.trim(),
            datos.direccion.trim(),
            datos.giro_comercial
        ]);
        const { id_comerciante, fecha_empadronamiento, condicion_sisfoh } = comercianteRes.rows[0];

        // 9. Confirmar transaccion
        await client.query('COMMIT');

        auditoriaService.registrarEvento({
            usuario_responsable: datos.dni,
            modulo: 'EMPADRONAMIENTO',
            accion: 'EMPADRONAMIENTO_CIUDADANO',
            detalle: `Ciudadano ${datos.nombres.trim()} ${datos.apellidos.trim()} empadronado exitosamente con DNI ${datos.dni} en giro ${datos.giro_comercial}.`
        });

        // 10. Retornar datos seguros sin exponer contraseñas
        return {
            id_comerciante,
            id_usuario: idUsuario,
            dni: datos.dni,
            nombres: datos.nombres.trim(),
            apellidos: datos.apellidos.trim(),
            telefono: datos.telefono.trim(),
            direccion: datos.direccion.trim(),
            giro_comercial: datos.giro_comercial,
            condicion_sisfoh,
            fecha_empadronamiento,
            mensaje: 'Comerciante empadronado exitosamente.'
        };

    } catch (err) {
        // En caso de cualquier error, revertir de forma segura
        try {
            await client.query('ROLLBACK');
        } catch (rollbackErr) {
            errorEnRollback = true;
            console.error('[ERROR] Error durante ROLLBACK:', rollbackErr.message);
        }

        // Mapeo especializado de violaciones de integridad relacional (PostgreSQL SQLSTATE)
        if (err.code === '23505') {
            if (err.constraint === 'comerciantes_dni_key' || err.constraint === 'usuarios_identificador_key') {
                const errorDni = new Error(MENSAJE_DNI_DUPLICADO);
                errorDni.code = 'DUPLICATE_DNI';
                errorDni.constraint = err.constraint;
                throw errorDni;
            }
            if (err.constraint === 'comerciantes_id_usuario_key') {
                const errorUsuario = new Error('El usuario ya cuenta con una ficha de comerciante registrada.');
                errorUsuario.code = 'DUPLICATE_USER_MERCHANT';
                errorUsuario.constraint = err.constraint;
                throw errorUsuario;
            }
        }

        if (err.code === '23514') {
            if (err.constraint === 'chk_comerciantes_dni_formato') {
                const errorFmt = new Error('El formato del DNI debe ser exactamente de 8 dígitos numéricos.');
                errorFmt.code = 'INVALID_DNI_FORMAT';
                throw errorFmt;
            }
            if (err.constraint === 'chk_comerciantes_giro') {
                const errorGiro = new Error('El giro comercial no está dentro de los permitidos por la Municipalidad.');
                errorGiro.code = 'INVALID_GIRO';
                throw errorGiro;
            }
        }

        throw err;
    } finally {
        // Si el ROLLBACK fallo, descartar la conexion dañada del pool pasando true
        if (client) {
            client.release(errorEnRollback ? true : undefined);
        }
    }
}

module.exports = {
    validarFormatoDni,
    validarDatosRegistro,
    existeDni,
    obtenerPorDni,
    registrarComerciante,
    GIROS_PERMITIDOS,
    LIMITES_ESQUEMA,
    MENSAJE_DNI_DUPLICADO
};
