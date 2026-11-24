/**
 * ============================================================================
 * SERVICIO DE FISCALIZACIÓN EN CAMPO CON LECTOR QR (FSAH-11 / HU-08)
 * ============================================================================
 * Historia de Usuario: FSAH-11 / HU-08
 * Módulo Móvil de Fiscalización en Campo con Lector QR
 * Responsable: Jhover Erickson Vasquez Quispe
 *
 * Criterios de Aceptación:
 * 1. (CA 1 - Comerciante Conforme):
 *    Al escanear el QR oficial de un puesto autorizado, el sistema valida la
 *    firma criptográfica HMAC-SHA256 y verifica el estado real en la base de datos
 *    (estado AUTORIZADO, pago TUPA validado, vigencia de fechas, correspondencia
 *    entre comerciante y puesto). Retorna estado AUTORIZADO, fotografía del titular,
 *    DNI, giro comercial y lista de artefactos eléctricos declarados con potencia total.
 *
 * 2. (CA 2 - Código QR Falso o Adulterado):
 *    Al escanear un QR inexistente, manipulado en su firma criptográfica, con
 *    postulación no aprobada (PENDIENTE_PAGO, PAGO_EN_REVISION, CANCELADA) o vencido,
 *    el sistema deniega la validación con el mensaje exacto:
 *    "AUTORIZACIÓN NO VÁLIDA O INEXISTENTE"
 *    sin exponer datos personales del titular ni información sensible.
 * ============================================================================
 */

const { db } = require('../db');
const credencialService = require('./credencialService');
const auditoriaService = require('./auditoriaService');

const MENSAJE_NO_AUTORIZADO = 'AUTORIZACIÓN NO VÁLIDA O INEXISTENTE';

// Avatar SVG por defecto institucional (Monocromo limpio sin emojis)
const AVATAR_SVG_DEFAULT = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">' +
    '<rect width="120" height="120" fill="#183B46"/>' +
    '<circle cx="60" cy="45" r="24" fill="#C5A15D"/>' +
    '<path d="M24 105 C24 82, 40 72, 60 72 C80 72, 96 82, 96 105 Z" fill="#F4F2EC"/>' +
    '</svg>'
);

/**
 * Parsea e interpreta el texto o payload recibido desde el escáner QR
 * @param {string|object} qrInput - Texto JSON, Base64 o payload estructurado
 * @returns {object|null} Payload normalizado o null si es inválido
 */
function parsearPayloadQR(qrInput) {
    if (!qrInput) return null;

    if (typeof qrInput === 'object') {
        if (qrInput.qrData && typeof qrInput.qrData === 'object') return qrInput.qrData;
        if (qrInput.payload && typeof qrInput.payload === 'object') return qrInput.payload;
        if (typeof qrInput.qr_string === 'string') return parsearPayloadQR(qrInput.qr_string);
        return qrInput;
    }

    if (typeof qrInput === 'string') {
        const trimmed = qrInput.trim();
        if (!trimmed) return null;

        // Intentar JSON directo
        try {
            return JSON.parse(trimmed);
        } catch (_) {}

        // Intentar Base64
        try {
            const decoded = Buffer.from(trimmed, 'base64').toString('utf8');
            return JSON.parse(decoded);
        } catch (_) {}
    }

    return null;
}

/**
 * Obtiene la lista de artefactos eléctricos declarados para una reserva
 * @param {number} idReserva - Identificador de la reserva
 * @returns {object} { artefactos: Array, total_potencia_w: number }
 */
function obtenerArtefactosPorReserva(idReserva) {
    const id = Number(idReserva);
    const declarados = (db.reserva_artefactos || []).filter(item => Number(item.id_reserva) === id);

    let totalW = 0;
    const lista = declarados.map(item => {
        const catalogo = (db.artefactos_catalogo || []).find(cat => cat.id_artefacto === item.id_artefacto);
        const nombreEquipo = item.nombre_equipo || (catalogo ? catalogo.nombre_equipo : 'Equipo Eléctrico');
        const potenciaNominal = item.potencia_nominal_w || (catalogo ? catalogo.potencia_nominal_w : 0);
        const subtotal = item.potencia_subtotal_w || (item.cantidad * potenciaNominal);
        totalW += subtotal;

        return {
            id_artefacto: item.id_artefacto,
            nombre_equipo: nombreEquipo,
            cantidad: item.cantidad,
            potencia_nominal_w: potenciaNominal,
            potencia_subtotal_w: subtotal
        };
    });

    return {
        artefactos: lista,
        total_potencia_w: totalW
    };
}

/**
 * Verifica formal y criptográficamente una credencial municipal escaneada
 * @param {string|object} qrInput - Payload del código QR escaneado
 * @param {object} contexto - { usuario, ipOrigen }
 * @returns {Promise<object>} Resultado detallado de fiscalización
 */
