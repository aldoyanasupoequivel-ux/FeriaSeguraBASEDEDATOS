/**
 * ============================================================================
 * SERVICIO DE REPORTE ANALÍTICO CONSOLIDADO (FSAH-13 / HU-10)
 * ============================================================================
 * Responsable: Aldo Marcos Yanasupo Esquivel (Product Owner / Dev 1)
 * Curso: Construcción y Evaluación de Software (2026-II)
 * Entidad: Municipalidad Provincial de Huamanga
 *
 * Criterios de Aceptación:
 * - Criterio 1 (Camino Feliz - Consulta Consolidada):
 *   Dado que el administrador ingresa al módulo de reportes, cuando selecciona
 *   una feria, avenida o sector, el sistema retorna porcentaje de ocupación de
 *   puestos, total de kW consumidos vs límite de 15 kW, recaudación acumulada
 *   por TUPA y total de actas de infracción emitidas.
 * - Criterio 2 (Caso Borde - Sector sin Actividad):
 *   Dado un sector recién creado sin reservas ni pagos (o con 0 puestos),
 *   cuando se genera el reporte, el sistema muestra todas las métricas en 0
 *   sin arrojar excepciones de cálculo ni divisiones por cero.
 * ============================================================================
 */

const { db } = require('../db');

const LIMITE_SECTOR_DEFENSA_CIVIL_KW = 15.00;
const ESTADOS_RESERVA_ACTIVA = ['PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA', 'AUTORIZADO'];
const ESTADOS_RESERVA_AUTORIZADA = ['AUTORIZADA', 'AUTORIZADO'];
const ESTADOS_PAGO_APROBADO = ['CONCILIADO', 'VALIDADO', 'APROBADO'];

/**
 * Redondea un número de forma segura garantizando que jamás retorne NaN o Infinity.
 */
function numeroSeguro(valor, decimales = 2) {
    const num = Number(valor);
    if (!Number.isFinite(num)) return 0;
    const factor = 10 ** decimales;
    return Math.round(num * factor) / factor;
}

/**
 * Calcula un porcentaje seguro evitando cualquier división por cero (Criterio 2).
 */
function porcentajeSeguro(numerador, denominador, decimales = 2) {
    const num = Number(numerador);
    const den = Number(denominador);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0 || num <= 0) {
        return 0;
    }
    return numeroSeguro((num / den) * 100, decimales);
}

/**
 * Calcula los indicadores analíticos detallados de un sector específico.
 */
