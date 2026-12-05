// ============================================================================
// SERVICIO DE FISCALIZACIÓN EN CAMPO Y ACTAS DE INFRACCIÓN (HU-09 / FSAH-12)
// Módulo: EP-03 Formalización, Fiscalización QR y Seguridad ACL
// Responsable: Erik Hernando Ayala Cisneros (Dev 4)
// Curso: Construcción y Evaluación de Software (2026-II)
// Alineado con Diccionario de Datos Oficial (Tabla 5.3) y Criterios HU-09
// ============================================================================

const { db } = require('../db');
const { registrarEvento } = require('./auditoriaService');
const { validarImagenEvidencia } = require('../utils/uploadValidator');

/**
 * Retorna el catálogo municipal de infracciones tipificadas según ordenanza
 * @returns {Array<Object>} Lista de infracciones tipificadas
 */
const listarCatalogoInfracciones = () => {
    return (db.infracciones_catalogo || []).map(i => ({ ...i }));
};

/**
 * Busca una infracción tipificada por tipo o código
 * @param {string} tipoOcodigo
 * @returns {Object|null}
 */
const obtenerInfraccionPorTipo = (tipoOcodigo) => {
    if (!tipoOcodigo || typeof tipoOcodigo !== 'string') return null;
    const clean = tipoOcodigo.trim().toUpperCase();
    return (db.infracciones_catalogo || []).find(
        i => i.tipo_infraccion.toUpperCase() === clean || i.codigo_infraccion.toUpperCase() === clean
    ) || null;
};

/**
 * Genera el siguiente número correlativo oficial de acta: ACTA-2026-XXXX
 * Garantiza monotonicidad y unicidad aunque existan eliminaciones o concurrencia (PATCH-007).
 * @returns {string} Correlativo oficial único
 */
const ultimoCorrelativoPorAnio = new Map();

const generarNumeroActa = () => {
    const actas = db.actas_infraccion || [];
    const anio = new Date().getFullYear();
    const prefijo = `ACTA-${anio}-`;

    let maxExistente = actas.length;
    for (const acta of actas) {
        if (acta && typeof acta.numero_acta === 'string' && acta.numero_acta.startsWith(prefijo)) {
            const num = parseInt(acta.numero_acta.slice(prefijo.length), 10);
            if (!Number.isNaN(num) && num > maxExistente) {
                maxExistente = num;
            }
        }
    }

    const previo = ultimoCorrelativoPorAnio.get(anio) || 0;
    let correlativo = Math.max(maxExistente, previo) + 1;
    let candidato = `${prefijo}${String(correlativo).padStart(4, '0')}`;

    while (actas.some(a => a.numero_acta === candidato)) {
        correlativo += 1;
        candidato = `${prefijo}${String(correlativo).padStart(4, '0')}`;
    }

    ultimoCorrelativoPorAnio.set(anio, correlativo);
    return candidato;
};

/**
 * Registra formalmente un acta de infracción en campo con evidencia fotográfica.
 * Cumple Criterio 1 (Registro con foto y vínculo a expediente) y Criterio 2 (Tipificación obligatoria).
 * 
 * @param {Object} params
 * @param {number|string} params.id_puesto - Puesto intervenido
 * @param {number|string} params.id_fiscalizador - Usuario fiscalizador que emite la sanción
 * @param {string} params.tipo_infraccion - Tipo de infracción tipificada del catálogo municipal
 * @param {string} params.observacion - Detalle del hecho constatado en campo
 * @param {string} [params.foto_evidencia_url] - Imagen o URL de la evidencia fotográfica
 * @param {string} [params.ip_origen] - IP de la solicitud móvil
 * @returns {Object} Acta de infracción registrada con expediente vinculado
 */
