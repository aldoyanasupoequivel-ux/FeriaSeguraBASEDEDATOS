// ============================================================================
// SERVICIO DE CATASTRO Y PUESTOS (HISTORIA FSAH-5)
// Responsable: Edson Nain Huaman Huacre (Developer / Dev 3)
// Delimitación de vías, ferias, sectores y puestos reglamentarios (2.00 x 2.00 m)
// ============================================================================

const { db } = require('../db');

/**
 * Validar y registrar una nueva feria municipal autorizada por ordenanza.
 */
function crearFeria(datos) {
    const { nombre, ordenanza_municipal, fecha_inicio, fecha_fin, activa = true } = datos;

    if (!nombre || !nombre.trim()) {
        throw new Error('El nombre de la feria es obligatorio.');
    }
    if (!ordenanza_municipal || !ordenanza_municipal.trim()) {
        throw new Error('La ordenanza municipal de aprobación es obligatoria.');
    }
    if (!fecha_inicio || !fecha_fin) {
        throw new Error('Las fechas de inicio y fin de feria son obligatorias.');
    }

    const nuevaFeria = {
        id_feria: (db.ferias && db.ferias.length > 0) ? Math.max(...db.ferias.map(f => f.id_feria)) + 1 : 1,
        nombre: nombre.trim(),
        ordenanza_municipal: ordenanza_municipal.trim().toUpperCase(),
        fecha_inicio,
        fecha_fin,
        activa: Boolean(activa)
    };

    if (!db.ferias) db.ferias = [];
    db.ferias.push(nuevaFeria);
    return nuevaFeria;
}

/**
 * Registrar una vía con corredor de evacuación libre según normas CENEPRED (mínimo 3.00 m).
 */
function crearVia(datos) {
    const { nombre_via, tipo_via = 'AVENIDA', ancho_total_m, ancho_evacuacion_libre_m } = datos;

    if (!nombre_via || !nombre_via.trim()) {
        throw new Error('El nombre de la vía es obligatorio.');
    }

    const tipoValido = ['AVENIDA', 'JIRON', 'CALLE'].includes(String(tipo_via).toUpperCase());
    if (!tipoValido) {
        throw new Error("El tipo de vía debe ser 'AVENIDA', 'JIRON' o 'CALLE'.");
    }

    const anchoTotal = parseFloat(ancho_total_m);
    const anchoEvacuacion = parseFloat(ancho_evacuacion_libre_m);

    if (isNaN(anchoTotal) || anchoTotal <= 0) {
        throw new Error('El ancho total de la vía debe ser un número positivo.');
    }

    // Regla estricta CENEPRED y Defensa Civil: corredor libre >= 3.00 metros
    if (isNaN(anchoEvacuacion) || anchoEvacuacion < 3.00) {
        throw new Error('El ancho de evacuación libre debe ser mínimo de 3.00 metros conforme a normas CENEPRED y Defensa Civil.');
    }

    if (anchoEvacuacion > anchoTotal) {
        throw new Error('El ancho de evacuación libre no puede superar el ancho total de la vía.');
    }

    const nuevaVia = {
        id_via: (db.vias && db.vias.length > 0) ? Math.max(...db.vias.map(v => v.id_via)) + 1 : 1,
        nombre_via: nombre_via.trim(),
        tipo_via: String(tipo_via).toUpperCase(),
        ancho_total_m: Number(anchoTotal.toFixed(2)),
        ancho_evacuacion_libre_m: Number(anchoEvacuacion.toFixed(2))
    };

    if (!db.vias) db.vias = [];
    db.vias.push(nuevaVia);
    return nuevaVia;
}

/**
 * Delimitar un sector comercial con límite de potencia fija de 15.00 kW por normas de seguridad.
 */