function calcularMetricasSector(sector) {
    const ferias = db.ferias || [];
    const vias = db.vias || [];
    const puestos = db.puestos || [];
    const reservas = db.reservas || [];
    const pagos = db.pagos_tupa || [];
    const actas = db.actas_infraccion || [];

    const feria = ferias.find(f => f.id_feria === sector.id_feria) || null;
    const via = vias.find(v => v.id_via === sector.id_via) || null;

    // 1. Puestos del sector
    const puestosSector = puestos.filter(p => p.id_sector === sector.id_sector);
    const idsPuestosSector = new Set(puestosSector.map(p => p.id_puesto));

    // Reservas activas vinculadas a los puestos del sector
    const reservasActivasSector = reservas.filter(r =>
        idsPuestosSector.has(r.id_puesto) &&
        ESTADOS_RESERVA_ACTIVA.includes(r.estado_reserva)
    );
    const idsPuestosConReservaActiva = new Set(reservasActivasSector.map(r => r.id_puesto));

    const totalPuestos = puestosSector.length;
    let puestosBloqueados = 0;
    let puestosOcupados = 0;
    let puestosAutorizados = 0;

    puestosSector.forEach(p => {
        if (p.estado === 'BLOQUEADO') {
            puestosBloqueados += 1;
            return;
        }
        const resActiva = reservasActivasSector.find(r => r.id_puesto === p.id_puesto);
        const estaOcupado =
            p.estado === 'RESERVADO' ||
            p.estado === 'AUTORIZADO' ||
            p.estado === 'AUTORIZADA' ||
            idsPuestosConReservaActiva.has(p.id_puesto);

        if (estaOcupado) {
            puestosOcupados += 1;
            if (
                p.estado === 'AUTORIZADO' ||
                p.estado === 'AUTORIZADA' ||
                (resActiva && ESTADOS_RESERVA_AUTORIZADA.includes(resActiva.estado_reserva))
            ) {
                puestosAutorizados += 1;
            }
        }
    });

    const puestosHabilitados = Math.max(0, totalPuestos - puestosBloqueados);
    const puestosDisponibles = Math.max(0, puestosHabilitados - puestosOcupados);
    const puestosEnTramite = Math.max(0, puestosOcupados - puestosAutorizados);

    const porcentajeOcupacion = porcentajeSeguro(puestosOcupados, totalPuestos, 2);
    const porcentajeOcupacionHabilitados = porcentajeSeguro(puestosOcupados, puestosHabilitados, 2);

    // 2. Energía Eléctrica Acumulada vs Límite de 15.00 kW (Defensa Civil / CENEPRED)
    const limitePotenciaKw = numeroSeguro(
        Number(sector.limite_potencia_kw) > 0 ? sector.limite_potencia_kw : LIMITE_SECTOR_DEFENSA_CIVIL_KW,
        2
    );
    const limitePotenciaW = Math.round(limitePotenciaKw * 1000);

    const potenciaConsumidaW = reservasActivasSector.reduce(
        (acc, r) => acc + Math.max(0, parseInt(r.total_potencia_w, 10) || 0),
        0
    );
    const potenciaConsumidaKw = numeroSeguro(potenciaConsumidaW / 1000, 2);
    const potenciaDisponibleKw = numeroSeguro(Math.max(0, limitePotenciaKw - potenciaConsumidaKw), 2);
    const porcentajeEnergia = porcentajeSeguro(potenciaConsumidaKw, limitePotenciaKw, 2);
    const puestosConEnergia = reservasActivasSector.filter(r => (parseInt(r.total_potencia_w, 10) || 0) > 0).length;

    let estadoCargaElectrica = 'SIN_CARGA';
    if (potenciaConsumidaKw > 0) {
        if (porcentajeEnergia >= 100) estadoCargaElectrica = 'LIMITE_ALCANZADO';
        else if (porcentajeEnergia >= 75) estadoCargaElectrica = 'PRECAUCION';
        else estadoCargaElectrica = 'OPTIMO';
    }

    // 3. Recaudación Acumulada TUPA
    // Considera todas las reservas (históricas o activas) de los puestos de este sector
    const todasReservasSector = reservas.filter(r => idsPuestosSector.has(r.id_puesto));
    const mapaReservasSector = new Map(todasReservasSector.map(r => [r.id_reserva, r]));
    const idsReservasConPago = new Set();

    let recaudacionConciliada = 0;
    let recaudacionEnRevision = 0;
    let pagosConciliadosCount = 0;
    let pagosEnRevisionCount = 0;

    pagos.forEach(pg => {
        if (!mapaReservasSector.has(pg.id_reserva)) return;
        idsReservasConPago.add(pg.id_reserva);

        const montoPago = numeroSeguro(pg.monto, 2);
        const estadoPg = String(pg.estado_pago || '').toUpperCase();

        if (ESTADOS_PAGO_APROBADO.includes(estadoPg)) {
            recaudacionConciliada += montoPago;
            pagosConciliadosCount += 1;
        } else if (estadoPg === 'PENDIENTE') {
            recaudacionEnRevision += montoPago;
            pagosEnRevisionCount += 1;
        }
    });

    // Soporte para reservas aprobadas directamente en flujo de simulación sin registro previo en pagos_tupa
    reservasActivasSector.forEach(r => {
        if (ESTADOS_RESERVA_AUTORIZADA.includes(r.estado_reserva) && !idsReservasConPago.has(r.id_reserva)) {
            const puesto = puestosSector.find(p => p.id_puesto === r.id_puesto);
            const tarifa = puesto ? numeroSeguro(puesto.precio_tupa, 2) : 45.00;
            recaudacionConciliada += tarifa;
            pagosConciliadosCount += 1;
        }
    });

    recaudacionConciliada = numeroSeguro(recaudacionConciliada, 2);
    recaudacionEnRevision = numeroSeguro(recaudacionEnRevision, 2);

    // 4. Actas de Infracción emitidas en puestos del sector
    const actasSector = actas.filter(a => idsPuestosSector.has(parseInt(a.id_puesto, 10)));
    const desgloseActas = {
        MUY_GRAVE: 0,
        GRAVE: 0,
        LEVE: 0
    };
    actasSector.forEach(a => {
        const grav = String(a.gravedad || 'GRAVE').toUpperCase();
        if (desgloseActas[grav] !== undefined) {
            desgloseActas[grav] += 1;
        } else {
            desgloseActas.GRAVE += 1;
        }
    });

    return {
        id_sector: sector.id_sector,
        nombre_sector: sector.nombre_sector,
        giro_comercial: sector.giro_comercial || (feria ? feria.giro_comercial : 'GENERAL'),
        id_feria: sector.id_feria,
        nombre_feria: feria ? feria.nombre : 'Sin feria asociada',
        ordenanza_municipal: feria ? feria.ordenanza_municipal : '-',
        ubicacion_calle: (feria && (feria.ubicacion_calle || feria.calle_referencial))
            ? (feria.ubicacion_calle || feria.calle_referencial)
            : (via ? via.nombre_via : 'Vía Pública'),
        id_via: sector.id_via,
        nombre_via: via ? via.nombre_via : 'Vía no asignada',
        tipo_via: via ? via.tipo_via : 'VIA',

        // Métricas de Ocupación
        total_puestos: totalPuestos,
        puestos_comerciales_habilitados: puestosHabilitados,
        puestos_disponibles: puestosDisponibles,
        puestos_ocupados: puestosOcupados,
        puestos_autorizados: puestosAutorizados,
        puestos_en_tramite: puestosEnTramite,
        puestos_bloqueados: puestosBloqueados,
        porcentaje_ocupacion: porcentajeOcupacion,
        porcentaje_ocupacion_habilitados: porcentajeOcupacionHabilitados,

        // Métricas de Energía Eléctrica
        potencia_consumida_w: potenciaConsumidaW,
        potencia_consumida_kw: potenciaConsumidaKw,
        limite_potencia_w: limitePotenciaW,
        limite_potencia_kw: limitePotenciaKw,
        potencia_disponible_kw: potenciaDisponibleKw,
        porcentaje_energia: porcentajeEnergia,
        puestos_con_energia: puestosConEnergia,
        estado_carga_electrica: estadoCargaElectrica,

        // Métricas de Recaudación TUPA
        recaudacion_tupa_soles: recaudacionConciliada,
        recaudacion_en_revision_soles: recaudacionEnRevision,
        pagos_conciliados: pagosConciliadosCount,
        pagos_en_revision: pagosEnRevisionCount,

        // Métricas de Fiscalización
        total_actas_infraccion: actasSector.length,
        actas_por_gravedad: desgloseActas
    };
}

