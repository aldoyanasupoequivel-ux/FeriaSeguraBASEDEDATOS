// ============================================================================
// SERVICIO DE RESERVA CONCURRENTE Y ANTI-ACAPARAMIENTO (FSAH-7)
// Módulo: Reservas y Empadronamiento
// Responsable: Erik Hernando Ayala Cisneros (Dev 4)
// Implementa bloqueo pesimista FOR UPDATE y regla de 1 puesto por DNI
// Alineado con Diccionario de Datos Oficial (Normalización 3FN)
// ============================================================================

const { pool, db } = require('../db');
const auditoriaService = require('./auditoriaService');
const infraccionService = require('./infraccionService');

/**
 * Realiza la reserva atómica de un puesto ferial con control estricto de concurrencia
 * y verificación de la regla anti-acaparamiento (1 puesto por comerciante)
 * 
 * @param {number|string} id_puesto - Identificador único del puesto en catastro
 * @param {number|string} id_comerciante - Identificador único del comerciante empadronado
 * @returns {Promise<Object>} Resultado de la reserva con mensaje oficial y fecha de vencimiento
 */
const reservarPuesto = async (id_puesto, id_comerciante) => {
    const idPuestoNum = parseInt(id_puesto, 10);
    const idComercianteNum = parseInt(id_comerciante, 10);

    if (isNaN(idPuestoNum) || isNaN(idComercianteNum)) {
        throw new Error('Parámetros inválidos: id_puesto e id_comerciante deben ser numéricos.');
    }

    // Regla de sanciones: si tiene infracciones pendientes de pago de otra feria, bloquear nueva postulación
    const puestoTarget = (db.puestos || []).find(p => Number(p.id_puesto) === idPuestoNum);
    const sectorTarget = puestoTarget ? (db.sectores || []).find(s => Number(s.id_sector) === Number(puestoTarget.id_sector)) : null;
    const idFeriaDestino = sectorTarget ? sectorTarget.id_feria : null;
    const pendientes = infraccionService.obtenerInfraccionesPendientesComerciante(idComercianteNum, idFeriaDestino);
    if (pendientes.length > 0) {
        const primera = pendientes[0];
        const montoTxt = Number(primera.monto_multa || 50).toFixed(2);
        const err = new Error(`Tiene una infracción pendiente de pago (${primera.numero_acta} por S/ ${montoTxt}). Debe pagarla y ser validada antes de postular a otra feria.`);
        err.codigo = 'SANCION_PENDIENTE_PAGO';
        err.status = 403;
        throw err;
    }

    const client = await pool.connect();

    try {
        await client.query('BEGIN'); // Inicia la transacción

        // 1. Bloqueo pesimista: Bloquea la fila del puesto para evitar colisiones concurrentes (3FN)
        const puestoResult = await client.query(
            'SELECT estado FROM puestos WHERE id_puesto = $1 FOR UPDATE',
            [idPuestoNum]
        );

        if (puestoResult.rows.length === 0) {
            throw new Error('Puesto no encontrado');
        }

        const puesto = puestoResult.rows[0];

        // 2. Validación de estado para la concurrencia
        if (puesto.estado !== 'DISPONIBLE') {
            await client.query('ROLLBACK');
            throw new Error('El puesto acaba de ser tomado por otro usuario, por favor elija otro espacio disponible');
        }

        // 3. Registrar la reserva en la tabla intermedia transaccional 'reservas' (3FN)
        // Dispara la regla Anti-Acaparamiento si ya existe una reserva activa para este comerciante
        // garantizado por el índice único condicional: uq_un_puesto_activo_por_comerciante
        await client.query(
            `INSERT INTO reservas (id_comerciante, id_puesto, fecha_reserva, fecha_vencimiento_24h, estado_reserva, total_potencia_w) 
             VALUES ($1, $2, NOW(), NOW() + INTERVAL '24 hours', 'PENDIENTE_PAGO', 0)`,
            [idComercianteNum, idPuestoNum]
        );

        // 4. Actualizar el puesto a 'RESERVADO' en la tabla de puestos del catastro (3FN)
        await client.query(
            `UPDATE puestos 
             SET estado = 'RESERVADO' 
             WHERE id_puesto = $1`,
            [idPuestoNum]
        );

        await client.query('COMMIT'); // Confirma la transacción de forma segura

        const fechaVence = new Date(Date.now() + 24 * 60 * 60 * 1000);
        
        auditoriaService.registrarEvento({
            usuario_responsable: `Comerciante #${idComercianteNum}`,
            modulo: 'RESERVAS',
            accion: 'RESERVA_PUESTO_EXITOSA',
            detalle: `Reserva confirmada por 24h para el puesto ID #${idPuestoNum}. Vencimiento: ${fechaVence.toLocaleDateString('es-PE')}`
        });

        return { 
            exito: true, 
            mensaje: 'Reserva confirmada exitosamente por 24 horas',
            id_puesto: idPuestoNum,
            id_comerciante: idComercianteNum,
            fecha_vencimiento_24h: fechaVence.toISOString()
        };

    } catch (error) {
        await client.query('ROLLBACK'); // Revierte los cambios si hay error
        
        // Manejo del error del índice único PostgreSQL (Anti-acaparamiento: 1 puesto por DNI/comerciante)
        if (error.code === '23505' || (error.message && error.message.includes('uq_un_puesto_activo_por_comerciante'))) { 
            auditoriaService.registrarEvento({
                usuario_responsable: `Comerciante #${idComercianteNum}`,
                modulo: 'RESERVAS',
                accion: 'RESERVA_BLOQUEADA_ACAPARAMIENTO',
                detalle: `Intento de reserva múltiple bloqueado por regla anti-acaparamiento (1 puesto por DNI).`
            });
            throw new Error('Límite alcanzado: Cada número de DNI solo puede ser titular de un (1) puesto ferial');
        }
        
        throw error;
    } finally {
        client.release(); // Libera la conexión a la base de datos
    }
};

