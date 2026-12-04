// ============================================================================
// SERVICIO DE CATASTRO Y PUESTOS (HISTORIA FSAH-5)
// Responsable: Edson Nain Huaman Huacre (Developer / Dev 3)
// Delimitación de vías, ferias, sectores y puestos reglamentarios (2.00 x 2.00 m)
// ============================================================================

const { db } = require('../db');
const defaultConnection = require('../db/connection');

let connectionAdapter = defaultConnection;
const sincronizacionesPendientes = new Set();

/**
 * Permite inyectar un adaptador de conexión (mock en pruebas unitarias).
 * @param {Object|null} adapter
 */
function setConnectionAdapter(adapter) {
    connectionAdapter = adapter || defaultConnection;
}

/**
 * Espera a que todas las sincronizaciones en segundo plano de catastro finalicen.
 * @returns {Promise<void>}
 */
async function esperarSincronizacionesPendientes() {
    while (sincronizacionesPendientes.size > 0) {
        await Promise.allSettled([...sincronizacionesPendientes]);
    }
}

/**
 * Sincroniza una operación de catastro con PostgreSQL manejando errores explícitamente.
 * @param {string} sql
 * @param {Array<any>} params
 * @returns {Promise<void>}
 */
function sincronizarCatastroPg(sql, params) {
    if (!connectionAdapter || typeof connectionAdapter.query !== 'function') {
        return Promise.resolve();
    }
    const syncPromise = Promise.resolve()
        .then(() => connectionAdapter.query(sql, params))
        .catch((err) => {
            const esTestSinPg = process.env.NODE_ENV === 'test' && err && err.code === 'ECONNREFUSED';
            if (!esTestSinPg) {
                console.error('[CATASTRO-PG] Error al sincronizar catastro:', err ? (err.code || err.message) : 'Error desconocido');
            }
        })
        .finally(() => {
            sincronizacionesPendientes.delete(syncPromise);
        });
    sincronizacionesPendientes.add(syncPromise);
    return syncPromise;
}

const CONECTORES_MINUSCULA = new Set(['a', 'al', 'de', 'del', 'en', 'y', 'o', 'por', 'para', 'con']);

function normalizarTituloEspanol(texto) {
    const limpio = String(texto || '').trim().replace(/\s+/g, ' ');
    if (!limpio) return '';
    return limpio
        .split(' ')
        .map((palabra, idx) => {
            if (!palabra) return palabra;
            if (/^[-.,()/]+$/.test(palabra)) return palabra;
            // Mantener siglas cortas en mayúscula (ej. MPH, TUPA, GIS, HTTP) si ya vienen así
            if (/^[A-ZÁÉÍÓÚÜÑ0-9.-]{2,6}$/.test(palabra) && /[A-ZÁÉÍÓÚÜÑ]/.test(palabra) && !/[a-záéíóúüñ]/.test(palabra)) {
                return palabra;
            }
            const lower = palabra.toLowerCase();
            if (idx > 0 && CONECTORES_MINUSCULA.has(lower)) {
                return lower;
            }
            return lower.replace(/[a-záéíóúüñ]/i, (ch) => ch.toUpperCase());
        })
        .join(' ');
}

function validarYNormalizarNombreFeria(nombre) {
    if (!nombre || typeof nombre !== 'string' || !nombre.trim()) {
        throw new Error('El nombre de la feria es obligatorio.');
    }
    const limpio = nombre.trim().replace(/\s+/g, ' ');
    if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9\s.,()\-°]+$/.test(limpio) || !/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(limpio) || limpio.length < 2) {
        throw new Error('El nombre de la feria solo admite letras, números, espacios, guiones y puntuación básica (Ej: Feria Huamanga Segura - Navidad 2026).');
    }
    return normalizarTituloEspanol(limpio);
}