function crearSector(datos) {
    const { id_feria, id_via, nombre_sector, giro_comercial, limite_potencia_kw = 15.00 } = datos;

    if (!id_feria || !db.ferias.some(f => f.id_feria === parseInt(id_feria, 10))) {
        throw new Error(`Feria con ID ${id_feria} no encontrada.`);
    }
    if (!id_via || !db.vias.some(v => v.id_via === parseInt(id_via, 10))) {
        throw new Error(`Vía con ID ${id_via} no encontrada.`);
    }
    if (!nombre_sector || !nombre_sector.trim()) {
        throw new Error('El nombre del sector comercial es obligatorio.');
    }
    if (!giro_comercial || !giro_comercial.trim()) {
        throw new Error('El giro comercial del sector es obligatorio.');
    }

    const limiteKw = parseFloat(limite_potencia_kw);
    // Regla de Defensa Civil: tope máximo de 15.00 kW
    if (isNaN(limiteKw) || limiteKw <= 0 || limiteKw > 15.00) {
        throw new Error('El límite de potencia por sector no puede exceder los 15.00 kW según normas de Defensa Civil.');
    }

    const nuevoSector = {
        id_sector: (db.sectores && db.sectores.length > 0) ? Math.max(...db.sectores.map(s => s.id_sector)) + 1 : 1,
        id_feria: parseInt(id_feria, 10),
        id_via: parseInt(id_via, 10),
        nombre_sector: nombre_sector.trim(),
        giro_comercial: giro_comercial.trim().toUpperCase(),
        limite_potencia_kw: Number(limiteKw.toFixed(2))
    };

    if (!db.sectores) db.sectores = [];
    db.sectores.push(nuevoSector);
    return nuevoSector;
}

/**
 * Generación masiva de puestos reglamentarios numerados (2.00 x 2.00 m = 4.00 m²).
 * Cumple con el Criterio 1 y Criterio 2 (Caso Borde: Código Duplicado).
 */
function generarPuestosMasivos(parametros) {
    const {
        id_sector,
        prefijo = 'MC-ART',
        cantidad = 40,
        inicioCorrelativo = 1,
        ancho_m = 2.00,
        largo_m = 2.00
    } = parametros;

    const sectorId = parseInt(id_sector, 10);
    const sector = (db.sectores || []).find(s => s.id_sector === sectorId);
    if (!sector) {
        throw new Error(`El sector con ID ${sectorId} no existe en el sistema de catastro.`);
    }

    const cant = parseInt(cantidad, 10);
    if (isNaN(cant) || cant <= 0) {
        throw new Error('La cantidad de puestos a generar debe ser un número entero mayor a 0.');
    }

    // Regla reglamentaria: Las medidas de los puestos deben ser estrictamente 2.00 m x 2.00 m (4.00 m²)
    const anchoNum = parseFloat(ancho_m);
    const largoNum = parseFloat(largo_m);
    if (anchoNum !== 2.00 || largoNum !== 2.00) {
        throw new Error('Las medidas del puesto ferial deben ser estrictamente de 2.00 m x 2.00 m (área 4.00 m²) según normativa municipal.');
    }

    const prefijoLimpio = String(prefijo).trim().toUpperCase();
    if (!prefijoLimpio) {
        throw new Error('El prefijo de nomenclatura del puesto es obligatorio.');
    }

    // Validar de antemano si alguno de los códigos ya existe (Criterio 2: Código Duplicado)
    const inicio = parseInt(inicioCorrelativo, 10) || 1;
    const codigosAGenerar = [];
    for (let i = 0; i < cant; i++) {
        const correlativo = String(inicio + i).padStart(2, '0');
        const codigo = `${prefijoLimpio}-${correlativo}`;
        
        // Verificar duplicidad en la base de datos
        const existe = (db.puestos || []).some(p => p.codigo_puesto === codigo);
        if (existe) {
            throw new Error(`El código de puesto ya se encuentra registrado: '${codigo}'.`);
        }
        codigosAGenerar.push(codigo);
    }

    // Insertar registros con medidas exactas de 2x2m y estado DISPONIBLE
    if (!db.puestos) db.puestos = [];
    let idBase = db.puestos.length > 0 ? Math.max(...db.puestos.map(p => p.id_puesto)) : 0;

    const puestosCreados = [];
    for (const codigo of codigosAGenerar) {
        idBase++;
        const nuevoPuesto = {
            id_puesto: idBase,
            id_sector: sectorId,
            codigo_puesto: codigo,
            ancho_m: 2.00,
            largo_m: 2.00,
            area_m2: 4.00,
            estado: 'DISPONIBLE',
            motivo_bloqueo: null
        };
        db.puestos.push(nuevoPuesto);
        puestosCreados.push(nuevoPuesto);
    }

    return {
        exito: true,
        sector: sector.nombre_sector,
        total_generados: puestosCreados.length,
        puestos: puestosCreados
    };
}

