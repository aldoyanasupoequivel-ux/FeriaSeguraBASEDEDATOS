// ============================================================================
// SERVICIO DE CONTROL ELÉCTRICO Y DEFENSA CIVIL (HU-05 / FSAH-8)
// Módulo: Motor de Reserva Concurrente y Control Eléctrico (Tope 15 kW)
// Responsable: Erik Hernando Ayala Cisneros (Dev 4)
// Curso: Construcción y Evaluación de Software (2026-II)
// Alineado con Diccionario de Datos Oficial (Normalización 3FN)
// ============================================================================

const { db } = require('../db');

const LIMITE_DEFENSA_CIVIL_W = 15000; // 15.00 kW exactos según normativa CENEPRED / Defensa Civil

/**
 * Retorna el catálogo oficial de artefactos eléctricos autorizados
 */
const listarCatalogoArtefactos = () => {
    return (db.artefactos_catalogo || []).map(a => ({ ...a }));
};

/**
 * Calcula la carga eléctrica acumulada en un sector ferial
 * Suma la potencia de todas las reservas activas en puestos de ese sector
 * 
 * @param {number|string} id_sector
 * @returns {Object} Resumen métrico de potencia del sector
 */
const obtenerCargaSector = (id_sector) => {
    const idSectorNum = parseInt(id_sector, 10);
    const sector = (db.sectores || []).find(s => s.id_sector === idSectorNum);

    if (!sector) {
        throw new Error(`Sector ferial con ID ${id_sector} no encontrado.`);
    }

    // Puestos que pertenecen al sector
    const puestosSector = (db.puestos || []).filter(p => p.id_sector === idSectorNum);
    const idsPuestos = puestosSector.map(p => p.id_puesto);

    // Reservas activas asociadas a esos puestos
    const reservasActivas = (db.reservas || []).filter(r => 
        idsPuestos.includes(r.id_puesto) &&
        ['PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA', 'AUTORIZADO'].includes(r.estado_reserva)
    );

    const potenciaAcumuladaW = reservasActivas.reduce((sum, r) => sum + (parseInt(r.total_potencia_w, 10) || 0), 0);
    const potenciaDisponibleW = Math.max(0, LIMITE_DEFENSA_CIVIL_W - potenciaAcumuladaW);

    return {
        id_sector: idSectorNum,
        nombre_sector: sector.nombre_sector,
        limite_potencia_w: LIMITE_DEFENSA_CIVIL_W,
        limite_potencia_kw: Number((LIMITE_DEFENSA_CIVIL_W / 1000).toFixed(2)),
        potencia_acumulada_w: potenciaAcumuladaW,
        potencia_acumulada_kw: Number((potenciaAcumuladaW / 1000).toFixed(2)),
        potencia_disponible_w: potenciaDisponibleW,
        potencia_disponible_kw: Number((potenciaDisponibleW / 1000).toFixed(2)),
        porcentaje_uso: Number(((potenciaAcumuladaW / LIMITE_DEFENSA_CIVIL_W) * 100).toFixed(1)),
        total_puestos: puestosSector.length,
        puestos_con_luz: reservasActivas.filter(r => (r.total_potencia_w || 0) > 0).length
    };
};

/**
 * Valida y calcula el desglose de artefactos solicitados
 * 
 * @param {Array<{id_artefacto: number, cantidad: number}>} items
 * @returns {Object} Desglose con subtotales y suma total en Watts
 */
const calcularPotenciaArtefactos = (items = []) => {
    if (!Array.isArray(items)) {
        throw new Error('La lista de artefactos debe ser un arreglo.');
    }

    let totalW = 0;
    const itemsCalculados = [];

    for (const item of items) {
        const idArt = parseInt(item.id_artefacto, 10);
        const cant = parseInt(item.cantidad, 10);

        if (isNaN(idArt) || isNaN(cant) || cant <= 0) {
            throw new Error('Cada artefacto debe tener un id_artefacto válido y cantidad mayor a cero.');
        }

        const art = (db.artefactos_catalogo || []).find(a => a.id_artefacto === idArt);
        if (!art) {
            throw new Error(`El artefacto con ID ${idArt} no existe en el catálogo oficial.`);
        }

        const subtotalW = cant * art.potencia_nominal_w;
        totalW += subtotalW;

        itemsCalculados.push({
            id_artefacto: art.id_artefacto,
            nombre_equipo: art.nombre_equipo,
            potencia_nominal_w: art.potencia_nominal_w,
            cantidad: cant,
            potencia_subtotal_w: subtotalW
        });
    }

    return {
        items: itemsCalculados,
        total_w: totalW,
        total_kw: Number((totalW / 1000).toFixed(2))
    };
};