function validarYNormalizarOrdenanza(ordenanza) {
    if (!ordenanza || typeof ordenanza !== 'string' || !ordenanza.trim()) {
        throw new Error('La ordenanza municipal de aprobación es obligatoria.');
    }
    const upper = ordenanza.trim().toUpperCase().replace(/\s+/g, '-');
    if (!/^[A-Z0-9-]+$/.test(upper) || !/[A-Z]/.test(upper) || !/[0-9]/.test(upper) || upper.length < 4 || upper.length > 30) {
        throw new Error('La ordenanza municipal debe usar solo letras mayúsculas, números y guiones (Ej: OM-045-2026-MPH).');
    }
    return upper;
}

function validarYNormalizarUbicacionFeria(ubicacion) {
    const limpio = String(ubicacion || '').trim().replace(/\s+/g, ' ');
    if (!limpio) {
        throw new Error('La calle o zona referencial es obligatoria.');
    }
    if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9\s.,\-°/]+$/.test(limpio) || !/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(limpio) || limpio.length < 2) {
        throw new Error('La calle o zona referencial solo admite letras, números, espacios, comas, puntos y guiones (Ej: Av. Mariscal Cáceres cuadras 8 a 11, Jr. 28 de Julio).');
    }
    return normalizarTituloEspanol(limpio);
}

/**
 * Validar y registrar una nueva feria municipal autorizada por ordenanza.
 */
function crearFeria(datos) {
    const {
        nombre,
        ordenanza_municipal,
        fecha_inicio,
        fecha_fin,
        activa = true,
        descripcion = '',
        giro_comercial = 'ARTESANIAS',
        imagen_url = '',
        ubicacion_calle = 'Vía Pública Municipal',
        trazado_linea = null
    } = datos;

    const nombreNormalizado = validarYNormalizarNombreFeria(nombre);
    const ordenanzaNormalizada = validarYNormalizarOrdenanza(ordenanza_municipal);
    const ubicacionNormalizada = validarYNormalizarUbicacionFeria(ubicacion_calle);
    if (!fecha_inicio || !fecha_fin) {
        throw new Error('Las fechas de inicio y fin de feria son obligatorias.');
    }

    const nuevaFeria = {
        id_feria: (db.ferias && db.ferias.length > 0) ? Math.max(...db.ferias.map(f => f.id_feria)) + 1 : 1,
        nombre: nombreNormalizado,
        ordenanza_municipal: ordenanzaNormalizada,
        fecha_inicio,
        fecha_fin,
        descripcion: descripcion.trim(),
        giro_comercial: String(giro_comercial).trim().toUpperCase(),
        imagen_url: (imagen_url && typeof imagen_url === 'string') ? imagen_url.trim() : '',
        ubicacion_calle: ubicacionNormalizada,
        trazado_linea: trazado_linea || null,
        lineas: datos.lineas || [],
        activa: Boolean(activa),
        publicada: Boolean(datos.publicada || false)
    };

    if (!db.ferias) db.ferias = [];
    db.ferias.push(nuevaFeria);

    // Crear un sector comercial por defecto para albergar los puestos de esta feria
    if (!db.sectores) db.sectores = [];
    const nuevoSectorId = db.sectores.length > 0 ? Math.max(...db.sectores.map(s => s.id_sector)) + 1 : 1;
    const sectorDefecto = {
        id_sector: nuevoSectorId,
        id_feria: nuevaFeria.id_feria,
        id_via: 1,
        nombre_sector: `Sector Principal - ${nuevaFeria.nombre}`,
        giro_comercial: nuevaFeria.giro_comercial,
        limite_potencia_kw: 15.00
    };
    db.sectores.push(sectorDefecto);

    sincronizarCatastroPg(
        `INSERT INTO ferias (id_feria, nombre, ordenanza_municipal, fecha_inicio, fecha_fin, activa)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id_feria) DO NOTHING`,
        [nuevaFeria.id_feria, nuevaFeria.nombre, nuevaFeria.ordenanza_municipal, nuevaFeria.fecha_inicio, nuevaFeria.fecha_fin, nuevaFeria.activa]
    );

    return nuevaFeria;
}