const registrarActaInfraccion = ({
    id_puesto,
    id_fiscalizador,
    tipo_infraccion,
    observacion,
    foto_evidencia_url = null,
    monto_multa = null,
    ip_origen = '127.0.0.1'
}) => {
    // ------------------------------------------------------------------------
    // CRITERIO 2: VALIDACIÓN DE TIPIFICACIÓN SEGÚN ORDENANZA MUNICIPAL
    // ------------------------------------------------------------------------
    if (!tipo_infraccion || typeof tipo_infraccion !== 'string' || tipo_infraccion.trim() === '') {
        const err = new Error('Debe seleccionar una infracción tipificada conforme a la ordenanza municipal.');
        err.codigo = 'TIPIFICACION_REQUERIDA';
        err.campo = 'tipo_infraccion';
        throw err;
    }

    const infraccion = obtenerInfraccionPorTipo(tipo_infraccion);
    if (!infraccion) {
        const err = new Error('Debe seleccionar una infracción tipificada conforme a la ordenanza municipal.');
        err.codigo = 'TIPIFICACION_INVALIDA';
        err.campo = 'tipo_infraccion';
        throw err;
    }

    // Validación de Puesto
    if (!id_puesto) {
        throw new Error('Debe especificar el puesto objeto de la intervención.');
    }
    const idPuestoNum = parseInt(id_puesto, 10);
    const puesto = (db.puestos || []).find(p => p.id_puesto === idPuestoNum || p.codigo_puesto === id_puesto);
    if (!puesto) {
        throw new Error(`El puesto especificado no existe en el catastro municipal.`);
    }

    // Validación de Fiscalizador
    if (!id_fiscalizador) {
        throw new Error('Debe identificarse el fiscalizador responsable de la emisión.');
    }
    const idFiscalizadorNum = parseInt(id_fiscalizador, 10);
    const fiscalizador = (db.usuarios || []).find(u => u.id_usuario === idFiscalizadorNum);
    if (!fiscalizador) {
        throw new Error(`Fiscalizador municipal con ID ${id_fiscalizador} no encontrado.`);
    }

    // Validación de Observación
    if (!observacion || typeof observacion !== 'string' || observacion.trim().length < 5) {
        throw new Error('Debe ingresar una observación detallada del hecho constatado en campo (mínimo 5 caracteres).');
    }

    // Validación de monto de sanción (por defecto según gravedad si no se especifica)
    const MONTO_DEFECTO_POR_GRAVEDAD = { MUY_GRAVE: 300.00, GRAVE: 150.00, LEVE: 50.00 };
    let montoFinal = MONTO_DEFECTO_POR_GRAVEDAD[infraccion.gravedad] || 50.00;
    if (monto_multa !== undefined && monto_multa !== null && String(monto_multa).trim() !== '') {
        const parsed = Number(monto_multa);
        if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 50000) {
            const err = new Error('El monto de la sanción debe ser un valor numérico positivo mayor a S/ 0.00.');
            err.status = 422;
            err.codigo = 'MONTO_SANCION_INVALIDO';
            throw err;
        }
        montoFinal = Number(parsed.toFixed(2));
    }

    // Validación estricta de evidencia fotográfica (si se adjunta)
    const fotoValidada = validarImagenEvidencia(foto_evidencia_url, { obligatorio: false });

    // ------------------------------------------------------------------------
    // CRITERIO 1: VINCULACIÓN AL EXPEDIENTE DEL COMERCIANTE TITULAR
    // ------------------------------------------------------------------------
    // Buscar la reserva activa asociada al puesto para vincular al comerciante
    const reservaActiva = (db.reservas || []).find(r => 
        r.id_puesto === puesto.id_puesto &&
        ['PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADO', 'AUTORIZADA'].includes(r.estado_reserva)
    );

    let comerciante = null;
    if (reservaActiva) {
        comerciante = (db.comerciantes || []).find(c => c.id_comerciante === reservaActiva.id_comerciante);
    }

    // Generar correlativo oficial y estructurar el acta
    const numero_acta = generarNumeroActa();
    if (!db.actas_infraccion) db.actas_infraccion = [];

    const nuevoIdActa = db.actas_infraccion.length > 0 
        ? Math.max(...db.actas_infraccion.map(a => a.id_acta)) + 1 
        : 1;

    const sectorPuesto = (db.sectores || []).find(s => s.id_sector === puesto.id_sector);
    const fechaActual = new Date();

    const actaRegistrada = {
        id_acta: nuevoIdActa,
        numero_acta,
        id_puesto: puesto.id_puesto,
        id_feria: sectorPuesto ? sectorPuesto.id_feria : null,
        codigo_puesto: puesto.codigo_puesto,
        id_fiscalizador: fiscalizador.id_usuario,
        fiscalizador_codigo: fiscalizador.identificador,
        fiscalizador_nombre: `${fiscalizador.nombres} ${fiscalizador.apellidos}`,
        tipo_infraccion: infraccion.tipo_infraccion,
        infraccion_codigo: infraccion.codigo_infraccion,
        infraccion_nombre: infraccion.nombre,
        gravedad: infraccion.gravedad,
        base_legal: infraccion.base_legal,
        monto_multa: montoFinal,
        estado_sancion: 'PENDIENTE_PAGO',
        pago_sancion: null,
        anulada_por: null,
        anulada_en: null,
        motivo_anulacion: null,
        observacion: observacion.trim(),
        foto_evidencia_url: fotoValidada,
        // Datos del expediente del comerciante
        id_reserva: reservaActiva ? reservaActiva.id_reserva : null,
        id_comerciante: comerciante ? comerciante.id_comerciante : null,
        comerciante_nombre: comerciante ? `${comerciante.nombres} ${comerciante.apellidos}` : 'NO REGISTRADO / AMBULANTE NO AUTORIZADO',
        comerciante_dni: comerciante ? comerciante.dni : null,
        giro_comercial: comerciante ? comerciante.giro_comercial : 'NO DECLARADO',
        fecha_hora: fechaActual
    };

    db.actas_infraccion.push(actaRegistrada);

    // Auditoría inmutable de seguridad
    registrarEvento({
        usuario_responsable: fiscalizador.identificador,
        nombre_responsable: `${fiscalizador.nombres} ${fiscalizador.apellidos}`,
        modulo: 'FISCALIZACION',
        accion: 'ACTA_INFRACCION_REGISTRADA',
        detalle: `Se emitió el ${numero_acta} por ${infraccion.tipo_infraccion} (${infraccion.gravedad}, Multa: S/ ${montoFinal.toFixed(2)}) en puesto ${puesto.codigo_puesto}. Comerciante: ${actaRegistrada.comerciante_nombre}`,
        ip_origen
    });

    return {
        ok: true,
        exito: true,
        mensaje: `Acta de infracción ${numero_acta} registrada exitosamente y vinculada al expediente.`,
        data: actaRegistrada
    };
};

