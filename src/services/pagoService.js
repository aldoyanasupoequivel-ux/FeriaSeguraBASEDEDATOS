/**
 * ============================================================================
 * SERVICIO DE CARGA Y VALIDACIÓN DE COMPROBANTE DE PAGO TUPA (FSAH-9 / HU-06)
 * ============================================================================
 * Responsable: Edson Nain Huaman Huacre (Dev 3)
 * Curso: Construcción y Evaluación de Software (2026-II)
 * Entidad: Municipalidad Provincial de Huamanga
 *
 * Criterios de Aceptación:
 * 1. (Criterio 1 - Registro de Voucher):
 *    Dado un puesto en estado "RESERVADO" (con reserva en estado "PENDIENTE_PAGO"),
 *    cuando el comerciante sube la imagen de su voucher de caja municipal e ingresa
 *    el código de operación, entonces la solicitud pasa al estado "PAGO_EN_REVISION".
 *
 * 2. (Criterio 2 - Expiración por Falta de Pago - 24 Horas):
 *    Dado que el comerciante no registra el comprobante dentro de las 24 horas de
 *    vigencia de su reserva, cuando expira el temporizador, entonces el sistema
 *    cancela automáticamente la reserva y el puesto vuelve a estado "DISPONIBLE".
 * ============================================================================
 */

const { db, pool } = require('../db');
const auditoriaService = require('./auditoriaService');
const { validarImagenEvidencia } = require('../utils/uploadValidator');

// Monto oficial estándar fijado por TUPA Municipal para ocupación temporal de vía
const MONTO_TUPA_ESTANDAR = 45.00;
const recibosEnProceso = new Set();
const reservasPagoEnProceso = new Set();

/**
 * Registra formalmente el comprobante de pago de la tasa TUPA para una reserva activa
 * (Criterio 1 de Aceptación)
 *
 * @param {number|string} idReserva - Identificador único de la reserva
 * @param {object} datosPago - { numero_recibo, voucher_foto_url, monto, id_comerciante, ipOrigen }
 * @returns {Promise<object>} Detalle del pago registrado y nuevo estado de la reserva
 */