/**
 * Genera el reporte analítico consolidado filtrando opcionalmente por feria, vía/avenida o sector.
 *
 * @param {Object} filtros
 * @param {number|string} [filtros.id_feria]
 * @param {number|string} [filtros.id_via]
 * @param {number|string} [filtros.id_sector]
 * @returns {Object} Reporte consolidado y desglose por sectores
 */
function generarReporteConsolidado({ id_feria = null, id_via = null, id_sector = null } = {}) {
    const ferias = db.ferias || [];
    const idsFeriasRegistradas = new Set(ferias.map(f => f.id_feria));
    const vias = db.vias || [];
    const tieneFiltroSectorExplicito =
        id_sector !== null &&
        id_sector !== undefined &&
        String(id_sector).trim() !== '' &&
        String(id_sector).toUpperCase() !== 'TODOS' &&
        String(id_sector).toUpperCase() !== 'TODAS';

    // Solo consolidar sectores vinculados a ferias registradas (salvo consulta explícita por id_sector)
    let sectoresFiltrados = (db.sectores || []).filter(
        s => tieneFiltroSectorExplicito || idsFeriasRegistradas.has(s.id_feria)
    );

    let filtroFeriaId = null;
    let filtroViaId = null;
    let filtroSectorId = null;

    if (id_feria !== null && id_feria !== undefined && String(id_feria).trim() !== '' && String(id_feria).toUpperCase() !== 'TODAS' && String(id_feria).toUpperCase() !== 'TODOS') {
        filtroFeriaId = parseInt(id_feria, 10);
        if (Number.isNaN(filtroFeriaId) || filtroFeriaId <= 0) {
            const err = new Error('El identificador de feria proporcionado no es válido.');
            err.status = 400;
            throw err;
        }
        const feriaExiste = ferias.find(f => f.id_feria === filtroFeriaId);
        if (!feriaExiste) {
            const err = new Error(`Feria municipal con ID ${filtroFeriaId} no encontrada.`);
            err.status = 404;
            throw err;
        }
        sectoresFiltrados = sectoresFiltrados.filter(s => s.id_feria === filtroFeriaId);
    }

    if (id_via !== null && id_via !== undefined && String(id_via).trim() !== '' && String(id_via).toUpperCase() !== 'TODAS' && String(id_via).toUpperCase() !== 'TODOS') {
        filtroViaId = parseInt(id_via, 10);
        if (Number.isNaN(filtroViaId) || filtroViaId <= 0) {
            const err = new Error('El identificador de vía o avenida proporcionado no es válido.');
            err.status = 400;
            throw err;
        }
        const viaExiste = vias.find(v => v.id_via === filtroViaId);
        if (!viaExiste) {
            const err = new Error(`Vía o avenida con ID ${filtroViaId} no encontrada.`);
            err.status = 404;
            throw err;
        }
        sectoresFiltrados = sectoresFiltrados.filter(s => s.id_via === filtroViaId);
    }

    if (id_sector !== null && id_sector !== undefined && String(id_sector).trim() !== '' && String(id_sector).toUpperCase() !== 'TODOS' && String(id_sector).toUpperCase() !== 'TODAS') {
        filtroSectorId = parseInt(id_sector, 10);
        if (Number.isNaN(filtroSectorId) || filtroSectorId <= 0) {
            const err = new Error('El identificador de sector proporcionado no es válido.');
            err.status = 400;
            throw err;
        }
        const sectorExiste = (db.sectores || []).find(s => s.id_sector === filtroSectorId);
        if (!sectorExiste) {
            const err = new Error(`Sector comercial con ID ${filtroSectorId} no encontrado.`);
            err.status = 404;
            throw err;
        }
        sectoresFiltrados = sectoresFiltrados.filter(s => s.id_sector === filtroSectorId);
    }

    const detalleSectores = sectoresFiltrados.map(calcularMetricasSector);

    // Consolidación segura (Criterio 2: si no hay sectores o actividad, todo queda en 0 sin dividir por cero)
    const totalSectores = detalleSectores.length;
    const totalPuestos = detalleSectores.reduce((s, x) => s + x.total_puestos, 0);
    const puestosHabilitados = detalleSectores.reduce((s, x) => s + x.puestos_comerciales_habilitados, 0);
    const puestosDisponibles = detalleSectores.reduce((s, x) => s + x.puestos_disponibles, 0);
    const puestosOcupados = detalleSectores.reduce((s, x) => s + x.puestos_ocupados, 0);
    const puestosAutorizados = detalleSectores.reduce((s, x) => s + x.puestos_autorizados, 0);
    const puestosEnTramite = detalleSectores.reduce((s, x) => s + x.puestos_en_tramite, 0);
    const puestosBloqueados = detalleSectores.reduce((s, x) => s + x.puestos_bloqueados, 0);

    const porcentajeOcupacion = porcentajeSeguro(puestosOcupados, totalPuestos, 2);
    const porcentajeOcupacionHabilitados = porcentajeSeguro(puestosOcupados, puestosHabilitados, 2);

    const potenciaConsumidaW = detalleSectores.reduce((s, x) => s + x.potencia_consumida_w, 0);
    const potenciaConsumidaKw = numeroSeguro(potenciaConsumidaW / 1000, 2);
    const limitePotenciaTotalKw = totalSectores > 0
        ? numeroSeguro(detalleSectores.reduce((s, x) => s + x.limite_potencia_kw, 0), 2)
        : LIMITE_SECTOR_DEFENSA_CIVIL_KW;
    const potenciaDisponibleKw = numeroSeguro(Math.max(0, limitePotenciaTotalKw - potenciaConsumidaKw), 2);
    const porcentajeEnergia = porcentajeSeguro(potenciaConsumidaKw, limitePotenciaTotalKw, 2);
    const puestosConEnergia = detalleSectores.reduce((s, x) => s + x.puestos_con_energia, 0);

    const recaudacionTupaSoles = numeroSeguro(
        detalleSectores.reduce((s, x) => s + x.recaudacion_tupa_soles, 0),
        2
    );
    const recaudacionEnRevisionSoles = numeroSeguro(
        detalleSectores.reduce((s, x) => s + x.recaudacion_en_revision_soles, 0),
        2
    );
    const pagosConciliados = detalleSectores.reduce((s, x) => s + x.pagos_conciliados, 0);
    const pagosEnRevision = detalleSectores.reduce((s, x) => s + x.pagos_en_revision, 0);

    const totalActasInfraccion = detalleSectores.reduce((s, x) => s + x.total_actas_infraccion, 0);
    const actasPorGravedad = detalleSectores.reduce(
        (acc, x) => {
            acc.MUY_GRAVE += x.actas_por_gravedad.MUY_GRAVE;
            acc.GRAVE += x.actas_por_gravedad.GRAVE;
            acc.LEVE += x.actas_por_gravedad.LEVE;
            return acc;
        },
        { MUY_GRAVE: 0, GRAVE: 0, LEVE: 0 }
    );

    return {
        generado_en: new Date().toISOString(),
        filtros_aplicados: {
            id_feria: filtroFeriaId,
            id_via: filtroViaId,
            id_sector: filtroSectorId
        },
        resumen: {
            total_sectores: totalSectores,
            total_puestos: totalPuestos,
            puestos_comerciales_habilitados: puestosHabilitados,
            puestos_disponibles: puestosDisponibles,
            puestos_ocupados: puestosOcupados,
            puestos_autorizados: puestosAutorizados,
            puestos_en_tramite: puestosEnTramite,
            puestos_bloqueados: puestosBloqueados,
            porcentaje_ocupacion: porcentajeOcupacion,
            porcentaje_ocupacion_habilitados: porcentajeOcupacionHabilitados,

            potencia_consumida_w: potenciaConsumidaW,
            potencia_consumida_kw: potenciaConsumidaKw,
            limite_potencia_sector_kw: LIMITE_SECTOR_DEFENSA_CIVIL_KW,
            limite_potencia_kw: limitePotenciaTotalKw,
            potencia_disponible_kw: potenciaDisponibleKw,
            porcentaje_energia: porcentajeEnergia,
            puestos_con_energia: puestosConEnergia,

            recaudacion_tupa_soles: recaudacionTupaSoles,
            recaudacion_en_revision_soles: recaudacionEnRevisionSoles,
            pagos_conciliados: pagosConciliados,
            pagos_en_revision: pagosEnRevision,

            total_actas_infraccion: totalActasInfraccion,
            actas_por_gravedad: actasPorGravedad
        },
        sectores: detalleSectores
    };
}

