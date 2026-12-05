// ============================================================================
// SERVICIO DE AUDITORÍA INTEGRAL DE SEGURIDAD (FSAH-4 / ADMINLTE STYLE)
// Registra inmutablemente todas las operaciones y eventos del sistema ferial
// ============================================================================

const { db } = require('../db');
const defaultConnection = require('../db/connection');

let connectionAdapter = defaultConnection;
const sincronizacionesPendientes = new Set();
let ultimoErrorSincronizacion = null;

/**
 * Permite inyectar un adaptador de conexión (mock en pruebas unitarias).
 * @param {Object|null} adapter
 */
function setConnectionAdapter(adapter) {
    connectionAdapter = adapter || defaultConnection;
}

/**
 * Espera a que todas las sincronizaciones en segundo plano finalicen antes de cerrar el entorno.
 * @returns {Promise<void>}
 */
async function esperarSincronizacionesPendientes() {
    while (sincronizacionesPendientes.size > 0) {
        await Promise.allSettled([...sincronizacionesPendientes]);
    }
}

/**
 * Retorna el último error registrado al sincronizar auditoría con PostgreSQL.
 * @returns {Error|null}
 */
function obtenerUltimoErrorSincronizacion() {
    return ultimoErrorSincronizacion;
}

/**
 * Registra un evento en la bitácora de auditoría inmutable del sistema.
 * @param {Object} evento - Datos del evento a auditar
 */
function registrarEvento({
    usuario_responsable = 'SISTEMA',
    nombre_responsable = null,
    rol_responsable = null,
    modulo = 'GENERAL',
    accion,
    detalle,
    ip_origen = '127.0.0.1'
}) {
    if (!db.auditoria_seguridad) db.auditoria_seguridad = [];

    let nombreResuelto = nombre_responsable;
    let rolResuelto = rol_responsable;
    if (!nombreResuelto && Array.isArray(db.usuarios)) {
        const u = db.usuarios.find(usr =>
            String(usr.identificador).toLowerCase() === String(usuario_responsable).toLowerCase()
        );
        if (u) {
            nombreResuelto = `${u.nombres || ''} ${u.apellidos || ''}`.trim();
            if (!rolResuelto && Array.isArray(db.roles)) {
                const r = db.roles.find(rol => rol.id_rol === u.id_rol);
                if (r) rolResuelto = r.nombre_rol;
            }
        }
    }

    const nuevoEvento = {
        id_auditoria: db.auditoria_seguridad.length + 1,
        usuario_responsable: String(usuario_responsable),
        nombre_responsable: nombreResuelto ? String(nombreResuelto) : null,
        rol_responsable: rolResuelto ? String(rolResuelto) : null,
        modulo: String(modulo).toUpperCase(),
        accion: String(accion).toUpperCase(),
        detalle: String(detalle),
        ip_origen: String(ip_origen),
        fecha_hora: new Date()
    };

    db.auditoria_seguridad.push(nuevoEvento);

    // Sincronizar con PostgreSQL cuando el adaptador de conexión esté disponible
    if (connectionAdapter && typeof connectionAdapter.query === 'function') {
        const syncPromise = Promise.resolve()
            .then(() => connectionAdapter.query(
                `INSERT INTO auditoria_seguridad (usuario_responsable, accion, detalle, ip_origen, fecha_hora)
                 VALUES ($1, $2, $3, $4, $5)`,
                [nuevoEvento.usuario_responsable, nuevoEvento.accion, `[${nuevoEvento.modulo}] ${nuevoEvento.detalle}`, nuevoEvento.ip_origen, nuevoEvento.fecha_hora]
            ))
            .catch((err) => {
                ultimoErrorSincronizacion = err;
                const esTestSinPg = process.env.NODE_ENV === 'test' && err && err.code === 'ECONNREFUSED';
                if (!esTestSinPg) {
                    console.error('[AUDITORIA-PG] Error al persistir evento:', err ? (err.code || err.message) : 'Error desconocido');
                }
            })
            .finally(() => {
                sincronizacionesPendientes.delete(syncPromise);
            });
        sincronizacionesPendientes.add(syncPromise);
    }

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
    listarAuditoria,
    setConnectionAdapter,
    esperarSincronizacionesPendientes,
    obtenerUltimoErrorSincronizacion
};
