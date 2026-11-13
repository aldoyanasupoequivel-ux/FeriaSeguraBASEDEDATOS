// ============================================================================
// SERVICIO DE RESERVA CONCURRENTE Y ANTI-ACAPARAMIENTO (FSAH-7)
// Módulo: Reservas y Empadronamiento
// Responsable: Erik Hernando Ayala Cisneros (Dev 4)
// Implementa bloqueo pesimista FOR UPDATE y regla de 1 puesto por DNI
// Alineado con Diccionario de Datos Oficial (Normalización 3FN)
// ============================================================================

const { pool, db } = require('../db');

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
            throw new Error('Límite alcanzado: Cada número de DNI solo puede ser titular de un (1) puesto ferial');
        }
        
        throw error;
    } finally {
        client.release(); // Libera la conexión a la base de datos
    }
};

module.exports = {
    reservarPuesto
};