/**
 * Bloquear puesto por motivos de seguridad (hidrantes, rampas de evacuación).
 * Cumple con el Criterio 3 (Bloqueo de Puestos por Seguridad).
 */
function bloquearPuesto(idPuesto, motivoBloqueo, usuarioResponsable = 'ADMIN_MUNICIPAL') {
    const id = parseInt(idPuesto, 10);
    const puesto = (db.puestos || []).find(p => p.id_puesto === id);

    if (!puesto) {
        throw new Error(`El puesto con ID ${idPuesto} no existe.`);
    }

    if (!motivoBloqueo || !motivoBloqueo.trim()) {
        throw new Error('Debe especificar el motivo de seguridad para bloquear el puesto (ej: hidrante de bomberos o rampa).');
    }

    puesto.estado = 'BLOQUEADO';
    puesto.motivo_bloqueo = motivoBloqueo.trim();

    // Registrar evento de seguridad en auditoría
    if (!db.auditoria_seguridad) db.auditoria_seguridad = [];
    db.auditoria_seguridad.push({
        id_auditoria: db.auditoria_seguridad.length + 1,
        usuario_responsable: usuarioResponsable,
        accion: 'PUESTO_BLOQUEADO_SEGURIDAD',
        detalle: `Puesto ${puesto.codigo_puesto} inhabilitado por seguridad: ${puesto.motivo_bloqueo}`,
        ip_origen: '127.0.0.1',
        fecha_hora: new Date()
    });

    return puesto;
}

/**
 * Desbloquear puesto previamente inhabilitado por seguridad.
 */
function desbloquearPuesto(idPuesto, usuarioResponsable = 'ADMIN_MUNICIPAL') {
    const id = parseInt(idPuesto, 10);
    const puesto = (db.puestos || []).find(p => p.id_puesto === id);

    if (!puesto) {
        throw new Error(`El puesto con ID ${idPuesto} no existe.`);
    }

    puesto.estado = 'DISPONIBLE';
    puesto.motivo_bloqueo = null;

    if (!db.auditoria_seguridad) db.auditoria_seguridad = [];
    db.auditoria_seguridad.push({
        id_auditoria: db.auditoria_seguridad.length + 1,
        usuario_responsable: usuarioResponsable,
        accion: 'PUESTO_DESBLOQUEADO_SEGURIDAD',
        detalle: `Puesto ${puesto.codigo_puesto} restablecido a estado DISPONIBLE.`,
        ip_origen: '127.0.0.1',
        fecha_hora: new Date()
    });

    return puesto;
}

/**
 * Consultar puestos filtrados por sector o estado.
 */
function listarPuestos(idSector = null) {
    let lista = db.puestos || [];
    if (idSector) {
        lista = lista.filter(p => p.id_sector === parseInt(idSector, 10));
    }
    return lista;
}

/**
 * Consultar sectores zonificados.
 */
function listarSectores(idFeria = null) {
    let lista = db.sectores || [];
    if (idFeria) {
        lista = lista.filter(s => s.id_feria === parseInt(idFeria, 10));
    }
    return lista;
}

/**
 * Consultar vías delimitadas.
 */
function listarVias() {
    return db.vias || [];
}

/**
 * Consultar ferias municipales.
 */
function listarFerias() {
    return db.ferias || [];
}

module.exports = {
    crearFeria,
    crearVia,
    crearSector,
    generarPuestosMasivos,
    bloquearPuesto,
    desbloquearPuesto,
    listarPuestos,
    listarSectores,
    listarVias,
    listarFerias
};