async function registrarComprobanteTupa(idReserva, {
    numero_recibo,
    voucher_foto_url,
    medio_pago = 'CAJA_MUNICIPAL',
    monto = null,
    id_comerciante = null,
    ipOrigen = '127.0.0.1'
} = {}) {
    const idReservaNum = parseInt(idReserva, 10);
    if (isNaN(idReservaNum) || idReservaNum <= 0) {
        const error = new Error('Identificador de reserva inválido.');
        error.status = 400;
        throw error;
    }

    // 1. Validar existencia de la reserva
    const reserva = (db.reservas || []).find(r => r.id_reserva === idReservaNum);
    if (!reserva) {
        const error = new Error(`Reserva ferial con ID #${idReservaNum} no encontrada.`);
        error.status = 404;
        throw error;
    }

    // 2. Si se especifica comerciante, verificar titularidad
    if (id_comerciante !== null && id_comerciante !== undefined) {
        const idComercianteNum = parseInt(id_comerciante, 10);
        if (reserva.id_comerciante !== idComercianteNum) {
            const error = new Error('No tiene autorización para adjuntar pagos a esta reserva ferial.');
            error.status = 403;
            throw error;
        }
    }

    // 3. Validar estado actual de la reserva
    if (reserva.estado_reserva === 'AUTORIZADO' || reserva.estado_reserva === 'AUTORIZADA') {
        const error = new Error('La reserva ya se encuentra validada y en estado AUTORIZADO.');
        error.status = 400;
        throw error;
    }

    if (reserva.estado_reserva === 'CANCELADA') {
        const error = new Error('La reserva se encuentra CANCELADA. No es posible adjuntar comprobantes de pago.');
        error.status = 400;
        throw error;
    }

    // 4. Regla de vigencia de 24 horas: Criterio 2 (Evaluación de temporizador)
    const ahora = new Date();
    const fechaVence = reserva.fecha_vencimiento_24h ? new Date(reserva.fecha_vencimiento_24h) : null;

    if (fechaVence && ahora > fechaVence) {
        // Expiración inmediata por falta de pago
        reserva.estado_reserva = 'CANCELADA';

        // Liberar el puesto asociado a DISPONIBLE
        const puesto = (db.puestos || []).find(p => p.id_puesto === reserva.id_puesto);
        if (puesto && puesto.estado !== 'BLOQUEADO') {
            puesto.estado = 'DISPONIBLE';
        }

        auditoriaService.registrarEvento({
            usuario_responsable: id_comerciante ? `COM-${id_comerciante}` : 'SISTEMA',
            modulo: 'TUPA',
            accion: 'RESERVA_EXPIRADA_FALTA_PAGO',
            detalle: `Intento de pago rechazado: La reserva #${idReservaNum} expiró su plazo de 24h. Puesto liberado a DISPONIBLE.`,
            ip_origen: ipOrigen
        });

        const error = new Error('El plazo de 24 horas de vigencia de su reserva ha expirado. El puesto ha vuelto a estado DISPONIBLE.');
        error.status = 422;
        error.codigo = 'RESERVA_EXPIRADA';
        throw error;
    }

    // 5. Validar número de recibo / código de operación de caja municipal
    if (!numero_recibo || typeof numero_recibo !== 'string' || !numero_recibo.trim()) {
        const error = new Error('Debe ingresar un número de comprobante o código de operación válido de Caja Municipal.');
        error.status = 422;
        throw error;
    }

    const numReciboLimpio = numero_recibo.trim().toUpperCase();
    if (numReciboLimpio.length < 4) {
        const error = new Error('El número de comprobante debe tener al menos 4 caracteres alfanuméricos.');
        error.status = 422;
        throw error;
    }

    // 6. Control atómico de unicidad de comprobante y exclusión mutua en proceso (PATCH-007)
    if (recibosEnProceso.has(numReciboLimpio) || reservasPagoEnProceso.has(idReservaNum)) {
        const error = new Error('Ya existe un registro de comprobante en curso para esta reserva o número de recibo.');
        error.status = 409;
        error.codigo = 'CONFLICTO_CONCURRENCIA_PAGO';
        throw error;
    }

    recibosEnProceso.add(numReciboLimpio);
    reservasPagoEnProceso.add(idReservaNum);
    try {
    const comprobanteExistente = (db.pagos_tupa || []).find(p => 
        p.numero_recibo === numReciboLimpio && p.id_reserva !== idReservaNum
    );

    if (comprobanteExistente) {
        const error = new Error('El número de comprobante o código de operación ya ha sido registrado para otra reserva.');
        error.status = 409;
        error.codigo = 'NUMERO_RECIBO_DUPLICADO';
        throw error;
    }

    // 7. Validar evidencia fotográfica del voucher (MIME, contenido binario y tamaño)
    if (!voucher_foto_url || typeof voucher_foto_url !== 'string' || !voucher_foto_url.trim()) {
        const error = new Error('Debe adjuntar la captura o fotografía legible del voucher de caja municipal.');
        error.status = 422;
        throw error;
    }
    validarImagenEvidencia(voucher_foto_url, { obligatorio: true });

    // 8. Determinar monto a pagar
    const puestoAsociado = (db.puestos || []).find(p => p.id_puesto === reserva.id_puesto);
    const montoCalculado = Number(monto) > 0 ? Number(monto) : (puestoAsociado?.precio_tupa || MONTO_TUPA_ESTANDAR);

    if (montoCalculado <= 0) {
        const error = new Error('El monto de la tasa TUPA debe ser superior a cero.');
        error.status = 422;
        throw error;
    }

    // ------------------------------------------------------------------------
    // ACTUALIZACIÓN DE ESTADO: CRITERIO 1 CUMPLIDO
    // Pasa de "RESERVADO" / "PENDIENTE_PAGO" a "PAGO_EN_REVISION"
    // ------------------------------------------------------------------------
    reserva.estado_reserva = 'PAGO_EN_REVISION';

    // Si ya existía un pago previo para esta reserva (ej. reenvío tras observación), actualizarlo
    if (!db.pagos_tupa) db.pagos_tupa = [];
    let pago = db.pagos_tupa.find(p => p.id_reserva === idReservaNum);

    const medioPagoLimpio = (medio_pago && typeof medio_pago === 'string' && medio_pago.trim())
        ? medio_pago.trim().toUpperCase()
        : 'CAJA_MUNICIPAL';

    if (pago) {
        pago.numero_recibo = numReciboLimpio;
        pago.medio_pago = medioPagoLimpio;
        pago.voucher_foto_url = voucher_foto_url.trim();
        pago.monto = Number(montoCalculado.toFixed(2));
        pago.estado_pago = 'PENDIENTE';
        pago.fecha_registro = new Date();
        pago.motivo_observacion = null;
    } else {
        pago = {
            id_pago: db.pagos_tupa.length + 1,
            id_reserva: idReservaNum,
            numero_recibo: numReciboLimpio,
            medio_pago: medioPagoLimpio,
            monto: Number(montoCalculado.toFixed(2)),
            voucher_foto_url: voucher_foto_url.trim(),
            estado_pago: 'PENDIENTE',
            validado_por: null,
            fecha_registro: new Date(),
            fecha_validacion: null,
            motivo_observacion: null
        };
        db.pagos_tupa.push(pago);
    }

    // Registrar evento de seguridad en la bitácora
    auditoriaService.registrarEvento({
        usuario_responsable: id_comerciante ? `COM-${id_comerciante}` : `USER-${reserva.id_comerciante}`,
        modulo: 'TUPA',
        accion: 'TUPA_VOUCHER_REGISTRADO',
        detalle: `Voucher registrado para reserva #${idReservaNum} (Recibo: ${numReciboLimpio}, Monto: S/ ${montoCalculado.toFixed(2)}). Solicitud pasó a estado PAGO_EN_REVISION.`,
        ip_origen: ipOrigen
    });

    return {
        ok: true,
        exito: true,
        mensaje: 'Comprobante de pago TUPA registrado correctamente. La solicitud ha pasado a estado PAGO_EN_REVISION.',
        estado_reserva: 'PAGO_EN_REVISION',
        pago: {
            ...pago,
            fecha_registro: pago.fecha_registro.toISOString()
        },
        reserva: {
            id_reserva: reserva.id_reserva,
            id_puesto: reserva.id_puesto,
            id_comerciante: reserva.id_comerciante,
            estado_reserva: reserva.estado_reserva
        }
    };
    } finally {
        recibosEnProceso.delete(numReciboLimpio);
        reservasPagoEnProceso.delete(idReservaNum);
    }
}