/**
 * Consulta todas las actas de infracción vinculadas a un puesto ferial
 * @param {number|string} id_puesto
 * @returns {Array<Object>}
 */
const listarActasPorPuesto = (id_puesto) => {
    const idPuestoNum = parseInt(id_puesto, 10);
    return (db.actas_infraccion || []).filter(a => a.id_puesto === idPuestoNum || a.codigo_puesto === id_puesto);
};

/**
 * Consulta el historial de actas emitidas por un fiscalizador
 * @param {number|string} id_fiscalizador
 * @returns {Array<Object>}
 */
const listarActasPorFiscalizador = (id_fiscalizador) => {
    const idFiscNum = parseInt(id_fiscalizador, 10);
    return (db.actas_infraccion || []).filter(a => a.id_fiscalizador === idFiscNum);
};

/**
 * Consulta el expediente completo de un comerciante incluyendo sus infracciones
 * @param {number|string} id_comerciante
 * @returns {Object}
 */
const obtenerExpedienteComerciante = (id_comerciante) => {
    const idComNum = parseInt(id_comerciante, 10);
    const comerciante = (db.comerciantes || []).find(c => c.id_comerciante === idComNum || c.dni === String(id_comerciante));
    if (!comerciante) {
        throw new Error(`Comerciante no encontrado.`);
    }

    const reservas = (db.reservas || []).filter(r => r.id_comerciante === comerciante.id_comerciante);
    const actas = (db.actas_infraccion || []).filter(a => a.id_comerciante === comerciante.id_comerciante);

    return {
        comerciante: {
            id_comerciante: comerciante.id_comerciante,
            dni: comerciante.dni,
            nombre_completo: `${comerciante.nombres} ${comerciante.apellidos}`,
            telefono: comerciante.telefono,
            giro_comercial: comerciante.giro_comercial
        },
        reservas,
        actas,
        total_infracciones: actas.length,
        infracciones_graves: actas.filter(a => a.gravedad === 'GRAVE' || a.gravedad === 'MUY_GRAVE').length
    };
};

/**
 * Retorna todas las actas del sistema ordenadas cronológicamente (más recientes primero)
 * @returns {Array<Object>}
 */
const listarTodasActas = () => {
    return [...(db.actas_infraccion || [])].sort((a, b) => new Date(b.fecha_hora) - new Date(a.fecha_hora));
};

