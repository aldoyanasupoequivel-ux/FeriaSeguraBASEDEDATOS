const pool = require('./db'); // Importa la conexión a PostgreSQL configurada por tu equipo

const reservarPuesto = async (id_puesto, dni_comerciante) => {
    const client = await pool.connect();

    try {
        await client.query('BEGIN'); // Inicia la transacción

        // 1. Bloqueo pesimista: Bloquea la fila del puesto para evitar colisiones concurrentes
        const puestoResult = await client.query(
            'SELECT estado FROM puestos_feria WHERE id_puesto = $1 FOR UPDATE',
            [id_puesto]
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

        // 3. Actualizar el puesto a RESERVADO
        await client.query(
            `UPDATE puestos_feria 
             SET estado = 'RESERVADO', dni_comerciante = $1, fecha_reserva = NOW() 
             WHERE id_puesto = $2`,
            [dni_comerciante, id_puesto]
        );

        await client.query('COMMIT'); // Confirma la transacción de forma segura
        return { exito: true, mensaje: 'Reserva confirmada exitosamente por 24 horas' };

    } catch (error) {
        await client.query('ROLLBACK'); // Revierte los cambios si hay error
        
        // Manejo del error del índice único (Anti-acaparamiento: 1 puesto por DNI)
        if (error.code === '23505') { 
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