const { sql, getPool } = require('./sqlServerPool');

let syncTimer = null;
let syncRunning = false;

function construirPoligonoDesdeCoord(lat, lng) {
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return null;
  const dLat = 0.000009;
  const dLng = 0.00000925;
  return [
    [latNum - dLat, lngNum - dLng],
    [latNum - dLat, lngNum + dLng],
    [latNum + dLat, lngNum + dLng],
    [latNum + dLat, lngNum - dLng]
  ];
}

async function sincronizarEstadoConSqlServer(db) {
  if (syncRunning) return;
  syncRunning = true;
  try {
    const pool = await getPool();

    // 1. Usuarios
    for (const u of db.usuarios || []) {
      await pool
        .request()
        .input('identificador', sql.VarChar(30), String(u.identificador || '').slice(0, 30))
        .input('tipo_identificador', sql.VarChar(25), ['DNI_CIUDADANO', 'CODIGO_INSTITUCIONAL', 'SUPERADMIN'].includes(u.tipo_identificador) ? u.tipo_identificador : 'DNI_CIUDADANO')
        .input('password_hash', sql.VarChar(255), String(u.password_hash || 'Muni2026#').slice(0, 255))
        .input('nombres', sql.VarChar(80), String(u.nombres || 'Usuario').slice(0, 80))
        .input('apellidos', sql.VarChar(80), String(u.apellidos || '').slice(0, 80))
        .input('email', sql.VarChar(120), u.email ? String(u.email).slice(0, 120) : null)
        .input('id_rol', sql.Int, Number(u.id_rol) || 4)
        .input('activo', sql.Bit, u.activo === false ? 0 : 1)
        .query(`
          IF EXISTS (SELECT 1 FROM seguridad.usuarios WHERE identificador = @identificador)
            UPDATE seguridad.usuarios
            SET nombres = @nombres, apellidos = @apellidos, email = @email, id_rol = @id_rol, activo = @activo
            WHERE identificador = @identificador
          ELSE
            INSERT INTO seguridad.usuarios (identificador, tipo_identificador, password_hash, nombres, apellidos, email, id_rol, activo)
            VALUES (@identificador, @tipo_identificador, @password_hash, @nombres, @apellidos, @email, @id_rol, @activo)
        `);
    }

    // 2. Matriz ACL
    for (const m of db.matriz_acl_rol || []) {
      await pool
        .request()
        .input('id_rol', sql.Int, Number(m.id_rol))
        .input('id_permiso', sql.Int, Number(m.id_permiso))
        .input('estado', sql.Bit, m.estado_switch ? 1 : 0)
        .input('modificado_por', sql.VarChar(50), String(m.modificado_por || 'SISTEMA').slice(0, 50))
        .query(`
          IF EXISTS (SELECT 1 FROM seguridad.matriz_acl_rol WHERE id_rol = @id_rol AND id_permiso = @id_permiso)
            UPDATE seguridad.matriz_acl_rol
            SET estado_switch = @estado, modificado_por = @modificado_por, actualizado_en = SYSUTCDATETIME()
            WHERE id_rol = @id_rol AND id_permiso = @id_permiso
        `);
    }

    // 3. Ferias (incluyendo geometría del mapa)
    for (const f of db.ferias || []) {
      const fRes = await pool
        .request()
        .input('nombre', sql.VarChar(120), String(f.nombre || 'Feria Municipal').slice(0, 120))
        .input('ordenanza', sql.VarChar(50), String(f.ordenanza_municipal || 'OM-2026-MPH').slice(0, 50))
        .input('fecha_inicio', sql.Date, f.fecha_inicio || '2026-12-15')
        .input('fecha_fin', sql.Date, f.fecha_fin || '2026-12-31')
        .input('activa', sql.Bit, f.activa === false ? 0 : 1)
        .input('publicada', sql.Bit, f.publicada ? 1 : 0)
        .input('trazado', sql.NVarChar(sql.MAX), f.trazado_linea ? JSON.stringify(f.trazado_linea) : null)
        .input('lineas', sql.NVarChar(sql.MAX), f.lineas ? JSON.stringify(f.lineas) : null)
        .query(`
          IF EXISTS (SELECT 1 FROM catastro.ferias WHERE ordenanza_municipal = @ordenanza)
          BEGIN
            UPDATE catastro.ferias
            SET nombre = @nombre, activa = @activa, publicada = @publicada,
                trazado_linea_json = COALESCE(@trazado, trazado_linea_json),
                lineas_json = COALESCE(@lineas, lineas_json)
            WHERE ordenanza_municipal = @ordenanza;
            SELECT id_feria FROM catastro.ferias WHERE ordenanza_municipal = @ordenanza;
          END
          ELSE
          BEGIN
            INSERT INTO catastro.ferias (nombre, ordenanza_municipal, fecha_inicio, fecha_fin, activa, publicada, trazado_linea_json, lineas_json)
            OUTPUT INSERTED.id_feria
            VALUES (@nombre, @ordenanza, @fecha_inicio, @fecha_fin, @activa, @publicada, @trazado, @lineas);
          END
        `);
      const idFeriaSql = fRes.recordset[0]?.id_feria;
      if (idFeriaSql) {
        await pool
          .request()
          .input('id_feria', sql.Int, idFeriaSql)
          .input('nombre_sector', sql.VarChar(60), `Sector Principal - ${String(f.nombre || 'Feria').slice(0, 35)}`)
          .input('giro', sql.VarChar(60), String(f.giro_comercial || 'ARTESANIAS').slice(0, 60))
          .query(`
            IF NOT EXISTS (SELECT 1 FROM catastro.sectores WHERE id_feria = @id_feria)
              INSERT INTO catastro.sectores (id_feria, id_via, nombre_sector, giro_comercial)
              VALUES (@id_feria, 1, @nombre_sector, @giro)
          `);
      }
    }

    // 4. Puestos (incluyendo poligono_json)
    for (const p of db.puestos || []) {
      if (!p.codigo_puesto) continue;
      const estadoValido = ['DISPONIBLE', 'RESERVADO', 'AUTORIZADO', 'BLOQUEADO'].includes(p.estado) ? p.estado : 'DISPONIBLE';
      const poligonoFinal = p.poligono || construirPoligonoDesdeCoord(p.latitud, p.longitud);
      await pool
        .request()
        .input('id_sector', sql.Int, Number(p.id_sector) || 1)
        .input('codigo_puesto', sql.VarChar(20), String(p.codigo_puesto).slice(0, 20))
        .input('precio_tupa', sql.Decimal(6, 2), Number(p.precio_tupa) > 0 ? Number(p.precio_tupa) : 45.0)
        .input('descripcion', sql.VarChar(250), String(p.descripcion || 'Puesto ferial 2x2').slice(0, 250))
        .input('latitud', sql.Decimal(10, 8), p.latitud != null ? Number(p.latitud) : null)
        .input('longitud', sql.Decimal(11, 8), p.longitud != null ? Number(p.longitud) : null)
        .input('tipo_espacio', sql.VarChar(30), p.tipo_espacio || 'COMERCIAL')
        .input('acera', sql.VarChar(20), p.acera ? String(p.acera).slice(0, 20) : null)
        .input('id_linea', sql.VarChar(50), p.id_linea ? String(p.id_linea).slice(0, 50) : null)
        .input('poligono', sql.NVarChar(sql.MAX), poligonoFinal ? JSON.stringify(poligonoFinal) : null)
        .input('estado', sql.VarChar(20), estadoValido)
        .input('motivo_bloqueo', sql.VarChar(200), p.motivo_bloqueo ? String(p.motivo_bloqueo).slice(0, 200) : null)
        .query(`
          IF EXISTS (SELECT 1 FROM catastro.puestos WHERE codigo_puesto = @codigo_puesto)
            UPDATE catastro.puestos
            SET precio_tupa = @precio_tupa, descripcion = @descripcion, latitud = @latitud, longitud = @longitud,
                tipo_espacio = @tipo_espacio, acera = @acera, id_linea = @id_linea,
                poligono_json = COALESCE(@poligono, poligono_json),
                estado = @estado, motivo_bloqueo = @motivo_bloqueo
            WHERE codigo_puesto = @codigo_puesto
          ELSE IF EXISTS (SELECT 1 FROM catastro.sectores WHERE id_sector = @id_sector)
            INSERT INTO catastro.puestos (id_sector, codigo_puesto, precio_tupa, descripcion, latitud, longitud, tipo_espacio, acera, id_linea, poligono_json, estado, motivo_bloqueo)
            VALUES (@id_sector, @codigo_puesto, @precio_tupa, @descripcion, @latitud, @longitud, @tipo_espacio, @acera, @id_linea, @poligono, @estado, @motivo_bloqueo)
        `);
    }

    // 5. Reservas, Pagos TUPA y Actas de Infracción (para reflejo inmediato en vistas de SQL Server)
    for (const r of db.reservas || []) {
      const estRes = ['PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA', 'VENCIDA', 'CANCELADA'].includes(r.estado_reserva)
        ? r.estado_reserva : 'PENDIENTE_PAGO';
      await pool
        .request()
        .input('id_comerciante', sql.Int, Number(r.id_comerciante) || 1)
        .input('id_puesto', sql.Int, Number(r.id_puesto) || 1)
        .input('estado_reserva', sql.VarChar(20), estRes)
        .query(`
          IF EXISTS (SELECT 1 FROM operaciones.reservas WHERE id_comerciante = @id_comerciante AND id_puesto = @id_puesto AND estado_reserva IN ('PENDIENTE_PAGO','PAGO_EN_REVISION','AUTORIZADA'))
            UPDATE operaciones.reservas SET estado_reserva = @estado_reserva
            WHERE id_comerciante = @id_comerciante AND id_puesto = @id_puesto AND estado_reserva IN ('PENDIENTE_PAGO','PAGO_EN_REVISION','AUTORIZADA')
          ELSE IF EXISTS (SELECT 1 FROM operaciones.comerciantes WHERE id_comerciante = @id_comerciante)
              AND EXISTS (SELECT 1 FROM catastro.puestos WHERE id_puesto = @id_puesto)
              AND @estado_reserva IN ('PENDIENTE_PAGO','PAGO_EN_REVISION','AUTORIZADA')
            INSERT INTO operaciones.reservas (id_comerciante, id_puesto, fecha_vencimiento_24h, estado_reserva)
            VALUES (@id_comerciante, @id_puesto, DATEADD(HOUR, 24, SYSUTCDATETIME()), @estado_reserva)
        `);
    }

    for (const pt of db.pagos_tupa || []) {
      if (!pt.numero_recibo) continue;
      const estPago = ['PENDIENTE', 'CONCILIADO', 'OBSERVADO'].includes(pt.estado_pago) ? pt.estado_pago : 'PENDIENTE';
      await pool
        .request()
        .input('id_reserva', sql.Int, Number(pt.id_reserva) || 1)
        .input('numero_recibo', sql.VarChar(30), String(pt.numero_recibo).slice(0, 30))
        .input('monto', sql.Decimal(6, 2), Number(pt.monto) > 0 ? Number(pt.monto) : 45.0)
        .input('estado_pago', sql.VarChar(20), estPago)
        .query(`
          IF EXISTS (SELECT 1 FROM operaciones.pagos_tupa WHERE numero_recibo = @numero_recibo)
            UPDATE operaciones.pagos_tupa SET estado_pago = @estado_pago WHERE numero_recibo = @numero_recibo
          ELSE IF EXISTS (SELECT 1 FROM operaciones.reservas WHERE id_reserva = @id_reserva)
              AND NOT EXISTS (SELECT 1 FROM operaciones.pagos_tupa WHERE id_reserva = @id_reserva)
            INSERT INTO operaciones.pagos_tupa (id_reserva, numero_recibo, monto, estado_pago)
            VALUES (@id_reserva, @numero_recibo, @monto, @estado_pago)
        `);
    }

    for (const a of db.actas_infraccion || []) {
      if (!a.numero_acta) continue;
      await pool
        .request()
        .input('numero_acta', sql.VarChar(30), String(a.numero_acta).slice(0, 30))
        .input('id_puesto', sql.Int, Number(a.id_puesto) || 1)
        .input('id_fiscalizador', sql.Int, Number(a.id_fiscalizador) || 3)
        .input('id_infraccion', sql.Int, Number(a.id_infraccion) || 1)
        .input('tipo_infraccion', sql.VarChar(80), String(a.tipo_infraccion || 'SIN_CREDENCIAL_QR').slice(0, 80))
        .input('observacion', sql.NVarChar(500), String(a.observacion || 'Acta registrada desde interfaz').slice(0, 500))
        .query(`
          IF NOT EXISTS (SELECT 1 FROM operaciones.actas_infraccion WHERE numero_acta = @numero_acta)
            AND EXISTS (SELECT 1 FROM catastro.puestos WHERE id_puesto = @id_puesto)
            INSERT INTO operaciones.actas_infraccion (numero_acta, id_puesto, id_fiscalizador, id_infraccion, tipo_infraccion, observacion)
            VALUES (@numero_acta, @id_puesto, @id_fiscalizador, @id_infraccion, @tipo_infraccion, @observacion)
        `);
    }

    // 6. Auditoría de seguridad (últimos 10 registros)
    const ultimosAud = (db.auditoria_seguridad || []).slice(-10);
    for (const a of ultimosAud) {
      await pool
        .request()
        .input('usuario', sql.VarChar(50), String(a.usuario_responsable || 'SISTEMA').slice(0, 50))
        .input('accion', sql.VarChar(50), String(a.accion || 'EVENTO').slice(0, 50))
        .input('detalle', sql.NVarChar(sql.MAX), String(a.detalle || ''))
        .query(`
          IF NOT EXISTS (
            SELECT 1 FROM auditoria.auditoria_seguridad
            WHERE usuario_responsable = @usuario AND accion = @accion AND detalle = @detalle
          )
            INSERT INTO auditoria.auditoria_seguridad (usuario_responsable, accion, detalle)
            VALUES (@usuario, @accion, @detalle)
        `);
    }
  } catch (err) {
    process.stderr.write(`[SQLServerSync] Aviso: ${err.message}\n`);
  } finally {
    syncRunning = false;
  }
}