/**
 * Actualizar datos de una feria existente.
 */
function actualizarFeria(idFeria, datos) {
    const id = parseInt(idFeria, 10);
    const feria = (db.ferias || []).find(f => f.id_feria === id);
    if (!feria) {
        throw new Error(`Feria con ID ${id} no encontrada.`);
    }

    if (datos.nombre !== undefined) feria.nombre = validarYNormalizarNombreFeria(datos.nombre);
    if (datos.ordenanza_municipal !== undefined) feria.ordenanza_municipal = validarYNormalizarOrdenanza(datos.ordenanza_municipal);
    if (datos.fecha_inicio) feria.fecha_inicio = datos.fecha_inicio;
    if (datos.fecha_fin) feria.fecha_fin = datos.fecha_fin;
    if (datos.descripcion !== undefined) feria.descripcion = datos.descripcion.trim();
    if (datos.giro_comercial) feria.giro_comercial = datos.giro_comercial.trim().toUpperCase();
    if (datos.imagen_url) feria.imagen_url = datos.imagen_url.trim();
    if (datos.ubicacion_calle !== undefined) feria.ubicacion_calle = validarYNormalizarUbicacionFeria(datos.ubicacion_calle);
    if (datos.trazado_linea !== undefined) feria.trazado_linea = datos.trazado_linea;
    if (datos.activa !== undefined) feria.activa = Boolean(datos.activa);

    return feria;
}

/**
 * Eliminar una feria si no tiene reservas activas.
 */
function eliminarFeria(idFeria) {
    const id = parseInt(idFeria, 10);
    const idx = (db.ferias || []).findIndex(f => f.id_feria === id);
    if (idx === -1) {
        throw new Error(`Feria con ID ${id} no encontrada.`);
    }

    // Obtener sectores vinculados
    const sectoresIds = (db.sectores || []).filter(s => s.id_feria === id).map(s => s.id_sector);
    const puestosVinculados = (db.puestos || []).filter(p => sectoresIds.includes(p.id_sector));

    const tieneReservas = puestosVinculados.some(p => p.estado === 'RESERVADO' || p.estado === 'AUTORIZADO');
    if (tieneReservas) {
        throw new Error('No se puede eliminar la feria porque cuenta con puestos reservados o autorizados.');
    }

    // Eliminar puestos
    db.puestos = (db.puestos || []).filter(p => !sectoresIds.includes(p.id_sector));
    // Eliminar sectores
    db.sectores = (db.sectores || []).filter(s => s.id_feria !== id);
    // Eliminar feria
    const feriaEliminada = db.ferias.splice(idx, 1)[0];

    sincronizarCatastroPg('DELETE FROM ferias WHERE id_feria = $1', [id]);

    return { exito: true, mensaje: `Feria '${feriaEliminada.nombre}' eliminada correctamente.` };
}

/**
 * Guardar de forma completa e interactiva el plano de una feria:
 * Guarda su trazado de calle y reemplaza/sincroniza los puestos 2x2m con snap magnético.
 */