/**
 * Consulta la reserva activa de un comerciante
 * @param {number|string} id_comerciante 
 */
const obtenerMiReserva = async (id_comerciante) => {
    const idComercianteNum = parseInt(id_comerciante, 10);
    if (isNaN(idComercianteNum)) return null;

    const client = await pool.connect();
    try {
        const res = await client.query(
            "SELECT * FROM reservas WHERE id_comerciante = $1",
            [idComercianteNum]
        );
        return res.rows.length > 0 ? res.rows[0] : null;
    } finally {
        client.release();
    }
};

/**
 * Libera/cancela una reserva activa de un comerciante y devuelve el puesto a DISPONIBLE
 * @param {number|string} id_comerciante 
 */
const cancelarReserva = async (id_comerciante) => {
    const idComercianteNum = parseInt(id_comerciante, 10);
    if (isNaN(idComercianteNum)) {
        throw new Error('Identificador de comerciante inválido.');
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const resRes = await client.query(
            "SELECT * FROM reservas WHERE id_comerciante = $1",
            [idComercianteNum]
        );

        if (resRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return { exito: false, mensaje: 'No cuenta con ninguna reserva activa para cancelar.' };
        }

        const reserva = resRes.rows[0];

        // 1. Cancelar reserva
        await client.query(
            "UPDATE reservas SET estado_reserva = 'CANCELADA' WHERE id_reserva = $1",
            [reserva.id_reserva]
        );

        // 2. Liberar puesto a DISPONIBLE
        await client.query(
            "UPDATE puestos SET estado = 'DISPONIBLE' WHERE id_puesto = $1",
            [reserva.id_puesto]
        );

        await client.query('COMMIT');

        auditoriaService.registrarEvento({
            usuario_responsable: `Comerciante #${idComercianteNum}`,
            modulo: 'RESERVAS',
            accion: 'RESERVA_CANCELADA',
            detalle: `Reserva cancelada voluntariamente, liberando el puesto ID #${reserva.id_puesto}.`
        });

        return {
            exito: true,
            mensaje: 'Reserva cancelada correctamente. El puesto ha sido liberado.',
            id_puesto_liberado: reserva.id_puesto
        };
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
};

module.exports = {
    reservarPuesto,
    obtenerMiReserva,
    cancelarReserva
};
