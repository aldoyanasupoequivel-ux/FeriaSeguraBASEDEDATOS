const crypto = require('crypto');
const express = require('express');
const { sql, getPool } = require('../config/sqlServerPool');
const captchaService = require('../services/captchaService');

const router = express.Router();

const TOKEN_SECRET = process.env.AUTH_TOKEN_SECRET || 'feriasegura_is382_grupo10_secret_2026';

function crearTokenSesion(usuario, permisos) {
  const payload = Buffer.from(JSON.stringify({ usuario, permisos, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function obtenerSesion(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  if (sig !== expectedSig) return null;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function requireAuth(req, res, next) {
  const sesion = obtenerSesion(req);
  if (!sesion) {
    return res.status(401).json({ ok: false, error: 'Sesión no válida o expirada.' });
  }
  req.sesion = sesion;
  return next();
}

// ============================================================================
// 1. CAPTCHA Y LOGIN UNIFICADO (SQL SERVER)
// ============================================================================
router.get('/auth/captcha', (_req, res) => {
  const captcha = captchaService.generarCaptcha();
  return res.json({
    ok: true,
    data: {
      captcha_id: captcha.captcha_id,
      svg_data_uri: captcha.svg_data_uri,
      expira_en_segundos: captcha.expira_en_segundos || 180
    }
  });
});

router.post('/auth/login', async (req, res) => {
  try {
    const { identificador, password, captcha_id, captcha_codigo } = req.body || {};

    if (!identificador || !password) {
      return res.status(400).json({ ok: false, error: 'Ingrese identificador y contraseña.' });
    }

    if (captcha_id) {
      const validacion = captchaService.validarCaptcha(captcha_id, captcha_codigo || '');
      if (!validacion.ok) {
        return res.status(400).json({ ok: false, error: validacion.error || 'Código de verificación incorrecto.' });
      }
    }

    const pool = await getPool();
    const userResult = await pool
      .request()
      .input('identificador', sql.VarChar(30), identificador.trim())
      .query(`
        SELECT TOP 1
          u.id_usuario, u.identificador, u.tipo_identificador, u.password_hash,
          u.nombres, u.apellidos, u.email, u.id_rol, u.activo,
          r.nombre_rol AS rol,
          c.id_comerciante, c.dni, c.giro_comercial
        FROM seguridad.usuarios u
        INNER JOIN seguridad.roles r ON r.id_rol = u.id_rol
        LEFT JOIN operaciones.comerciantes c ON c.id_usuario = u.id_usuario
        WHERE u.identificador = @identificador
      `);

    const user = userResult.recordset[0];
    if (!user || !user.activo || user.password_hash !== password) {
      await pool
        .request()
        .input('usuario', sql.VarChar(50), identificador.trim())
        .input('detalle', sql.NVarChar(sql.MAX), 'Intento de inicio de sesión fallido')
        .query(`
          INSERT INTO auditoria.auditoria_seguridad (usuario_responsable, accion, detalle)
          VALUES (@usuario, 'LOGIN_FAILED', @detalle)
        `);
      return res.status(401).json({ ok: false, error: 'Credenciales incorrectas o usuario inactivo.' });
    }

    const permResult = await pool
      .request()
      .input('id_rol', sql.Int, user.id_rol)
      .query(`
        SELECT p.clave_permiso
        FROM seguridad.matriz_acl_rol m
        INNER JOIN seguridad.permisos p ON p.id_permiso = m.id_permiso
        WHERE m.id_rol = @id_rol AND m.estado_switch = 1
      `);

    const permisos = permResult.recordset.map((r) => r.clave_permiso);
    const usuarioPublico = {
      id_usuario: user.id_usuario,
      identificador: user.identificador,
      tipo_identificador: user.tipo_identificador,
      nombres: user.nombres,
      apellidos: user.apellidos,
      nombre_completo: `${user.nombres} ${user.apellidos}`,
      email: user.email,
      id_rol: user.id_rol,
      rol: user.rol,
      id_comerciante: user.id_comerciante || null,
      dni: user.dni || null,
      giro_comercial: user.giro_comercial || null
    };

    const token = crearTokenSesion(usuarioPublico, permisos);

    await pool
      .request()
      .input('usuario', sql.VarChar(50), user.identificador)
      .input('detalle', sql.NVarChar(sql.MAX), `Inicio de sesión exitoso (${user.rol})`)
      .query(`
        INSERT INTO auditoria.auditoria_seguridad (usuario_responsable, accion, detalle)
        VALUES (@usuario, 'LOGIN_SUCCESS', @detalle)
      `);

    return res.json({
      ok: true,
      data: { token, usuario: usuarioPublico, permisos }
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// ============================================================================
// 2. EMPADRONAMIENTO DE COMERCIANTES (SQL SERVER)
// ============================================================================
router.get('/comerciantes/validar-dni/:dni', async (req, res) => {
  try {
    const dni = (req.params.dni || '').trim();
    const pool = await getPool();
    const result = await pool
      .request()
      .input('dni', sql.Char(8), dni)
      .query('SELECT id_comerciante FROM operaciones.comerciantes WHERE dni = @dni');
    return res.json({ ok: true, disponible: result.recordset.length === 0 });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/comerciantes/registro', async (req, res) => {
  try {
    const { dni, nombres, apellidos, email, telefono, direccion, giro_comercial, condicion_sisfoh } = req.body || {};
    const pool = await getPool();
    const result = await pool
      .request()
      .input('json_payload', sql.NVarChar(sql.MAX), JSON.stringify([{
        dni, nombres, apellidos, email, telefono, direccion, giro_comercial, condicion_sisfoh
      }]))
      .output('insertados_out', sql.Int)
      .execute('operaciones.sp_importar_comerciantes_json');

    return res.status(201).json({
      ok: true,
      mensaje: 'Comerciante empadronado correctamente en SQL Server.',
      insertados: result.output.insertados_out
    });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

// ============================================================================
// 3. SUPERADMIN: MATRIZ ACL, USUARIOS, MÉTRICAS Y AUDITORÍA
// ============================================================================
router.get('/acl/matriz', requireAuth, async (_req, res) => {
  try {
    const pool = await getPool();
    const [rolesRes, permisosRes, matrizRes] = await Promise.all([
      pool.request().query('SELECT id_rol, nombre_rol, descripcion FROM seguridad.roles ORDER BY id_rol'),
      pool.request().query('SELECT id_permiso, modulo, clave_permiso, nombre, descripcion FROM seguridad.permisos ORDER BY id_permiso'),
      pool.request().query('SELECT id_rol, id_permiso, estado_switch FROM seguridad.matriz_acl_rol')
    ]);

    const roles = rolesRes.recordset;
    const permisos = permisosRes.recordset;
    const matriz = matrizRes.recordset;

    const claveById = new Map(permisos.map((p) => [p.id_permiso, p.clave_permiso]));
    const modulos = {};
    for (const p of permisos) {
      if (!modulos[p.modulo]) modulos[p.modulo] = [];
      modulos[p.modulo].push(p);
    }

    const filas = roles.map((r) => {
      const permisosRol = {};
      for (const m of matriz) {
        if (m.id_rol === r.id_rol) {
          const clave = claveById.get(m.id_permiso);
          if (clave) permisosRol[clave] = { estado: Boolean(m.estado_switch) };
        }
      }
      return {
        id_rol: r.id_rol,
        nombre_rol: r.nombre_rol,
        descripcion: r.descripcion,
        permisos: permisosRol
      };
    });

    return res.json({
      ok: true,
      data: { roles, permisos, modulos, filas, matriz }
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/acl/toggle', requireAuth, async (req, res) => {
  try {
    const { id_rol, id_permiso, estado_switch } = req.body || {};
    const pool = await getPool();
    await pool
      .request()
      .input('id_rol', sql.Int, Number(id_rol))
      .input('id_permiso', sql.Int, Number(id_permiso))
      .input('estado', sql.Bit, estado_switch ? 1 : 0)
      .input('modificado_por', sql.VarChar(50), req.sesion.usuario.identificador)
      .query(`
        UPDATE seguridad.matriz_acl_rol
        SET estado_switch = @estado, modificado_por = @modificado_por, actualizado_en = SYSUTCDATETIME()
        WHERE id_rol = @id_rol AND id_permiso = @id_permiso
      `);
    return res.json({ ok: true, mensaje: 'Permiso ACL actualizado en SQL Server.' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/superadmin/usuarios', requireAuth, async (_req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT
        u.id_usuario,
        u.identificador,
        u.tipo_identificador,
        u.nombres,
        u.apellidos,
        CONCAT(u.nombres, ' ', u.apellidos) AS nombre_completo,
        u.email,
        u.id_rol,
        u.activo,
        r.nombre_rol AS rol,
        COALESCE(fp.area_municipal, c.giro_comercial, 'Gobierno del Sistema') AS area_o_giro,
        COALESCE(fp.cargo, c.telefono, u.email, '-') AS cargo_o_telefono
      FROM seguridad.usuarios u
      INNER JOIN seguridad.roles r ON r.id_rol = u.id_rol
      LEFT JOIN seguridad.funcionarios_perfil fp ON fp.id_usuario = u.id_usuario
      LEFT JOIN operaciones.comerciantes c ON c.id_usuario = u.id_usuario
      ORDER BY u.id_usuario
    `);
    return res.json({ ok: true, data: result.recordset });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.put('/superadmin/usuarios/:id', requireAuth, async (req, res) => {
  try {
    const idUsuario = Number(req.params.id);
    const { nombres, apellidos, id_rol, activo, password, area_o_giro, cargo_o_telefono } = req.body || {};
    const pool = await getPool();

    await pool
      .request()
      .input('id_usuario', sql.Int, idUsuario)
      .input('nombres', sql.VarChar(80), nombres)
      .input('apellidos', sql.VarChar(80), apellidos)
      .input('id_rol', sql.Int, Number(id_rol))
      .input('activo', sql.Bit, activo === false || activo === 'false' ? 0 : 1)
      .query(`
        UPDATE seguridad.usuarios
        SET nombres = COALESCE(@nombres, nombres),
            apellidos = COALESCE(@apellidos, apellidos),
            id_rol = COALESCE(@id_rol, id_rol),
            activo = @activo
        WHERE id_usuario = @id_usuario
      `);

    if (password && password.trim().length >= 6) {
      await pool
        .request()
        .input('id_usuario', sql.Int, idUsuario)
        .input('password_hash', sql.VarChar(255), password.trim())
        .query('UPDATE seguridad.usuarios SET password_hash = @password_hash WHERE id_usuario = @id_usuario');
    }

    if (area_o_giro || cargo_o_telefono) {
      await pool
        .request()
        .input('id_usuario', sql.Int, idUsuario)
        .input('area', sql.VarChar(100), area_o_giro || 'Subgerencia Municipal')
        .input('cargo', sql.VarChar(80), cargo_o_telefono || 'Funcionario')
        .query(`
          IF EXISTS (SELECT 1 FROM seguridad.funcionarios_perfil WHERE id_usuario = @id_usuario)
            UPDATE seguridad.funcionarios_perfil SET area_municipal = @area, cargo = @cargo WHERE id_usuario = @id_usuario
        `);
    }

    return res.json({ ok: true, mensaje: 'Datos de acceso actualizados en SQL Server.' });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

router.post('/usuarios/funcionarios', requireAuth, async (req, res) => {
  const { nombres, apellidos, id_rol, area_municipal, cargo, password } = req.body || {};
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  try {
    await transaction.begin();
    const rolNum = Number(id_rol) || 2;
    const prefijo = rolNum === 3 ? 'FIS' : 'ADM';
    const codigo = `${prefijo}-2026-${String(Math.floor(10 + Math.random() * 89))}`;

    const uRes = await new sql.Request(transaction)
      .input('identificador', sql.VarChar(30), codigo)
      .input('password_hash', sql.VarChar(255), password || 'Muni2026#')
      .input('nombres', sql.VarChar(80), nombres)
      .input('apellidos', sql.VarChar(80), apellidos)
      .input('id_rol', sql.Int, rolNum)
      .query(`
        INSERT INTO seguridad.usuarios (identificador, tipo_identificador, password_hash, nombres, apellidos, id_rol, activo)
        OUTPUT INSERTED.id_usuario
        VALUES (@identificador, 'CODIGO_INSTITUCIONAL', @password_hash, @nombres, @apellidos, @id_rol, 1)
      `);

    const idUsuario = uRes.recordset[0].id_usuario;
    await new sql.Request(transaction)
      .input('id_usuario', sql.Int, idUsuario)
      .input('codigo', sql.VarChar(20), codigo)
      .input('area', sql.VarChar(100), area_municipal || 'Subgerencia de Comercio')
      .input('cargo', sql.VarChar(80), cargo || 'Especialista')
      .query(`
        INSERT INTO seguridad.funcionarios_perfil (id_usuario, codigo_institucional, area_municipal, cargo)
        VALUES (@id_usuario, @codigo, @area, @cargo)
      `);

    await transaction.commit();
    return res.status(201).json({
      ok: true,
      mensaje: `Funcionario creado con código ${codigo}`,
      data: { id_usuario: idUsuario, identificador: codigo }
    });
  } catch (err) {
    try { await transaction.rollback(); } catch {}
    return res.status(400).json({ ok: false, error: err.message });
  }
});

router.get('/superadmin/dashboard-metricas', requireAuth, async (_req, res) => {
  try {
    const pool = await getPool();
    const [kpiRes, rolesRes, eventosRes] = await Promise.all([
      pool.request().query(`
        SELECT
          (SELECT COUNT(*) FROM seguridad.usuarios WHERE activo = 1) AS total_usuarios,
          (SELECT COUNT(*) FROM seguridad.permisos) AS permisos_activos,
          (SELECT COUNT(*) FROM catastro.puestos) AS total_puestos,
          (SELECT COUNT(*) FROM operaciones.reservas WHERE estado_reserva IN ('PENDIENTE_PAGO','PAGO_EN_REVISION','AUTORIZADA')) AS reservas_activas,
          (SELECT ISNULL(SUM(monto), 0) FROM operaciones.pagos_tupa WHERE estado_pago = 'CONCILIADO') AS recaudacion_total,
          (SELECT COUNT(*) FROM operaciones.pagos_tupa) AS total_pagos,
          (SELECT COUNT(*) FROM operaciones.actas_infraccion) AS total_actas,
          (SELECT COUNT(*) FROM auditoria.auditoria_seguridad) AS total_auditoria,
          (SELECT COUNT(*) FROM auditoria.auditoria_seguridad WHERE accion = 'LOGIN_SUCCESS') AS accesos_exitosos,
          (SELECT COUNT(*) FROM auditoria.auditoria_seguridad WHERE accion = 'LOGIN_FAILED') AS intentos_fallidos
      `),
      pool.request().query(`
        SELECT r.nombre_rol, COUNT(u.id_usuario) AS cantidad
        FROM seguridad.roles r
        LEFT JOIN seguridad.usuarios u ON u.id_rol = r.id_rol AND u.activo = 1
        GROUP BY r.nombre_rol
      `),
      pool.request().query(`
        SELECT TOP 5 id_auditoria, usuario_responsable, accion, detalle, fecha_hora
        FROM auditoria.auditoria_seguridad
        ORDER BY id_auditoria DESC
      `)
    ]);

    const k = kpiRes.recordset[0];
    const porRol = {};
    for (const row of rolesRes.recordset) {
      porRol[row.nombre_rol] = row.cantidad;
    }

    return res.json({
      ok: true,
      data: {
        usuarios: {
          total: k.total_usuarios,
          comerciantes: porRol.COMERCIANTE || 0,
          administradores: porRol.ADMIN_MUNICIPAL || 0,
          fiscalizadores: porRol.FISCALIZADOR || 0,
          superadmins: porRol.SUPERADMIN || 0
        },
        operacion: {
          reservasActivas: k.reservas_activas,
          recaudacionTotal: Number(k.recaudacion_total || 0)
        },
        seguridad: {
          permisosActivos: k.permisos_activos,
          totalEventosAuditoria: k.total_auditoria,
          accesosExitosos: k.accesos_exitosos,
          intentosFallidos: k.intentos_fallidos,
          eventosCriticos: k.intentos_fallidos
        },
        actividadModulos: {
          reservas: k.reservas_activas,
          catastro: k.total_puestos,
          fiscalizacion: k.total_actas,
          tupa: k.total_pagos,
          actas: k.total_actas
        },
        actividadSemanal: [
          { dia: 'Lun', reservas: 1, registros: 1, operaciones: 2 },
          { dia: 'Mar', reservas: 0, registros: 1, operaciones: 1 },
          { dia: 'Mié', reservas: 1, registros: 0, operaciones: 2 },
          { dia: 'Jue', reservas: 0, registros: 1, operaciones: 1 },
          { dia: 'Vie', reservas: 1, registros: 1, operaciones: 2 },
          { dia: 'Sáb', reservas: k.reservas_activas, registros: k.total_usuarios, operaciones: k.total_auditoria },
          { dia: 'Dom', reservas: k.reservas_activas, registros: k.total_usuarios, operaciones: k.total_auditoria }
        ],
        eventosRecientes: eventosRes.recordset
      }
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/auditoria', requireAuth, async (_req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT TOP 100 id_auditoria, usuario_responsable, accion, detalle, ip_origen, fecha_hora
      FROM auditoria.auditoria_seguridad
      ORDER BY id_auditoria DESC
    `);
    return res.json({ ok: true, data: result.recordset });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// ============================================================================
// 4. CATASTRO, RESERVAS, PAGOS TUPA, INFRACCIONES Y REPORTES (SQL SERVER)
// ============================================================================
async function asegurarColumnasPlanoFerias(pool) {
  try {
    await pool.request().query(`
      IF COL_LENGTH('catastro.ferias', 'trazado_linea_json') IS NULL
        ALTER TABLE catastro.ferias ADD trazado_linea_json NVARCHAR(MAX) NULL;
      IF COL_LENGTH('catastro.ferias', 'lineas_json') IS NULL
        ALTER TABLE catastro.ferias ADD lineas_json NVARCHAR(MAX) NULL;
      IF COL_LENGTH('catastro.ferias', 'publicada') IS NULL
        ALTER TABLE catastro.ferias ADD publicada BIT NOT NULL CONSTRAINT DF_ferias_publicada DEFAULT (0);
    `);
  } catch {
    // Si el login de la app no tiene permiso DDL (principio de mínimo privilegio),
    // las columnas se agregan una sola vez como sa en SSMS.
  }
}

function mapPuestoRow(row) {
  let poligono = null;
  try { poligono = row.poligono_json ? JSON.parse(row.poligono_json) : null; } catch {}
  return {
    ...row,
    tipo_espacio: row.tipo_espacio || 'COMERCIAL',
    poligono
  };
}

function mapFeriaRow(row) {
  let trazado = [];
  let lineas = [];
  try { trazado = row.trazado_linea_json ? JSON.parse(row.trazado_linea_json) : []; } catch {}
  try { lineas = row.lineas_json ? JSON.parse(row.lineas_json) : []; } catch {}
  return {
    ...row,
    publicada: Boolean(row.publicada),
    trazado_linea: trazado,
    lineas
  };
}

router.get('/catastro/ferias', async (_req, res) => {
  try {
    const pool = await getPool();
    await asegurarColumnasPlanoFerias(pool);
    const [feriasRes, puestosRes] = await Promise.all([
      pool.request().query(`
        SELECT id_feria, nombre, ordenanza_municipal, fecha_inicio, fecha_fin, activa,
               publicada, trazado_linea_json, lineas_json
        FROM catastro.ferias ORDER BY id_feria
      `),
      pool.request().query(`
        SELECT p.*, s.id_feria, s.nombre_sector, s.giro_comercial
        FROM catastro.puestos p
        INNER JOIN catastro.sectores s ON s.id_sector = p.id_sector
        ORDER BY p.codigo_puesto
      `)
    ]);
    const puestosPorFeria = new Map();
    for (const rawP of puestosRes.recordset) {
      const p = mapPuestoRow(rawP);
      if (!puestosPorFeria.has(p.id_feria)) puestosPorFeria.set(p.id_feria, []);
      puestosPorFeria.get(p.id_feria).push(p);
    }
    const data = feriasRes.recordset.map((f) => ({
      ...mapFeriaRow(f),
      puestos: puestosPorFeria.get(f.id_feria) || [],
      total_puestos: (puestosPorFeria.get(f.id_feria) || []).length
    }));
    return res.json({ ok: true, data });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/catastro/ferias/:id', async (req, res) => {
  try {
    const idFeria = Number(req.params.id);
    const pool = await getPool();
    await asegurarColumnasPlanoFerias(pool);
    const [feria, sectores, puestos] = await Promise.all([
      pool.request().input('id', sql.Int, idFeria).query('SELECT * FROM catastro.ferias WHERE id_feria = @id'),
      pool.request().input('id', sql.Int, idFeria).query(`
        SELECT s.*, v.nombre_via, v.tipo_via
        FROM catastro.sectores s
        INNER JOIN catastro.vias v ON v.id_via = s.id_via
        WHERE s.id_feria = @id
      `),
      pool.request().input('id', sql.Int, idFeria).query(`
        SELECT p.*, s.nombre_sector, s.giro_comercial
        FROM catastro.puestos p
        INNER JOIN catastro.sectores s ON s.id_sector = p.id_sector
        WHERE s.id_feria = @id
        ORDER BY p.codigo_puesto
      `)
    ]);
    const feriaObj = feria.recordset[0] ? mapFeriaRow(feria.recordset[0]) : {};
    return res.json({
      ok: true,
      data: { ...feriaObj, sectores: sectores.recordset, puestos: puestos.recordset.map(mapPuestoRow) }
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/catastro/ferias', requireAuth, async (req, res) => {
  try {
    const { nombre, ordenanza_municipal, fecha_inicio, fecha_fin } = req.body || {};
    const pool = await getPool();
    const result = await pool
      .request()
      .input('nombre', sql.VarChar(120), nombre || 'Feria Municipal')
      .input('ordenanza', sql.VarChar(50), ordenanza_municipal || 'OM-2026-MPH')
      .input('fecha_inicio', sql.Date, fecha_inicio || new Date())
      .input('fecha_fin', sql.Date, fecha_fin || new Date())
      .query(`
        INSERT INTO catastro.ferias (nombre, ordenanza_municipal, fecha_inicio, fecha_fin, activa)
        OUTPUT INSERTED.*
        VALUES (@nombre, @ordenanza, @fecha_inicio, @fecha_fin, 1)
      `);
    return res.status(201).json({ ok: true, data: result.recordset[0] });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

router.post('/catastro/ferias/:id/plano', requireAuth, async (req, res) => {
  const idFeria = Number(req.params.id);
  const { trazado_linea = [], lineas = [], puestos = [], publicada = true } = req.body || {};
  const pool = await getPool();
  await asegurarColumnasPlanoFerias(pool);
  const transaction = new sql.Transaction(pool);

  try {
    await transaction.begin();

    // Asegurar que exista al menos un sector para esta feria
    const secRes = await new sql.Request(transaction)
      .input('id_feria', sql.Int, idFeria)
      .query('SELECT TOP 1 id_sector FROM catastro.sectores WHERE id_feria = @id_feria ORDER BY id_sector');

    let idSector = secRes.recordset[0]?.id_sector;
    if (!idSector) {
      const viaRes = await new sql.Request(transaction).query('SELECT TOP 1 id_via FROM catastro.vias ORDER BY id_via');
      const idVia = viaRes.recordset[0]?.id_via || 1;
      const newSec = await new sql.Request(transaction)
        .input('id_feria', sql.Int, idFeria)
        .input('id_via', sql.Int, idVia)
        .query(`
          INSERT INTO catastro.sectores (id_feria, id_via, nombre_sector, giro_comercial)
          OUTPUT INSERTED.id_sector
          VALUES (@id_feria, @id_via, 'Sector Principal', 'ARTESANIAS')
        `);
      idSector = newSec.recordset[0].id_sector;
    }

    let guardados = 0;
    for (let i = 0; i < puestos.length; i++) {
      const p = puestos[i];
      const codigo = (p.codigo_puesto || `F${idFeria}-P-${String(i + 1).padStart(3, '0')}`).slice(0, 20);
      const precio = Number(p.precio_tupa) > 0 ? Number(p.precio_tupa) : 45.0;
      const estadoValido = ['DISPONIBLE', 'RESERVADO', 'AUTORIZADO', 'BLOQUEADO'].includes(p.estado)
        ? p.estado
        : 'DISPONIBLE';
      const lat = p.latitud !== undefined && p.latitud !== null ? Number(p.latitud) : null;
      const lng = p.longitud !== undefined && p.longitud !== null ? Number(p.longitud) : null;

      await new sql.Request(transaction)
        .input('id_sector', sql.Int, idSector)
        .input('codigo_puesto', sql.VarChar(20), codigo)
        .input('precio_tupa', sql.Decimal(6, 2), precio)
        .input('descripcion', sql.VarChar(250), (p.descripcion || 'Puesto ferial 2.00 m x 2.00 m').slice(0, 250))
        .input('latitud', sql.Decimal(10, 8), lat)
        .input('longitud', sql.Decimal(11, 8), lng)
        .input('tipo_espacio', sql.VarChar(30), p.tipo_espacio || 'COMERCIAL')
        .input('acera', sql.VarChar(20), p.acera || null)
        .input('id_linea', sql.VarChar(50), p.id_linea ? String(p.id_linea) : null)
        .input('poligono_json', sql.NVarChar(sql.MAX), p.poligono ? JSON.stringify(p.poligono) : null)
        .input('estado', sql.VarChar(20), estadoValido)
        .input('motivo_bloqueo', sql.VarChar(200), p.motivo_bloqueo || null)
        .query(`
          IF EXISTS (SELECT 1 FROM catastro.puestos WHERE codigo_puesto = @codigo_puesto)
            UPDATE catastro.puestos
            SET precio_tupa = @precio_tupa,
                descripcion = @descripcion,
                latitud = @latitud,
                longitud = @longitud,
                tipo_espacio = @tipo_espacio,
                acera = @acera,
                id_linea = @id_linea,
                poligono_json = @poligono_json,
                estado = CASE WHEN estado IN ('RESERVADO','AUTORIZADO') THEN estado ELSE @estado END,
                motivo_bloqueo = @motivo_bloqueo
            WHERE codigo_puesto = @codigo_puesto
          ELSE
            INSERT INTO catastro.puestos (
              id_sector, codigo_puesto, precio_tupa, descripcion, latitud, longitud,
              tipo_espacio, acera, id_linea, poligono_json, estado, motivo_bloqueo
            )
            VALUES (
              @id_sector, @codigo_puesto, @precio_tupa, @descripcion, @latitud, @longitud,
              @tipo_espacio, @acera, @id_linea, @poligono_json, @estado, @motivo_bloqueo
            )
        `);
      guardados++;
    }

    await new sql.Request(transaction)
      .input('id_feria', sql.Int, idFeria)
      .input('activa', sql.Bit, publicada ? 1 : 0)
      .input('publicada', sql.Bit, publicada ? 1 : 0)
      .input('trazado', sql.NVarChar(sql.MAX), JSON.stringify(trazado_linea))
      .input('lineas', sql.NVarChar(sql.MAX), JSON.stringify(lineas))
      .query(`
        UPDATE catastro.ferias
        SET activa = @activa,
            publicada = @publicada,
            trazado_linea_json = @trazado,
            lineas_json = @lineas
        WHERE id_feria = @id_feria
      `);

    await transaction.commit();
    return res.json({
      ok: true,
      mensaje: `Plano guardado en SQL Server (${guardados} puestos sincronizados).`,
      data: { id_feria: idFeria, puestos_guardados: guardados }
    });
  } catch (err) {
    if (transaction._aborted === false) {
      try { await transaction.rollback(); } catch {}
    }
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.delete('/catastro/ferias/:id', requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    await pool.request().input('id', sql.Int, Number(req.params.id)).query('DELETE FROM catastro.ferias WHERE id_feria = @id');
    return res.json({ ok: true, mensaje: 'Feria eliminada de SQL Server.' });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

router.get('/catastro/puestos/:id/reserva', requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id_puesto', sql.Int, Number(req.params.id))
      .query(`
        SELECT TOP 1 r.*, c.dni, CONCAT(u.nombres, ' ', u.apellidos) AS nombre_comerciante, pt.estado_pago, pt.numero_recibo
        FROM operaciones.reservas r
        INNER JOIN operaciones.comerciantes c ON c.id_comerciante = r.id_comerciante
        INNER JOIN seguridad.usuarios u ON u.id_usuario = c.id_usuario
        LEFT JOIN operaciones.pagos_tupa pt ON pt.id_reserva = r.id_reserva
        WHERE r.id_puesto = @id_puesto
          AND r.estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA')
        ORDER BY r.id_reserva DESC
      `);
    return res.json({ ok: true, data: result.recordset[0] || null });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/catastro/puestos/:id/liberar', requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    await pool
      .request()
      .input('id_puesto', sql.Int, Number(req.params.id))
      .query(`
        UPDATE operaciones.reservas
        SET estado_reserva = 'CANCELADA'
        WHERE id_puesto = @id_puesto
          AND estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA')
      `);
    return res.json({ ok: true, mensaje: 'Puesto liberado (trigger liberó catastro.puestos automáticamente).' });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

router.get('/reservas/mi-reserva', requireAuth, async (req, res) => {
  try {
    const idComerciante = req.sesion.usuario.id_comerciante;
    if (!idComerciante) return res.json({ ok: true, data: null });
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id_comerciante', sql.Int, idComerciante)
      .query(`
        SELECT TOP 1 r.*, p.codigo_puesto, p.precio_tupa, s.nombre_sector, pt.estado_pago, pt.numero_recibo
        FROM operaciones.reservas r
        INNER JOIN catastro.puestos p ON p.id_puesto = r.id_puesto
        INNER JOIN catastro.sectores s ON s.id_sector = p.id_sector
        LEFT JOIN operaciones.pagos_tupa pt ON pt.id_reserva = r.id_reserva
        WHERE r.id_comerciante = @id_comerciante
        ORDER BY r.id_reserva DESC
      `);
    return res.json({ ok: true, data: result.recordset[0] || null });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/reservas', requireAuth, async (req, res) => {
  try {
    const idComerciante = req.sesion.usuario.id_comerciante || Number(req.body.id_comerciante);
    const idPuesto = Number(req.body.id_puesto);
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id_comerciante', sql.Int, idComerciante)
      .input('id_puesto', sql.Int, idPuesto)
      .output('id_reserva_out', sql.Int)
      .execute('operaciones.sp_registrar_reserva_puesto');
    return res.status(201).json({ ok: true, data: { id_reserva: result.output.id_reserva_out } });
  } catch (err) {
    return res.status(409).json({ ok: false, error: err.message });
  }
});

router.post('/pagos/verificar-expiracion', (_req, res) => res.json({ ok: true, expiradas: 0 }));

router.get('/pagos/pendientes', requireAuth, async (_req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query('SELECT * FROM operaciones.vw_recaudacion_tupa ORDER BY fecha_registro DESC');
    return res.json({ ok: true, data: result.recordset });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/pagos/voucher', requireAuth, async (req, res) => {
  try {
    const { id_reserva, numero_recibo, monto, voucher_foto_url } = req.body || {};
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id_reserva', sql.Int, Number(id_reserva))
      .input('numero_recibo', sql.VarChar(30), numero_recibo)
      .input('monto', sql.Decimal(6, 2), Number(monto))
      .input('voucher_foto_url', sql.NVarChar(500), voucher_foto_url || null)
      .output('id_pago_out', sql.Int)
      .execute('operaciones.sp_registrar_pago_tupa');
    return res.status(201).json({ ok: true, data: { id_pago: result.output.id_pago_out } });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

router.post('/pagos/:id/conciliar', requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    await pool
      .request()
      .input('id_pago', sql.Int, Number(req.params.id))
      .input('id_validador', sql.Int, req.sesion.usuario.id_usuario)
      .input('nuevo_estado', sql.VarChar(20), (req.body.estado_pago || 'CONCILIADO').toUpperCase())
      .input('motivo_observacion', sql.NVarChar(500), req.body.motivo_observacion || null)
      .execute('operaciones.sp_conciliar_pago_tupa');
    return res.json({ ok: true, mensaje: 'Pago TUPA conciliado en SQL Server.' });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

router.get('/infracciones/catalogo', async (_req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query('SELECT * FROM operaciones.infracciones_catalogo ORDER BY id_infraccion');
    return res.json({ ok: true, data: result.recordset });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/infracciones/todas', requireAuth, async (_req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query('SELECT * FROM operaciones.vw_infracciones_activas ORDER BY fecha_hora DESC');
    return res.json({ ok: true, data: result.recordset });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/infracciones/mis-infracciones', requireAuth, async (_req, res) => {
  return res.json({ ok: true, data: [] });
});

router.get('/reportes/filtros', requireAuth, async (_req, res) => {
  try {
    const pool = await getPool();
    const ferias = await pool.request().query('SELECT id_feria, nombre FROM catastro.ferias');
    return res.json({ ok: true, data: { ferias: ferias.recordset } });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/reportes/consolidado', requireAuth, async (_req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query('SELECT * FROM operaciones.vw_reporte_consolidado_sectores ORDER BY id_sector');
    return res.json({ ok: true, data: result.recordset });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/infracciones/puesto/:id', requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id_puesto', sql.Int, Number(req.params.id))
      .query('SELECT * FROM operaciones.actas_infraccion WHERE id_puesto = @id_puesto ORDER BY fecha_hora DESC');
    return res.json({ ok: true, data: result.recordset });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/infracciones/actas', requireAuth, async (req, res) => {
  try {
    const { numero_acta, id_puesto, id_infraccion, observacion, foto_evidencia_url } = req.body || {};
    const pool = await getPool();
    const numActa = numero_acta || `ACTA-2026-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const result = await pool
      .request()
      .input('numero_acta', sql.VarChar(30), numActa)
      .input('id_puesto', sql.Int, Number(id_puesto))
      .input('id_fiscalizador', sql.Int, req.sesion.usuario.id_usuario)
      .input('id_infraccion', sql.Int, Number(id_infraccion) || 1)
      .input('observacion', sql.NVarChar(500), observacion || 'Infracción registrada en campo')
      .input('foto_evidencia_url', sql.NVarChar(500), foto_evidencia_url || null)
      .output('id_acta_out', sql.Int)
      .execute('operaciones.sp_emitir_acta_infraccion');
    return res.status(201).json({ ok: true, data: { id_acta: result.output.id_acta_out, numero_acta: numActa } });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

router.get('/fiscalizacion/historial', requireAuth, async (_req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query('SELECT * FROM operaciones.vw_infracciones_activas ORDER BY fecha_hora DESC');
    return res.json({ ok: true, data: result.recordset });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/fiscalizacion/verificar-qr', requireAuth, async (req, res) => {
  try {
    const codigo = (req.body.codigo_puesto || req.body.codigo || '').trim();
    const pool = await getPool();
    const result = await pool
      .request()
      .input('codigo', sql.VarChar(20), codigo)
      .query(`
        SELECT TOP 1 p.id_puesto, p.codigo_puesto, p.estado AS estado_puesto,
               r.id_reserva, r.estado_reserva, c.dni, CONCAT(u.nombres, ' ', u.apellidos) AS comerciante
        FROM catastro.puestos p
        LEFT JOIN operaciones.reservas r ON r.id_puesto = p.id_puesto AND r.estado_reserva IN ('PENDIENTE_PAGO','PAGO_EN_REVISION','AUTORIZADA')
        LEFT JOIN operaciones.comerciantes c ON c.id_comerciante = r.id_comerciante
        LEFT JOIN seguridad.usuarios u ON u.id_usuario = c.id_usuario
        WHERE p.codigo_puesto = @codigo
      `);
    return res.json({ ok: true, valido: result.recordset.length > 0, data: result.recordset[0] || null });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.put('/perfil/me', requireAuth, async (req, res) => {
  try {
    const { nombres, apellidos, email } = req.body || {};
    const pool = await getPool();
    await pool
      .request()
      .input('id_usuario', sql.Int, req.sesion.usuario.id_usuario)
      .input('nombres', sql.VarChar(80), nombres)
      .input('apellidos', sql.VarChar(80), apellidos)
      .input('email', sql.VarChar(120), email || null)
      .query(`
        UPDATE seguridad.usuarios
        SET nombres = COALESCE(@nombres, nombres),
            apellidos = COALESCE(@apellidos, apellidos),
            email = COALESCE(@email, email)
        WHERE id_usuario = @id_usuario
      `);
    return res.json({ ok: true, mensaje: 'Perfil actualizado en SQL Server.' });
  } catch (err) {
    return res.status(400).json({ ok: false, error: err.message });
  }
});

router.get('/perfil/me', requireAuth, (req, res) => {
  return res.json({ ok: true, data: req.sesion.usuario });
});

router.use((req, res) => {
  return res.status(404).json({ ok: false, error: `Ruta API no implementada: ${req.method} ${req.originalUrl}` });
});

module.exports = router;