function guardarPlanoFeria(idFeria, datos, usuarioResponsable = 'ADMIN_MUNICIPAL') {
    const id = parseInt(idFeria, 10);
    const feria = (db.ferias || []).find(f => f.id_feria === id);
    if (!feria) {
        throw new Error(`Feria con ID ${id} no encontrada.`);
    }

    const { trazado_linea, lineas, puestos = [] } = datos;

    if (trazado_linea) {
        feria.trazado_linea = trazado_linea;
    }
    if (lineas) {
        feria.lineas = lineas;
    }
    feria.publicada = true;

    // Obtener o crear sector para esta feria
    let sector = (db.sectores || []).find(s => s.id_feria === id);
    if (!sector) {
        const nuevoSectorId = (db.sectores && db.sectores.length > 0) ? Math.max(...db.sectores.map(s => s.id_sector)) + 1 : 1;
        sector = {
            id_sector: nuevoSectorId,
            id_feria: id,
            id_via: 1,
            nombre_sector: `Sector Principal - ${feria.nombre}`,
            giro_comercial: feria.giro_comercial || 'ARTESANIAS',
            limite_potencia_kw: 15.00
        };
        db.sectores.push(sector);
    }

    // Reemplazar puestos no reservados/no autorizados
    const puestosActuales = (db.puestos || []).filter(p => p.id_sector === sector.id_sector);
    const puestosBloqueadosOcupados = puestosActuales.filter(p => p.estado === 'RESERVADO' || p.estado === 'AUTORIZADO');

    // Preservar los que están ocupados por reservas
    const nuevosPuestos = [...puestosBloqueadosOcupados];
    let nextId = (db.puestos && db.puestos.length > 0) ? Math.max(...db.puestos.map(p => p.id_puesto)) + 1 : 1;

    puestos.forEach((p, idx) => {
        // Si ya existe y está reservado, mantenerlo
        const existente = puestosBloqueadosOcupados.find(e => e.codigo_puesto === p.codigo_puesto);
        if (existente) return;

        const tipoEspacio = p.tipo_espacio || 'COMERCIAL';
        let estadoCalculado = 'DISPONIBLE';
        let motivo = null;

        if (tipoEspacio === 'INTERSECCION') {
            estadoCalculado = 'BLOQUEADO';
            motivo = 'Paso Peatonal / Intersección de Vía Libre';
        } else if (tipoEspacio === 'DEFENSA_CIVIL') {
            estadoCalculado = 'BLOQUEADO';
            motivo = 'Espacio de Seguridad Defensa Civil / CENEPRED';
        } else if (p.estado === 'BLOQUEADO') {
            estadoCalculado = 'BLOQUEADO';
            motivo = p.motivo_bloqueo || 'Inhabilitado por seguridad';
        }

        const puestoObj = {
            id_puesto: p.id_puesto || nextId++,
            id_sector: sector.id_sector,
            id_linea: p.id_linea !== undefined ? p.id_linea : null,
            codigo_puesto: p.codigo_puesto || `FSAH-${String(idx + 1).padStart(2, '0')}`,
            ancho_m: 2.00,
            largo_m: 2.00,
            area_m2: 4.00,
            precio_tupa: parseFloat(p.precio_tupa) || 45.00,
            descripcion: p.descripcion || 'Puesto ferial estandarizado 2.00 m x 2.00 m',
            latitud: p.latitud !== undefined ? Number(p.latitud) : null,
            longitud: p.longitud !== undefined ? Number(p.longitud) : null,
            tipo_espacio: tipoEspacio,
            acera: p.acera || 'IZQUIERDA',
            poligono: p.poligono || null,
            orden_secuencia: idx + 1,
            estado: estadoCalculado,
            motivo_bloqueo: motivo
        };
        nuevosPuestos.push(puestoObj);
    });

    // Actualizar puestos del sector en db
    db.puestos = (db.puestos || []).filter(p => p.id_sector !== sector.id_sector).concat(nuevosPuestos);

    // Auditoría
    if (!db.auditoria_seguridad) db.auditoria_seguridad = [];
    db.auditoria_seguridad.push({
        id_auditoria: db.auditoria_seguridad.length + 1,
        usuario_responsable: usuarioResponsable,
        accion: 'PLANO_FERIA_ACTUALIZADO',
        detalle: `Plano de la feria '${feria.nombre}' actualizado con ${nuevosPuestos.length} casilleros georreferenciados.`,
        ip_origen: '127.0.0.1',
        fecha_hora: new Date()
    });

    return {
        exito: true,
        mensaje: `Plano de la feria '${feria.nombre}' guardado exitosamente con ${nuevosPuestos.length} casilleros.`,
        feria,
        total_puestos: nuevosPuestos.length,
        puestos: nuevosPuestos
    };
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

    const baseLat = parseFloat(parametros.latitud_inicio) || -13.162850;
    const baseLng = parseFloat(parametros.longitud_inicio) || -74.223400;
    const hasEnd = (parametros.latitud_fin !== undefined && parametros.longitud_fin !== undefined);
    const endLat = parseFloat(parametros.latitud_fin);
    const endLng = parseFloat(parametros.longitud_fin);
    const precioBase = parseFloat(parametros.precio_tupa) || 45.00;
    const descBase = parametros.descripcion ? String(parametros.descripcion).trim() : 'Puesto ferial estandarizado 2.00 m x 2.00 m';

    const puestosCreados = [];
    for (let i = 0; i < codigosAGenerar.length; i++) {
        const codigo = codigosAGenerar[i];
        idBase++;
        // Proyección de coordenadas a lo largo del tramo de calle seleccionado
        let lat, lng;
        if (hasEnd && codigosAGenerar.length > 1) {
            const fraction = i / (codigosAGenerar.length - 1);
            lat = Number((baseLat + fraction * (endLat - baseLat)).toFixed(8));
            lng = Number((baseLng + fraction * (endLng - baseLng)).toFixed(8));
        } else {
            lat = Number((baseLat - (i * 0.000085)).toFixed(8));
            lng = Number((baseLng - (i * 0.000080)).toFixed(8));
        }

        const nuevoPuesto = {
            id_puesto: idBase,
            id_sector: sectorId,
            codigo_puesto: codigo,
            ancho_m: 2.00,
            largo_m: 2.00,
            area_m2: 4.00,
            precio_tupa: precioBase,
            descripcion: `${descBase} - Casillero ${codigo}`,
            latitud: lat,
            longitud: lng,
            estado: 'DISPONIBLE',
            motivo_bloqueo: null
        };
        db.puestos.push(nuevoPuesto);
        puestosCreados.push(nuevoPuesto);

        // Si PostgreSQL está activo, insertar también en PostgreSQL
        sincronizarCatastroPg(
            `INSERT INTO puestos (id_puesto, id_sector, codigo_puesto, ancho_m, largo_m, area_m2, precio_tupa, descripcion, latitud, longitud, estado)
             VALUES ($1, $2, $3, 2.00, 2.00, 4.00, $4, $5, $6, $7, 'DISPONIBLE')
             ON CONFLICT (codigo_puesto) DO NOTHING`,
            [nuevoPuesto.id_puesto, nuevoPuesto.id_sector, nuevoPuesto.codigo_puesto, nuevoPuesto.precio_tupa, nuevoPuesto.descripcion, nuevoPuesto.latitud, nuevoPuesto.longitud]
        );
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
 * Consultar ferias municipales con estadísticas calculadas en tiempo real.
 * @param {boolean} soloPublicadas - Si es true, solo retorna ferias con estado publicada !== false y activas
 */
function listarFerias(soloPublicadas = false) {
    let ferias = db.ferias || [];
    if (soloPublicadas) {
        ferias = ferias.filter(f => f.publicada !== false && f.activa);
    }
    return ferias.map(f => {
        const sectoresFeria = (db.sectores || []).filter(s => s.id_feria === f.id_feria);
        const sectorIds = sectoresFeria.map(s => s.id_sector);
        const puestosFeria = (db.puestos || []).filter(p => sectorIds.includes(p.id_sector));

        const disponibles = puestosFeria.filter(p => p.estado === 'DISPONIBLE' && p.tipo_espacio !== 'INTERSECCION' && p.tipo_espacio !== 'DEFENSA_CIVIL').length;
        const reservados = puestosFeria.filter(p => p.estado === 'RESERVADO').length;
        const autorizados = puestosFeria.filter(p => p.estado === 'AUTORIZADO').length;
        const bloqueados = puestosFeria.filter(p => p.estado === 'BLOQUEADO').length;

        return {
            ...f,
            total_puestos: puestosFeria.length,
            puestos_disponibles: disponibles,
            puestos_reservados: reservados,
            puestos_autorizados: autorizados,
            puestos_bloqueados: bloqueados,
            puestos: puestosFeria
        };
    });
}

/**
 * Obtener los datos y puestos georreferenciados de una feria por su ID.
 */
function obtenerFeria(idFeria) {
    const id = parseInt(idFeria, 10);
    const feria = (db.ferias || []).find(f => f.id_feria === id);
    if (!feria) return null;

    const sectoresFeria = (db.sectores || []).filter(s => s.id_feria === feria.id_feria);
    const sectorIds = sectoresFeria.map(s => s.id_sector);
    const puestosFeria = (db.puestos || []).filter(p => sectorIds.includes(p.id_sector));

    const disponibles = puestosFeria.filter(p => p.estado === 'DISPONIBLE' && p.tipo_espacio !== 'INTERSECCION' && p.tipo_espacio !== 'DEFENSA_CIVIL').length;
    const reservados = puestosFeria.filter(p => p.estado === 'RESERVADO').length;
    const autorizados = puestosFeria.filter(p => p.estado === 'AUTORIZADO').length;
    const bloqueados = puestosFeria.filter(p => p.estado === 'BLOQUEADO').length;

    return {
        ...feria,
        total_puestos: puestosFeria.length,
        puestos_disponibles: disponibles,
        puestos_reservados: reservados,
        puestos_autorizados: autorizados,
        puestos_bloqueados: bloqueados,
        puestos: puestosFeria
    };
}

/**
 * Eliminar un puesto del catastro.
 * Solo permitido si el puesto no tiene reservas o autorizaciones activas.
 */
async function eliminarPuesto(idPuesto, usuarioResponsable = 'ADMIN_MUNICIPAL') {
    const id = parseInt(idPuesto, 10);
    const puesto = (db.puestos || []).find(p => p.id_puesto === id);

    if (!puesto) {
        throw new Error(`El puesto con ID ${idPuesto} no existe.`);
    }

    if (puesto.estado === 'RESERVADO' || puesto.estado === 'AUTORIZADO') {
        throw new Error(`No se puede eliminar el puesto ${puesto.codigo_puesto} porque tiene una reserva activa o autorización.`);
    }

    // Sincronizar eliminación en PostgreSQL
    await sincronizarCatastroPg('DELETE FROM puestos WHERE id_puesto = $1', [id]);

    const idx = db.puestos.findIndex(p => p.id_puesto === id);
    if (idx !== -1) {
        db.puestos.splice(idx, 1);
    }

    // Auditoría
    if (!db.auditoria_seguridad) db.auditoria_seguridad = [];
    db.auditoria_seguridad.push({
        id_auditoria: db.auditoria_seguridad.length + 1,
        usuario_responsable: usuarioResponsable,
        accion: 'PUESTO_ELIMINADO_CATASTRO',
        detalle: `Puesto ${puesto.codigo_puesto} eliminado del plano catastral municipal.`,
        ip_origen: '127.0.0.1',
        fecha_hora: new Date()
    });

    return { exito: true, mensaje: `Puesto '${puesto.codigo_puesto}' eliminado exitosamente.` };
}

/**
 * Actualizar datos de un puesto (precio TUPA, descripción, coordenadas).
 */
async function actualizarPuesto(idPuesto, datos, usuarioResponsable = 'ADMIN_MUNICIPAL') {
    const id = parseInt(idPuesto, 10);
    const puesto = (db.puestos || []).find(p => p.id_puesto === id);

    if (!puesto) {
        throw new Error(`El puesto con ID ${idPuesto} no existe.`);
    }

    const { precio_tupa, descripcion, latitud, longitud } = datos;

    if (precio_tupa !== undefined) {
        const precioNum = parseFloat(precio_tupa);
        if (isNaN(precioNum) || precioNum <= 0) {
            throw new Error('La tasa TUPA debe ser un número positivo.');
        }
        puesto.precio_tupa = Number(precioNum.toFixed(2));
    }

    if (descripcion !== undefined) {
        puesto.descripcion = String(descripcion).trim();
    }

    if (latitud !== undefined) puesto.latitud = Number(latitud);
    if (longitud !== undefined) puesto.longitud = Number(longitud);

    // Sincronizar actualización en PostgreSQL
    await sincronizarCatastroPg(
        'UPDATE puestos SET precio_tupa = $1, descripcion = $2, latitud = $3, longitud = $4 WHERE id_puesto = $5',
        [puesto.precio_tupa || 45.00, puesto.descripcion || '', puesto.latitud || null, puesto.longitud || null, id]
    );

    // Auditoría
    if (!db.auditoria_seguridad) db.auditoria_seguridad = [];
    db.auditoria_seguridad.push({
        id_auditoria: db.auditoria_seguridad.length + 1,
        usuario_responsable: usuarioResponsable,
        accion: 'PUESTO_ACTUALIZADO_CATASTRO',
        detalle: `Puesto ${puesto.codigo_puesto} actualizado: Tarifa S/ ${puesto.precio_tupa}, Descripción: ${puesto.descripcion}`,
        ip_origen: '127.0.0.1',
        fecha_hora: new Date()
    });

    return puesto;
}

/**
 * Registrar un puesto individual de 2.00 m x 2.00 m en una coordenada específica.
 */
function crearPuesto(datos, usuarioResponsable = 'ADMIN_MUNICIPAL') {
    const { id_sector = 1, codigo_puesto, precio_tupa = 45.00, descripcion = 'Puesto reglamentario 2.00 m x 2.00 m', latitud, longitud } = datos;

    if (!codigo_puesto || !codigo_puesto.trim()) {
        throw new Error('El código de puesto es obligatorio.');
    }
    const codigo = String(codigo_puesto).trim().toUpperCase();
    if ((db.puestos || []).some(p => p.codigo_puesto === codigo)) {
        throw new Error(`El código de puesto ya se encuentra registrado: '${codigo}'.`);
    }

    if (!db.puestos) db.puestos = [];
    const nuevoId = db.puestos.length > 0 ? Math.max(...db.puestos.map(p => p.id_puesto)) + 1 : 1;

    const nuevoPuesto = {
        id_puesto: nuevoId,
        id_sector: parseInt(id_sector, 10) || 1,
        codigo_puesto: codigo,
        ancho_m: 2.00,
        largo_m: 2.00,
        area_m2: 4.00,
        precio_tupa: parseFloat(precio_tupa) || 45.00,
        descripcion: String(descripcion).trim(),
        latitud: latitud ? Number(latitud) : null,
        longitud: longitud ? Number(longitud) : null,
        estado: 'DISPONIBLE',
        motivo_bloqueo: null
    };

    db.puestos.push(nuevoPuesto);

    sincronizarCatastroPg(
        `INSERT INTO puestos (id_puesto, id_sector, codigo_puesto, ancho_m, largo_m, area_m2, precio_tupa, descripcion, latitud, longitud, estado)
         VALUES ($1, $2, $3, 2.00, 2.00, 4.00, $4, $5, $6, $7, 'DISPONIBLE')
         ON CONFLICT (codigo_puesto) DO NOTHING`,
        [nuevoPuesto.id_puesto, nuevoPuesto.id_sector, nuevoPuesto.codigo_puesto, nuevoPuesto.precio_tupa, nuevoPuesto.descripcion, nuevoPuesto.latitud, nuevoPuesto.longitud]
    );

    return nuevoPuesto;
}

module.exports = {
    crearFeria,
    actualizarFeria,
    eliminarFeria,
    guardarPlanoFeria,
    crearVia,
    crearSector,
    crearPuesto,
    generarPuestosMasivos,
    bloquearPuesto,
    desbloquearPuesto,
    eliminarPuesto,
    actualizarPuesto,
    listarPuestos,
    listarSectores,
    listarVias,
    listarFerias,
    obtenerFeria,
    setConnectionAdapter,
    esperarSincronizacionesPendientes
};