/**
 * Evalúa y cancela automáticamente todas las reservas cuyo plazo de 24 horas haya expirado
 * sin haber adjuntado el comprobante TUPA (Criterio 2 de Aceptación)
 *
 * @param {object} opciones - { fechaReferencia, ipOrigen }
 * @returns {object} Resumen de reservas canceladas y puestos liberados
 */
function verificarExpiracionReservas({
    fechaReferencia = new Date(),
    ipOrigen = '127.0.0.1'
} = {}) {
    const ahora = new Date(fechaReferencia);
    const reservasActivas = (db.reservas || []).filter(r => r.estado_reserva === 'PENDIENTE_PAGO');

    const canceladas = [];
    const puestosLiberados = [];

    reservasActivas.forEach(reserva => {
        if (!reserva.fecha_vencimiento_24h) return;

        const fechaVence = new Date(reserva.fecha_vencimiento_24h);
        if (ahora >= fechaVence) {
            // Cancelación atómica de la reserva
            reserva.estado_reserva = 'CANCELADA';
            canceladas.push(reserva.id_reserva);

            // Devolución inmediata del puesto al catastro con estado DISPONIBLE
            const puesto = (db.puestos || []).find(p => p.id_puesto === reserva.id_puesto);
            if (puesto) {
                if (puesto.estado !== 'BLOQUEADO') {
                    puesto.estado = 'DISPONIBLE';
                    puestosLiberados.push(puesto.id_puesto);
                }
            }

            auditoriaService.registrarEvento({
                usuario_responsable: 'SISTEMA_TEMPORIZADOR_24H',
                modulo: 'TUPA',
                accion: 'RESERVA_EXPIRADA_FALTA_PAGO',
                detalle: `Temporizador de 24h expirado para reserva #${reserva.id_reserva}. Reserva cancelada y puesto #${puesto?.codigo_puesto || reserva.id_puesto} devuelto a DISPONIBLE.`,
                ip_origen: ipOrigen
            });
        }
    });

    return {
        ok: true,
        fecha_evaluacion: ahora.toISOString(),
        total_evaluadas: reservasActivas.length,
        expiradas_canceladas: canceladas.length,
        puestos_liberados: puestosLiberados.length,
        ids_reservas_canceladas: canceladas,
        ids_puestos_liberados: puestosLiberados
    };
}

/**
 * Consulta el comprobante de pago asociado a una reserva ferial
 *
 * @param {number|string} idReserva 
 * @returns {object|null}
 */
function obtenerPagoPorReserva(idReserva) {
    const id = parseInt(idReserva, 10);
    if (isNaN(id)) return null;

    return (db.pagos_tupa || []).find(p => p.id_reserva === id) || null;
}