function programarSyncSqlServer(db) {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    sincronizarEstadoConSqlServer(db);
  }, 500);
}

async function hidratarEstadoDesdeSqlServer(db) {
  try {
    const pool = await getPool();
    const [uRes, fpRes, permRes, aclRes, fRes, vRes, sRes, pRes, cRes, rRes, ptRes, aRes, audRes] = await Promise.all([
      pool.request().query('SELECT * FROM seguridad.usuarios ORDER BY id_usuario'),
      pool.request().query('SELECT * FROM seguridad.funcionarios_perfil ORDER BY id_funcionario'),
      pool.request().query('SELECT * FROM seguridad.permisos ORDER BY id_permiso'),
      pool.request().query('SELECT * FROM seguridad.matriz_acl_rol'),
      pool.request().query('SELECT * FROM catastro.ferias ORDER BY id_feria'),
      pool.request().query('SELECT * FROM catastro.vias ORDER BY id_via'),
      pool.request().query('SELECT * FROM catastro.sectores ORDER BY id_sector'),
      pool.request().query('SELECT * FROM catastro.puestos ORDER BY id_puesto'),
      pool.request().query('SELECT * FROM operaciones.comerciantes ORDER BY id_comerciante'),
      pool.request().query('SELECT * FROM operaciones.reservas ORDER BY id_reserva'),
      pool.request().query('SELECT * FROM operaciones.pagos_tupa ORDER BY id_pago'),
      pool.request().query('SELECT * FROM operaciones.actas_infraccion ORDER BY id_acta'),
      pool.request().query('SELECT TOP 100 * FROM auditoria.auditoria_seguridad ORDER BY id_auditoria DESC')
    ]);

    if (uRes.recordset.length) db.usuarios = uRes.recordset.map(u => ({ ...u, activo: Boolean(u.activo) }));
    if (fpRes.recordset.length) db.funcionarios_perfil = fpRes.recordset;
    if (permRes.recordset.length) db.permisos = permRes.recordset;
    if (aclRes.recordset.length) db.matriz_acl_rol = aclRes.recordset.map(m => ({ ...m, estado_switch: Boolean(m.estado_switch) }));
    if (vRes.recordset.length) db.vias = vRes.recordset;
    if (sRes.recordset.length) db.sectores = sRes.recordset;

    if (pRes.recordset.length) {
      db.puestos = pRes.recordset.map(p => {
        let poligono = null;
        try { poligono = p.poligono_json ? JSON.parse(p.poligono_json) : null; } catch {}
        if (!poligono && p.latitud != null && p.longitud != null) {
          poligono = construirPoligonoDesdeCoord(p.latitud, p.longitud);
        }
        return { ...p, tipo_espacio: p.tipo_espacio || 'COMERCIAL', poligono };
      });
    }

    if (fRes.recordset.length) {
      db.ferias = fRes.recordset.map(f => {
        let trazado = [], lineas = [];
        try { trazado = f.trazado_linea_json ? JSON.parse(f.trazado_linea_json) : []; } catch {}
        try { lineas = f.lineas_json ? JSON.parse(f.lineas_json) : []; } catch {}
        // Si no tiene trazado guardado pero sí puestos georreferenciados, centrar el plano en ellos
        if (trazado.length === 0) {
          const secIds = (db.sectores || []).filter(s => s.id_feria === f.id_feria).map(s => s.id_sector);
          const geoPuestos = (db.puestos || []).filter(p => secIds.includes(p.id_sector) && p.latitud != null && p.longitud != null);
          if (geoPuestos.length >= 2) {
            const first = geoPuestos[0];
            const last = geoPuestos[geoPuestos.length - 1];
            trazado = [[Number(first.latitud), Number(first.longitud)], [Number(last.latitud), Number(last.longitud)]];
          }
        }
        return {
          ...f,
          activa: Boolean(f.activa),
          publicada: Boolean(f.publicada || f.activa),
          ubicacion_calle: 'Av. Mariscal Cáceres / Jr. 28 de Julio',
          giro_comercial: 'ARTESANIAS',
          trazado_linea: trazado,
          lineas
        };
      });
    }

    if (cRes.recordset.length) db.comerciantes = cRes.recordset;
    if (rRes.recordset.length) db.reservas = rRes.recordset;
    if (ptRes.recordset.length) db.pagos_tupa = ptRes.recordset;
    if (aRes.recordset.length) db.actas_infraccion = aRes.recordset;
    if (audRes.recordset.length) db.auditoria_seguridad = audRes.recordset;

    process.stdout.write(`[SQLServerSync] Estado cargado desde FeriaSeguraDB (${db.ferias.length} ferias, ${db.puestos.length} puestos, ${db.usuarios.length} usuarios)\n`);
  } catch (err) {
    process.stderr.write(`[SQLServerSync] No se pudo hidratar al inicio: ${err.message}\n`);
  }
}

module.exports = {
  hidratarEstadoDesdeSqlServer,
  sincronizarEstadoConSqlServer,
  programarSyncSqlServer
};