const obtenerInfraccionesPendientesComerciante = (id_comerciante, idFeriaDestino = null) => {
    const idComNum = parseInt(id_comerciante, 10);
    if (isNaN(idComNum)) return [];
    const estadosBloqueantes = new Set(['PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'OBSERVADA']);
    return (db.actas_infraccion || []).filter(a => {
        if (Number(a.id_comerciante) !== idComNum) return false;
        const estado = a.estado_sancion || 'PENDIENTE_PAGO';
        if (!estadosBloqueantes.has(estado)) return false;
        if (idFeriaDestino && a.id_feria && Number(a.id_feria) === Number(idFeriaDestino)) {
            return false;
        }
        return true;
    });
};

const registrarPagoInfraccion = (id_acta, {
    numero_recibo,
    voucher_foto_url,
    medio_pago = 'YAPE',
    id_comerciante = null,
    ip_origen = '127.0.0.1'
} = {}) => {
    const idActaNum = parseInt(id_acta, 10);
    const acta = (db.actas_infraccion || []).find(a => Number(a.id_acta) === idActaNum);
    if (!acta) {
        const err = new Error('Acta de infracción no encontrada.');
        err.status = 404;
        throw err;
    }
    if (acta.estado_sancion === 'ANULADA') {
        const err = new Error('Esta infracción fue anulada por la administración municipal y no requiere pago.');
        err.status = 400;
        throw err;
    }
    if (acta.estado_sancion === 'PAGADA') {
        const err = new Error('Esta infracción ya fue pagada y validada.');
        err.status = 400;
        throw err;
    }
    if (id_comerciante !== null && id_comerciante !== undefined && Number(acta.id_comerciante) !== Number(id_comerciante)) {
        const err = new Error('No tiene autorización para pagar una infracción que pertenece a otro comerciante.');
        err.status = 403;
        throw err;
    }
    if (!numero_recibo || typeof numero_recibo !== 'string' || numero_recibo.trim().length < 4) {
        const err = new Error('Debe ingresar un número de operación válido (mínimo 4 caracteres).');
        err.status = 422;
        throw err;
    }
    const numReciboLimpio = numero_recibo.trim().toUpperCase();
    const duplicadoTupa = (db.pagos_tupa || []).some(p => p.numero_recibo === numReciboLimpio);
    const duplicadoActa = (db.actas_infraccion || []).some(a =>
        Number(a.id_acta) !== idActaNum && a.pago_sancion && a.pago_sancion.numero_recibo === numReciboLimpio
    );
    if (duplicadoTupa || duplicadoActa) {
        const err = new Error('El número de operación ya fue utilizado en otro comprobante.');
        err.status = 409;
        throw err;
    }

    const voucherValidado = validarImagenEvidencia(voucher_foto_url, { obligatorio: true });
    acta.estado_sancion = 'PAGO_EN_REVISION';
    acta.pago_sancion = {
        numero_recibo: numReciboLimpio,
        voucher_foto_url: voucherValidado,
        medio_pago: String(medio_pago || 'YAPE').trim().toUpperCase(),
        monto: Number(acta.monto_multa || 50).toFixed(2),
        fecha_registro: new Date().toISOString(),
        motivo_observacion: null
    };

    registrarEvento({
        usuario_responsable: acta.comerciante_dni || `COM-${acta.id_comerciante}`,
        nombre_responsable: acta.comerciante_nombre,
        modulo: 'FISCALIZACION',
        accion: 'INFRACCION_VOUCHER_REGISTRADO',
        detalle: `Comerciante registró comprobante ${numReciboLimpio} por S/ ${Number(acta.monto_multa || 50).toFixed(2)} para subsanar ${acta.numero_acta}.`,
        ip_origen
    });

    return { ok: true, mensaje: `Comprobante registrado para ${acta.numero_acta}. Queda en revisión municipal.`, data: acta };
};

const conciliarPagoInfraccion = (id_acta, {
    accion = 'APROBAR',
    id_funcionario = null,
    identificador_funcionario = 'ADMIN_MUNICIPAL',
    nombre_funcionario = 'Administrador Municipal',
    motivo_observacion = null,
    ip_origen = '127.0.0.1'
} = {}) => {
    const idActaNum = parseInt(id_acta, 10);
    const acta = (db.actas_infraccion || []).find(a => Number(a.id_acta) === idActaNum);
    if (!acta) {
        const err = new Error('Acta de infracción no encontrada.');
        err.status = 404;
        throw err;
    }
    if (!acta.pago_sancion || acta.estado_sancion !== 'PAGO_EN_REVISION') {
        const err = new Error('Esta infracción no tiene un comprobante pendiente de revisión.');
        err.status = 409;
        throw err;
    }

    const accionUpper = String(accion).toUpperCase();
    if (accionUpper === 'APROBAR' || accionUpper === 'CONCILIAR') {
        acta.estado_sancion = 'PAGADA';
        acta.pago_sancion.validado_por = id_funcionario;
        acta.pago_sancion.validado_por_nombre = nombre_funcionario;
        acta.pago_sancion.fecha_validacion = new Date().toISOString();
        acta.pago_sancion.motivo_observacion = null;

        registrarEvento({
            usuario_responsable: identificador_funcionario,
            nombre_responsable: nombre_funcionario,
            modulo: 'FISCALIZACION',
            accion: 'INFRACCION_PAGO_APROBADO',
            detalle: `Pago de multa ${acta.numero_acta} (Recibo ${acta.pago_sancion.numero_recibo}, S/ ${acta.pago_sancion.monto}) APROBADO para ${acta.comerciante_nombre}.`,
            ip_origen
        });
        return { ok: true, mensaje: `Pago de ${acta.numero_acta} aprobado. El comerciante queda habilitado.`, data: acta };
    }

    acta.estado_sancion = 'OBSERVADA';
    acta.pago_sancion.validado_por = id_funcionario;
    acta.pago_sancion.validado_por_nombre = nombre_funcionario;
    acta.pago_sancion.fecha_validacion = new Date().toISOString();
    acta.pago_sancion.motivo_observacion = (motivo_observacion && String(motivo_observacion).trim())
        ? String(motivo_observacion).trim()
        : 'Comprobante observado: verifique el monto o número de operación.';

    registrarEvento({
        usuario_responsable: identificador_funcionario,
        nombre_responsable: nombre_funcionario,
        modulo: 'FISCALIZACION',
        accion: 'INFRACCION_PAGO_OBSERVADO',
        detalle: `Pago de multa ${acta.numero_acta} OBSERVADO: ${acta.pago_sancion.motivo_observacion}`,
        ip_origen
    });
    return { ok: true, mensaje: `Pago de ${acta.numero_acta} observado.`, data: acta };
};

const anularActaInfraccion = (id_acta, {
    identificador_funcionario = 'ADMIN_MUNICIPAL',
    nombre_funcionario = 'Administrador Municipal',
    motivo = 'Infracción levantada / anulada por disposición municipal.',
    ip_origen = '127.0.0.1'
} = {}) => {
    const idActaNum = parseInt(id_acta, 10);
    const acta = (db.actas_infraccion || []).find(a => Number(a.id_acta) === idActaNum);
    if (!acta) {
        const err = new Error('Acta de infracción no encontrada.');
        err.status = 404;
        throw err;
    }
    if (acta.estado_sancion === 'ANULADA') {
        const err = new Error('El acta ya fue anulada previamente.');
        err.status = 400;
        throw err;
    }

    acta.estado_sancion = 'ANULADA';
    acta.anulada_por = nombre_funcionario;
    acta.anulada_en = new Date().toISOString();
    acta.motivo_anulacion = (motivo && String(motivo).trim()) ? String(motivo).trim() : 'Anulada por Administración Municipal.';

    registrarEvento({
        usuario_responsable: identificador_funcionario,
        nombre_responsable: nombre_funcionario,
        modulo: 'FISCALIZACION',
        accion: 'ACTA_INFRACCION_ANULADA',
        detalle: `Se quitó/anuló el ${acta.numero_acta} del comerciante ${acta.comerciante_nombre}. Motivo: ${acta.motivo_anulacion}`,
        ip_origen
    });

    return { ok: true, mensaje: `Infracción ${acta.numero_acta} retirada/anulada correctamente.`, data: acta };
};

module.exports = {
    listarCatalogoInfracciones,
    obtenerInfraccionPorTipo,
    generarNumeroActa,
    registrarActaInfraccion,
    listarActasPorPuesto,
    listarActasPorFiscalizador,
    obtenerExpedienteComerciante,
    listarTodasActas,
    obtenerInfraccionesPendientesComerciante,
    registrarPagoInfraccion,
    conciliarPagoInfraccion,
    anularActaInfraccion
};