/**
 * Calcula el tiempo restante exacto de una reserva ferial antes de expirar
 *
 * @param {number|string} idReserva 
 * @param {object} opciones - { fechaReferencia }
 * @returns {object} { expirada, segundos_restantes, tiempo_formateado, fecha_vencimiento }
 */
function obtenerTiempoRestanteReserva(idReserva, { fechaReferencia = new Date() } = {}) {
    const id = parseInt(idReserva, 10);
    const reserva = (db.reservas || []).find(r => r.id_reserva === id);

    if (!reserva || !reserva.fecha_vencimiento_24h) {
        return {
            expirada: true,
            segundos_restantes: 0,
            tiempo_formateado: '00:00:00',
            fecha_vencimiento: null
        };
    }

    const ahora = new Date(fechaReferencia).getTime();
    const vence = new Date(reserva.fecha_vencimiento_24h).getTime();
    const diffMs = vence - ahora;

    if (diffMs <= 0) {
        return {
            expirada: true,
            segundos_restantes: 0,
            tiempo_formateado: '00:00:00',
            fecha_vencimiento: new Date(reserva.fecha_vencimiento_24h).toISOString()
        };
    }

    const totalSegundos = Math.floor(diffMs / 1000);
    const horas = Math.floor(totalSegundos / 3600);
    const minutos = Math.floor((totalSegundos % 3600) / 60);
    const segundos = totalSegundos % 60;

    const pad = (n) => String(n).padStart(2, '0');
    const formateado = `${pad(horas)}:${pad(minutos)}:${pad(segundos)}`;

    return {
        expirada: false,
        segundos_restantes: totalSegundos,
        tiempo_formateado: formateado,
        fecha_vencimiento: new Date(reserva.fecha_vencimiento_24h).toISOString()
    };
}

/**
 * Concilia o aprueba el pago TUPA por parte del funcionario municipal
 *
 * @param {number|string} idPago - Identificador del pago
 * @param {object} param1 - { accion, id_funcionario, motivo_observacion, ipOrigen }
 * @returns {object}
 */
function conciliarPago(idPago, {
    accion = 'APROBAR',
    id_funcionario = null,
    motivo_observacion = null,
    ipOrigen = '127.0.0.1'
} = {}) {
    const id = parseInt(idPago, 10);
    const pago = (db.pagos_tupa || []).find(p => p.id_pago === id);

    if (!pago) {
        const error = new Error(`Pago TUPA con ID #${id} no encontrado.`);
        error.status = 404;
        throw error;
    }

    const reserva = (db.reservas || []).find(r => r.id_reserva === pago.id_reserva);
    if (!reserva) {
        const error = new Error(`Reserva asociada al pago #${id} no encontrada.`);
        error.status = 404;
        throw error;
    }

    const accionUpper = String(accion).toUpperCase();

    // Control de transición de estado (PATCH-007): impedir doble conciliación o reversión de pago ya conciliado
    if (pago.estado_pago === 'CONCILIADO') {
        const error = new Error(`El pago TUPA #${id} ya fue conciliado anteriormente y no puede modificarse.`);
        error.status = 409;
        error.codigo = 'PAGO_YA_CONCILIADO';
        throw error;
    }
    if (pago.estado_pago !== 'PENDIENTE') {
        const error = new Error(`El pago TUPA #${id} se encuentra en estado ${pago.estado_pago} y requiere un nuevo comprobante antes de conciliarse.`);
        error.status = 409;
        error.codigo = 'ESTADO_PAGO_INVALIDO';
        throw error;
    }

    if (accionUpper === 'APROBAR' || accionUpper === 'CONCILIAR') {
        pago.estado_pago = 'CONCILIADO';
        pago.validado_por = id_funcionario;
        pago.fecha_validacion = new Date();
        pago.motivo_observacion = null;

        // Adjudicación definitiva del puesto
        reserva.estado_reserva = 'AUTORIZADO';

        const puesto = (db.puestos || []).find(p => p.id_puesto === reserva.id_puesto);
        if (puesto && puesto.estado !== 'BLOQUEADO') {
            puesto.estado = 'AUTORIZADO';
        }

        auditoriaService.registrarEvento({
            usuario_responsable: id_funcionario ? `ADM-${id_funcionario}` : 'ADMIN_MUNICIPAL',
            modulo: 'TUPA',
            accion: 'TUPA_PAGO_CONCILIADO',
            detalle: `Pago #${id} (Recibo: ${pago.numero_recibo}) CONCILIADO por S/ ${pago.monto.toFixed(2)}. Reserva #${reserva.id_reserva} AUTORIZADA.`,
            ip_origen: ipOrigen
        });

        return {
            ok: true,
            mensaje: 'Pago TUPA conciliado exitosamente. Puesto formalizado y adjudicado en estado AUTORIZADO.',
            pago,
            reserva
        };
    } else if (accionUpper === 'OBSERVAR') {
        pago.estado_pago = 'OBSERVADO';
        pago.validado_por = id_funcionario;
        pago.fecha_validacion = new Date();
        pago.motivo_observacion = motivo_observacion || 'Comprobante ilegible o monto discrepante con la tasa TUPA.';

        // Devuelve a pendiente de pago para que el comerciante pueda corregir su comprobante
        reserva.estado_reserva = 'PENDIENTE_PAGO';

        auditoriaService.registrarEvento({
            usuario_responsable: id_funcionario ? `ADM-${id_funcionario}` : 'ADMIN_MUNICIPAL',
            modulo: 'TUPA',
            accion: 'TUPA_PAGO_OBSERVADO',
            detalle: `Pago #${id} OBSERVADO: "${pago.motivo_observacion}". Reserva devuelta a PENDIENTE_PAGO.`,
            ip_origen: ipOrigen
        });

        return {
            ok: true,
            mensaje: 'Pago TUPA observado. Se ha notificado al comerciante para la rectificación de su comprobante.',
            pago,
            reserva
        };
    } else {
        const error = new Error(`Acción desconocida: ${accion}. Las acciones permitidas son APROBAR u OBSERVAR.`);
        error.status = 400;
        throw error;
    }
}

