const { sql, getPool } = require('../config/sqlServerPool');

function traducirSqlServer(text) {
  let tsql = text.trim();
  // Prefijar esquemas oficiales de FeriaSeguraDB cuando no estén calificados
  tsql = tsql.replace(/(?<!\.)\b(comerciantes|reservas|pagos_tupa|actas_infraccion|infracciones_catalogo)\b/gi, 'operaciones.$1');
  tsql = tsql.replace(/(?<!\.)\b(usuarios|roles|permisos|matriz_acl_rol|funcionarios_perfil)\b/gi, 'seguridad.$1');
  tsql = tsql.replace(/(?<!\.)\b(ferias|vias|sectores|puestos)\b/gi, 'catastro.$1');
  tsql = tsql.replace(/(?<!\.)\b(auditoria_seguridad|auditoria_operaciones)\b/gi, 'auditoria.$1');
  // Traducir RETURNING ... al final de INSERT -> OUTPUT INSERTED.* antes de VALUES
  const returningMatch = tsql.match(/\bRETURNING\s+(.+?);?$/i);
  if (returningMatch && /^INSERT\s+INTO/i.test(tsql)) {
    tsql = tsql.replace(/\bRETURNING\s+.+;?$/i, '').trim();
    tsql = tsql.replace(/\bVALUES\b/i, 'OUTPUT INSERTED.* VALUES');
  }
  // Idiomas básicos PG -> T-SQL
  tsql = tsql.replace(/\bLIMIT\s+(\d+)\b/gi, '');
  tsql = tsql.replace(/\bTRUE\b/gi, '1').replace(/\bFALSE\b/gi, '0');
  return tsql;
}

async function ejecutarConsulta(target, text, params = []) {
  const clean = text.trim().toUpperCase();
  if (clean === 'BEGIN' || clean === 'BEGIN TRANSACTION') {
    return { rows: [], rowCount: 0 };
  }
  if (clean === 'COMMIT' || clean === 'ROLLBACK') {
    return { rows: [], rowCount: 0 };
  }

  const req = target instanceof sql.Transaction ? new sql.Request(target) : target.request();
  let tsql = traducirSqlServer(text);
  params.forEach((val, idx) => {
    const paramName = `p${idx + 1}`;
    req.input(paramName, val);
    tsql = tsql.replace(new RegExp(`\\$${idx + 1}\\b`, 'g'), `@${paramName}`);
  });
  const res = await req.query(tsql);
  return { rows: res.recordset || [], rowCount: (res.rowsAffected && res.rowsAffected[0]) || 0 };
}

async function query(text, params = []) {
  const pool = await getPool();
  return ejecutarConsulta(pool, text, params);
}

async function connect() {
  const pool = await getPool();
  let tx = null;
  return {
    async query(text, params = []) {
      const clean = text.trim().toUpperCase();
      if (clean === 'BEGIN' || clean === 'BEGIN TRANSACTION') {
        tx = new sql.Transaction(pool);
        await tx.begin();
        return { rows: [], rowCount: 0 };
      }
      if (clean === 'COMMIT') {
        if (tx) {
          await tx.commit();
          tx = null;
        }
        return { rows: [], rowCount: 0 };
      }
      if (clean === 'ROLLBACK') {
        if (tx) {
          try { await tx.rollback(); } catch {}
          tx = null;
        }
        return { rows: [], rowCount: 0 };
      }
      return ejecutarConsulta(tx || pool, text, params);
    },
    release() {
      tx = null;
    }
  };
}

module.exports = {
  sql,
  getPool,
  query,
  connect,
  getClient: connect,
  pool: { query, connect }
};
