const { sql, getPool } = require('./sqlServerPool');

let syncTimer = null;
let syncRunning = false;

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

    // 3. Ferias
    for (const f of db.ferias || []) {
      await pool
        .request()
        .input('nombre', sql.VarChar(120), String(f.nombre || 'Feria Municipal').slice(0, 120))
        .input('ordenanza', sql.VarChar(50), String(f.ordenanza_municipal || 'OM-2026-MPH').slice(0, 50))
        .input('fecha_inicio', sql.Date, f.fecha_inicio || '2026-12-15')
        .input('fecha_fin', sql.Date, f.fecha_fin || '2026-12-31')
        .input('activa', sql.Bit, f.activa === false ? 0 : 1)
        .query(`
          IF EXISTS (SELECT 1 FROM catastro.ferias WHERE ordenanza_municipal = @ordenanza)
            UPDATE catastro.ferias SET nombre = @nombre, activa = @activa WHERE ordenanza_municipal = @ordenanza
          ELSE
            INSERT INTO catastro.ferias (nombre, ordenanza_municipal, fecha_inicio, fecha_fin, activa)
            VALUES (@nombre, @ordenanza, @fecha_inicio, @fecha_fin, @activa)
        `);
    }

    // 4. Puestos
    for (const p of db.puestos || []) {
      if (!p.codigo_puesto) continue;
      const estadoValido = ['DISPONIBLE', 'RESERVADO', 'AUTORIZADO', 'BLOQUEADO'].includes(p.estado) ? p.estado : 'DISPONIBLE';
      await pool
        .request()
        .input('id_sector', sql.Int, Number(p.id_sector) || 1)
        .input('codigo_puesto', sql.VarChar(20), String(p.codigo_puesto).slice(0, 20))
        .input('precio_tupa', sql.Decimal(6, 2), Number(p.precio_tupa) > 0 ? Number(p.precio_tupa) : 45.0)
        .input('descripcion', sql.VarChar(250), String(p.descripcion || 'Puesto ferial 2x2').slice(0, 250))
        .input('latitud', sql.Decimal(10, 8), p.latitud != null ? Number(p.latitud) : null)
        .input('longitud', sql.Decimal(11, 8), p.longitud != null ? Number(p.longitud) : null)
        .input('estado', sql.VarChar(20), estadoValido)
        .input('motivo_bloqueo', sql.VarChar(200), p.motivo_bloqueo ? String(p.motivo_bloqueo).slice(0, 200) : null)
        .query(`
          IF EXISTS (SELECT 1 FROM catastro.puestos WHERE codigo_puesto = @codigo_puesto)
            UPDATE catastro.puestos
            SET precio_tupa = @precio_tupa, descripcion = @descripcion, latitud = @latitud, longitud = @longitud, estado = @estado, motivo_bloqueo = @motivo_bloqueo
            WHERE codigo_puesto = @codigo_puesto
          ELSE IF EXISTS (SELECT 1 FROM catastro.sectores WHERE id_sector = @id_sector)
            INSERT INTO catastro.puestos (id_sector, codigo_puesto, precio_tupa, descripcion, latitud, longitud, estado, motivo_bloqueo)
            VALUES (@id_sector, @codigo_puesto, @precio_tupa, @descripcion, @latitud, @longitud, @estado, @motivo_bloqueo)
        `);
    }

    // 5. Auditoría de seguridad (últimos 10 registros)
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

module.exports = {
  sincronizarEstadoConSqlServer,
  programarSyncSqlServer
};