async function verificarAutorizacionQR(qrInput, { usuario = null, ipOrigen = '127.0.0.1' } = {}) {
    const fiscalizadorId = usuario ? (usuario.identificador || `USER-${usuario.id_usuario}`) : 'ANONIMO';

    // 1. Parsear el payload del QR
    const qrData = parsearPayloadQR(qrInput);
    if (!qrData || typeof qrData !== 'object') {
        auditoriaService.registrarEvento({
            usuario_responsable: fiscalizadorId,
            modulo: 'FISCALIZACION',
            accion: 'QR_ESCANEO_RECHAZADO',
            detalle: 'Escaneo de QR rechazado: Estructura de datos ilegible o payload vacío.',
            ip_origen: ipOrigen
        });

        return {
            ok: true,
            valido: false,
            autorizado: false,
            estado: 'NO_AUTORIZADO',
            mensaje: MENSAJE_NO_AUTORIZADO,
            motivo: 'Formato de código QR inválido o ilegible.'
        };
    }

    // 2. Validación de Firma Criptográfica HMAC-SHA256 (Anti-Adulteración)
    const firmaValida = credencialService.verificarFirmaQR(qrData);
    if (!firmaValida) {
        auditoriaService.registrarEvento({
            usuario_responsable: fiscalizadorId,
            modulo: 'FISCALIZACION',
            accion: 'QR_FIRMA_INVALIDA',
            detalle: `ALERTA DE SEGURIDAD: QR adulterado o firma digital inválida para puesto '${qrData.codigo_puesto || 'DESCONOCIDO'}'.`,
            ip_origen: ipOrigen
        });

        return {
            ok: true,
            valido: false,
            autorizado: false,
            estado: 'NO_AUTORIZADO',
            mensaje: MENSAJE_NO_AUTORIZADO,
            motivo: 'Firma digital no coincide con la clave institucional municipal.'
        };
    }

    // 3. Verificación de Estado Real en el Servidor / Base de Datos
    const idReserva = Number(qrData.id_reserva);
    const dniEscaneado = String(qrData.dni || '').trim();
    const codigoPuestoEscaneado = String(qrData.codigo_puesto || '').trim();

    // Buscar la reserva específica en el estado transaccional
    const reserva = (db.reservas || []).find(r => Number(r.id_reserva) === idReserva);

    if (!reserva) {
        auditoriaService.registrarEvento({
            usuario_responsable: fiscalizadorId,
            modulo: 'FISCALIZACION',
            accion: 'QR_RESERVA_INEXISTENTE',
            detalle: `Intento de validación de reserva inexistente ID ${idReserva} (DNI ${dniEscaneado}).`,
            ip_origen: ipOrigen
        });

        return {
            ok: true,
            valido: false,
            autorizado: false,
            estado: 'NO_AUTORIZADO',
            mensaje: MENSAJE_NO_AUTORIZADO,
            motivo: 'La reserva indicada en la credencial no existe en el registro ferial.'
        };
    }

    // Verificar que el estado de la reserva sea formalmente AUTORIZADO
    const estadoReserva = String(reserva.estado_reserva || reserva.estado || '').toUpperCase();
    if (estadoReserva !== 'AUTORIZADO' && estadoReserva !== 'AUTORIZADA') {
        auditoriaService.registrarEvento({
            usuario_responsable: fiscalizadorId,
            modulo: 'FISCALIZACION',
            accion: 'QR_PAGO_NO_AUTORIZADO',
            detalle: `Validación rechazada: Reserva ID ${idReserva} en estado '${estadoReserva}' (Sin pago validado).`,
            ip_origen: ipOrigen
        });

        return {
            ok: true,
            valido: false,
            autorizado: false,
            estado: estadoReserva,
            mensaje: MENSAJE_NO_AUTORIZADO,
            motivo: 'La postulación no cuenta con pago TUPA validado por la administración ferial.'
        };
    }

    // 4. Verificación de Integridad Cruzada: Comerciante y Puesto
    const comerciante = (db.comerciantes || []).find(c => c.id_comerciante === reserva.id_comerciante);
    const puesto = (db.puestos || []).find(p => p.id_puesto === reserva.id_puesto);

    if (comerciante && String(comerciante.dni).trim() !== dniEscaneado) {
        auditoriaService.registrarEvento({
            usuario_responsable: fiscalizadorId,
            modulo: 'FISCALIZACION',
            accion: 'QR_DISCREPANCIA_DNI',
            detalle: `Discrepancia de identidad: DNI en QR (${dniEscaneado}) difiere de base de datos (${comerciante.dni}).`,
            ip_origen: ipOrigen
        });

        return {
            ok: true,
            valido: false,
            autorizado: false,
            estado: 'NO_AUTORIZADO',
            mensaje: MENSAJE_NO_AUTORIZADO,
            motivo: 'El DNI del código QR no coincide con el comerciante titular registrado.'
        };
    }

    if (puesto && String(puesto.codigo_puesto).trim() !== codigoPuestoEscaneado) {
        auditoriaService.registrarEvento({
            usuario_responsable: fiscalizadorId,
            modulo: 'FISCALIZACION',
            accion: 'QR_DISCREPANCIA_PUESTO',
            detalle: `Discrepancia de puesto: Código en QR (${codigoPuestoEscaneado}) difiere de base de datos (${puesto.codigo_puesto}).`,
            ip_origen: ipOrigen
        });

        return {
            ok: true,
            valido: false,
            autorizado: false,
            estado: 'NO_AUTORIZADO',
            mensaje: MENSAJE_NO_AUTORIZADO,
            motivo: 'El puesto del código QR no coincide con el asignado formalmente.'
        };
    }

    // 5. Cargar Datos Complementarios de Feria y Sector
    const sector = puesto ? (db.sectores || []).find(s => s.id_sector === puesto.id_sector) : null;
    const feria = sector ? (db.ferias || []).find(f => f.id_feria === sector.id_feria) : null;

    // Verificar vigencia de fechas si la feria define fecha_fin
    if (feria && feria.fecha_fin) {
        const fechaFin = new Date(feria.fecha_fin + 'T23:59:59Z');
        const hoy = new Date();
        if (hoy > fechaFin) {
            auditoriaService.registrarEvento({
                usuario_responsable: fiscalizadorId,
                modulo: 'FISCALIZACION',
                accion: 'QR_AUTORIZACION_VENCIDA',
                detalle: `Autorización expirada para puesto '${codigoPuestoEscaneado}' (Fin: ${feria.fecha_fin}).`,
                ip_origen: ipOrigen
            });

            return {
                ok: true,
                valido: false,
                autorizado: false,
                estado: 'VENCIDO',
                mensaje: MENSAJE_NO_AUTORIZADO,
                motivo: 'La autorización ferial ha culminado su período de vigencia reglamentario.'
            };
        }
    }

    // 6. Obtener Datos del Titular y Fotografía
    const usuarioTitular = comerciante ? (db.usuarios || []).find(u => u.id_usuario === comerciante.id_usuario) : null;
    const nombreTitular = usuarioTitular
        ? `${usuarioTitular.nombres} ${usuarioTitular.apellidos}`.trim()
        : (qrData.titular || 'Comerciante Titular');

    const fotoTitular = (comerciante && comerciante.foto_url) ? comerciante.foto_url : AVATAR_SVG_DEFAULT;

    // 7. Obtener Artefactos Eléctricos Declarados y Carga Total
    const { artefactos, total_potencia_w } = obtenerArtefactosPorReserva(idReserva);
    const limiteSectorW = sector ? Math.round(Number(sector.limite_potencia_kw || 15) * 1000) : 15000;

    // 8. Registro Conforme en Auditoría
    auditoriaService.registrarEvento({
        usuario_responsable: fiscalizadorId,
        modulo: 'FISCALIZACION',
        accion: 'QR_FISCALIZACION_CONFORME',
        detalle: `Inspección conforme: Puesto ${codigoPuestoEscaneado} verificado formalmente. Titular: ${nombreTitular} (DNI ${dniEscaneado}). Carga: ${total_potencia_w} W.`,
        ip_origen: ipOrigen
    });

    // 9. Retorno Conforme (CA 1)
    return {
        ok: true,
        valido: true,
        autorizado: true,
        estado: 'AUTORIZADO',
        mensaje: 'Autorización municipal vigente y verificada.',
        datos: {
            id_reserva: idReserva,
            estado: 'AUTORIZADO',
            comerciante: {
                dni: dniEscaneado,
                titular: nombreTitular,
                foto_url: fotoTitular,
                giro_comercial: (comerciante && comerciante.giro_comercial) || qrData.giro_comercial || 'GENERAL',
                telefono: (comerciante && comerciante.telefono) || '-',
                condicion_sisfoh: (comerciante && comerciante.condicion_sisfoh) || 'NO_EVALUADO'
            },
            puesto: {
                codigo_puesto: codigoPuestoEscaneado,
                dimensiones: '2.00 m x 2.00 m (4.00 m²)',
                nombre_sector: sector ? sector.nombre_sector : 'Sector Comercial',
                nombre_feria: feria ? feria.nombre : (qrData.feria || 'Feria Municipal'),
                ordenanza_municipal: feria ? feria.ordenanza_municipal : (qrData.ordenanza || 'OM-045-2026-MPH'),
                ubicacion_calle: (feria && feria.ubicacion_calle) || (puesto && puesto.descripcion) || 'Vía Pública Autorizada'
            },
            artefactos_electricos: artefactos,
            total_potencia_w: total_potencia_w,
            limite_potencia_sector_w: limiteSectorW,
            cumple_limite_cenepred: total_potencia_w <= limiteSectorW,
            vigencia: {
                fecha_inicio: feria ? feria.fecha_inicio : (qrData.fecha_inicio || '2026-11-20'),
                fecha_fin: feria ? feria.fecha_fin : (qrData.fecha_fin || '2026-12-31')
            },
            verificado_en: new Date().toISOString(),
            fiscalizador: fiscalizadorId
        }
    };
}

module.exports = {
    parsearPayloadQR,
    obtenerArtefactosPorReserva,
    verificarAutorizacionQR,
    MENSAJE_NO_AUTORIZADO,
    AVATAR_SVG_DEFAULT
};
