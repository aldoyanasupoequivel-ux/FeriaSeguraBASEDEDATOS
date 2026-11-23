// ============================================================================
// SERVICIO DE AUDITORÍA INTEGRAL DE SEGURIDAD (FSAH-4 / ADMINLTE STYLE)
// Registra inmutablemente todas las operaciones y eventos del sistema ferial
// ============================================================================

const { db } = require('../db');

/**
 * Registra un evento en la bitácora de auditoría inmutable del sistema.
 * @param {Object} evento - Datos del evento a auditar
 */
function registrarEvento({ usuario_responsable = 'SISTEMA', modulo = 'GENERAL', accion, detalle, ip_origen = '127.0.0.1' }) {
    if (!db.auditoria_seguridad) db.auditoria_seguridad = [];
    
    const nuevoEvento = {
        id_auditoria: db.auditoria_seguridad.length + 1,
        usuario_responsable: String(usuario_responsable),
        modulo: String(modulo).toUpperCase(),
        accion: String(accion).toUpperCase(),
        detalle: String(detalle),
        ip_origen: String(ip_origen),
        fecha_hora: new Date()
    };

    db.auditoria_seguridad.push(nuevoEvento);

    // Intentar sincronizar con PostgreSQL en segundo plano si la conexión está disponible
    try {
        const connection = require('../db/connection');
        connection.query(
            `INSERT INTO auditoria_seguridad (usuario_responsable, accion, detalle, ip_origen, fecha_hora)
             VALUES ($1, $2, $3, $4, $5)`,
            [nuevoEvento.usuario_responsable, nuevoEvento.accion, `[${nuevoEvento.modulo}] ${nuevoEvento.detalle}`, nuevoEvento.ip_origen, nuevoEvento.fecha_hora]
        ).catch(() => {});
    } catch (_) {}

    return nuevoEvento;
}

/**
 * Consulta la bitácora de auditoría con filtros avanzados de búsqueda y módulo.
 */
function listarAuditoria({ modulo, busqueda, limite = 150 } = {}) {
    let lista = [...(db.auditoria_seguridad || [])].reverse();

    if (modulo && modulo !== 'TODOS') {
        lista = lista.filter(item => {
            const mod = item.modulo || (item.detalle && item.detalle.match(/\[([A-Z_]+)\]/)?.[1]) || 'GENERAL';
            return mod === modulo.toUpperCase();
        });
    }

    if (busqueda && busqueda.trim()) {
        const q = busqueda.trim().toLowerCase();
        lista = lista.filter(item => 
            (item.usuario_responsable && item.usuario_responsable.toLowerCase().includes(q)) ||
            (item.accion && item.accion.toLowerCase().includes(q)) ||
            (item.detalle && item.detalle.toLowerCase().includes(q)) ||
            (item.ip_origen && item.ip_origen.toLowerCase().includes(q)) ||
            (item.modulo && item.modulo.toLowerCase().includes(q))
        );
    }

    return lista.slice(0, parseInt(limite, 10) || 150);
}

module.exports = {
    registrarEvento,
    listarAuditoria
};