/**
 * Lista todos los pagos registrados con filtros opcionales
 *
 * @param {object} filtros - { estado, id_feria, limite }
 * @returns {Array<object>}
 */
function listarPagos({ estado = null, id_feria = null, limite = 100 } = {}) {
    let lista = (db.pagos_tupa || []).map(pago => {
        const reserva = (db.reservas || []).find(r => r.id_reserva === pago.id_reserva);
        const comerciante = reserva ? (db.comerciantes || []).find(c => c.id_comerciante === reserva.id_comerciante) : null;
        const usuarioCom = comerciante
            ? (db.usuarios || []).find(u => u.id_usuario === comerciante.id_usuario || u.identificador === comerciante.dni)
            : (reserva ? (db.usuarios || []).find(u => u.id_usuario === reserva.id_comerciante) : null);
        const puesto = reserva ? (db.puestos || []).find(p => p.id_puesto === reserva.id_puesto) : null;
        const sector = puesto ? (db.sectores || []).find(s => s.id_sector === puesto.id_sector) : null;
        const feria = sector
            ? (db.ferias || []).find(f => f.id_feria === sector.id_feria)
            : (puesto && puesto.id_feria ? (db.ferias || []).find(f => f.id_feria === puesto.id_feria) : null);

        let nombreTitular = null;
        if (comerciante && comerciante.nombres) {
            nombreTitular = `${comerciante.nombres} ${comerciante.apellidos || ''}`.trim();
        } else if (usuarioCom && usuarioCom.nombres) {
            nombreTitular = `${usuarioCom.nombres} ${usuarioCom.apellidos || ''}`.trim();
        }

        return {
            ...pago,
            reserva_estado: reserva ? reserva.estado_reserva : null,
            codigo_puesto: puesto ? puesto.codigo_puesto : null,
            id_feria: feria ? feria.id_feria : (sector ? sector.id_feria : null),
            nombre_feria: feria ? feria.nombre : (sector ? sector.nombre_sector : null),
            ordenanza_municipal: feria ? feria.ordenanza_municipal : null,
            ubicacion_calle: feria ? feria.ubicacion_calle : null,
            comerciante_nombre: nombreTitular,
            comerciante_dni: comerciante ? comerciante.dni : (usuarioCom ? usuarioCom.identificador : null)
        };
    });

    if (estado) {
        const estadoUpper = String(estado).toUpperCase();
        lista = lista.filter(p => p.estado_pago === estadoUpper);
    }

    if (id_feria && String(id_feria).toUpperCase() !== 'TODAS') {
        lista = lista.filter(p => String(p.id_feria) === String(id_feria));
    }

    return lista.slice(0, limite);
}

module.exports = {
    MONTO_TUPA_ESTANDAR,
    registrarComprobanteTupa,
    verificarExpiracionReservas,
    obtenerPagoPorReserva,
    obtenerTiempoRestanteReserva,
    conciliarPago,
    listarPagos
};