/**
 * Declara y asigna artefactos eléctricos a una reserva ferial
 * Valida de forma atómica la regla de no superar los 15 kW por sector (Criterios 1 y 2 de HU-05)
 * 
 * @param {number|string} id_reserva
 * @param {Array<{id_artefacto: number, cantidad: number}>} itemsArtefactos
 * @returns {Object} Resultado de la validación
 */
const declararCargaElectrica = (id_reserva, itemsArtefactos = []) => {
    const idReservaNum = parseInt(id_reserva, 10);
    if (isNaN(idReservaNum)) {
        throw new Error('El id_reserva debe ser un número válido.');
    }

    const reserva = (db.reservas || []).find(r => r.id_reserva === idReservaNum);
    if (!reserva) {
        throw new Error(`Reserva ferial con ID ${id_reserva} no encontrada.`);
    }

    if (!['PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA', 'AUTORIZADO'].includes(reserva.estado_reserva)) {
        throw new Error('Solo se puede declarar carga eléctrica sobre reservas activas.');
    }

    const puesto = (db.puestos || []).find(p => p.id_puesto === reserva.id_puesto);
    if (!puesto) {
        throw new Error('Puesto asociado a la reserva no encontrado.');
    }

    const idSectorNum = puesto.id_sector;

    // Calcular potencia solicitada
    const { items, total_w: potenciaSolicitadaW } = calcularPotenciaArtefactos(itemsArtefactos);

    // Calcular potencia actual del sector EXCLUYENDO la reserva actual
    const puestosSector = (db.puestos || []).filter(p => p.id_sector === idSectorNum);
    const idsPuestos = puestosSector.map(p => p.id_puesto);

    const otrasReservasSector = (db.reservas || []).filter(r => 
        idsPuestos.includes(r.id_puesto) &&
        r.id_reserva !== idReservaNum &&
        ['PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA', 'AUTORIZADO'].includes(r.estado_reserva)
    );

    const potenciaBaseSectorW = otrasReservasSector.reduce((sum, r) => sum + (parseInt(r.total_potencia_w, 10) || 0), 0);
    const potenciaFinalSectorW = potenciaBaseSectorW + potenciaSolicitadaW;

    // ------------------------------------------------------------------------
    // REGLA CRÍTICA DEFENSA CIVIL: CRITERIO 2 DE HU-05 (TOPE SUPERADO)
    // ------------------------------------------------------------------------
    if (potenciaFinalSectorW > LIMITE_DEFENSA_CIVIL_W) {
        const error = new Error('Capacidad eléctrica máxima del sector alcanzada por normas de Defensa Civil. Solo puede postular en modalidad sin fluido eléctrico');
        error.codigo = 'SOBRECARGA_ELECTRICA_DEFENSA_CIVIL';
        error.limite_kw = 15.0;
        error.actual_sector_kw = Number((potenciaBaseSectorW / 1000).toFixed(2));
        error.solicitada_kw = Number((potenciaSolicitadaW / 1000).toFixed(2));
        error.excedente_kw = Number(((potenciaFinalSectorW - LIMITE_DEFENSA_CIVIL_W) / 1000).toFixed(2));
        throw error;
    }

    // ------------------------------------------------------------------------
    // CRITERIO 1 DE HU-05 (CARGA PERMITIDA): PERSISTIR DECLARACIÓN
    // ------------------------------------------------------------------------
    // 1. Limpiar artefactos anteriores de esta reserva
    db.reserva_artefactos = (db.reserva_artefactos || []).filter(ra => ra.id_reserva !== idReservaNum);

    // 2. Insertar los nuevos artefactos declarados
    items.forEach(it => {
        db.reserva_artefactos.push({
            id: (db.reserva_artefactos.length + 1),
            id_reserva: idReservaNum,
            id_artefacto: it.id_artefacto,
            cantidad: it.cantidad,
            potencia_subtotal_w: it.potencia_subtotal_w
        });
    });

    // 3. Actualizar la potencia acumulada de la reserva
    reserva.total_potencia_w = potenciaSolicitadaW;

    return {
        exito: true,
        mensaje: 'Carga eléctrica registrada y aprobada dentro del límite reglamentario de 15 kW.',
        id_reserva: idReservaNum,
        id_sector: idSectorNum,
        potencia_declarada_w: potenciaSolicitadaW,
        potencia_declarada_kw: Number((potenciaSolicitadaW / 1000).toFixed(2)),
        sector_carga_actualizada_kw: Number((potenciaFinalSectorW / 1000).toFixed(2)),
        sector_capacidad_disponible_kw: Number(((LIMITE_DEFENSA_CIVIL_W - potenciaFinalSectorW) / 1000).toFixed(2)),
        artefactos: items
    };
};

module.exports = {
    LIMITE_DEFENSA_CIVIL_W,
    listarCatalogoArtefactos,
    obtenerCargaSector,
    calcularPotenciaArtefactos,
    declararCargaElectrica
};