/**
 * Retorna las listas vigentes de ferias, vías y sectores para poblar selectores de reporte.
 */
function obtenerFiltrosReporte() {
    const ferias = (db.ferias || []).map(f => ({
        id_feria: f.id_feria,
        nombre: f.nombre,
        ordenanza_municipal: f.ordenanza_municipal,
        ubicacion_calle: f.ubicacion_calle || f.calle_referencial || ''
    }));

    const vias = (db.vias || []).map(v => ({
        id_via: v.id_via,
        nombre_via: v.nombre_via,
        tipo_via: v.tipo_via,
        ancho_evacuacion_libre_m: v.ancho_evacuacion_libre_m
    }));

    const idsFeriasSet = new Set(ferias.map(f => f.id_feria));
    const sectores = (db.sectores || [])
        .filter(s => idsFeriasSet.has(s.id_feria))
        .map(s => ({
            id_sector: s.id_sector,
            id_feria: s.id_feria,
            id_via: s.id_via,
            nombre_sector: s.nombre_sector,
            giro_comercial: s.giro_comercial,
            limite_potencia_kw: s.limite_potencia_kw || LIMITE_SECTOR_DEFENSA_CIVIL_KW
        }));

    return { ferias, vias, sectores };
}

module.exports = {
    LIMITE_SECTOR_DEFENSA_CIVIL_KW,
    numeroSeguro,
    porcentajeSeguro,
    calcularMetricasSector,
    generarReporteConsolidado,
    obtenerFiltrosReporte
};
