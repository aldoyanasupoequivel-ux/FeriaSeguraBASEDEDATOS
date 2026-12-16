const { sql, getPool } = require('../config/sqlServerPool');

class FeriaSqlRepository {
  async verificarConexion() {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT
        @@SERVERNAME AS servidor,
        DB_NAME() AS base_datos,
        SUSER_SNAME() AS usuario_sql,
        SYSUTCDATETIME() AS fecha_utc
    `);
    return result.recordset[0];
  }

  async listarPuestosDisponibles() {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT * FROM catastro.vw_puestos_disponibles ORDER BY codigo_puesto
    `);
    return result.recordset;
  }

  async obtenerReporteConsolidado() {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT * FROM operaciones.vw_reporte_consolidado_sectores ORDER BY id_sector
    `);
    return result.recordset;
  }

  async listarRecaudacionTupa() {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT * FROM operaciones.vw_recaudacion_tupa ORDER BY fecha_registro DESC
    `);
    return result.recordset;
  }

  async listarInfraccionesActivas() {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT * FROM operaciones.vw_infracciones_activas ORDER BY fecha_hora DESC
    `);
    return result.recordset;
  }

  async calcularRecaudacionFeria(idFeria) {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id_feria', sql.Int, idFeria)
      .query('SELECT operaciones.fn_calcular_recaudacion_feria(@id_feria) AS recaudacion_tupa_soles');
    return { id_feria: idFeria, recaudacion_tupa_soles: Number(result.recordset[0]?.recaudacion_tupa_soles || 0) };
  }

  async calcularSaldoPendienteReserva(idReserva) {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id_reserva', sql.Int, idReserva)
      .query('SELECT operaciones.fn_monto_pendiente_reserva(@id_reserva) AS saldo_pendiente_soles');
    return { id_reserva: idReserva, saldo_pendiente_soles: Number(result.recordset[0]?.saldo_pendiente_soles || 0) };
  }

  async listarAuditoriaOperaciones(limite = 50) {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('limite', sql.Int, limite)
      .query(`
        SELECT TOP (@limite)
          id_evento, tabla_afectada, operacion, clave_registro,
          usuario_sql, datos_anteriores_json, datos_nuevos_json, fecha_evento
        FROM auditoria.auditoria_operaciones
        ORDER BY id_evento DESC
      `);
    return result.recordset;
  }

  async registrarReservaPuesto(idComerciante, idPuesto) {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id_comerciante', sql.Int, idComerciante)
      .input('id_puesto', sql.Int, idPuesto)
      .output('id_reserva_out', sql.Int)
      .execute('operaciones.sp_registrar_reserva_puesto');
    return { id_reserva: result.output.id_reserva_out };
  }

  async cancelarReserva(idReserva) {
    const pool = await getPool();
    // Solo actualiza operaciones.reservas; SQL Server dispara automáticamente
    // el trigger operaciones.trg_liberar_puesto_reserva_cancelada sobre catastro.puestos.
    await pool
      .request()
      .input('id_reserva', sql.Int, idReserva)
      .query(`
        UPDATE operaciones.reservas
        SET estado_reserva = 'CANCELADA'
        WHERE id_reserva = @id_reserva
      `);

    const check = await pool
      .request()
      .input('id_reserva', sql.Int, idReserva)
      .query(`
        SELECT r.id_reserva, r.estado_reserva, p.id_puesto, p.codigo_puesto, p.estado AS estado_puesto_por_trigger
        FROM operaciones.reservas r
        INNER JOIN catastro.puestos p ON p.id_puesto = r.id_puesto
        WHERE r.id_reserva = @id_reserva
      `);
    return check.recordset[0] || { id_reserva: idReserva, estado_reserva: 'CANCELADA' };
  }

  async registrarPagoTupa({ idReserva, numeroRecibo, monto, voucherFotoUrl }) {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id_reserva', sql.Int, idReserva)
      .input('numero_recibo', sql.VarChar(30), numeroRecibo)
      .input('monto', sql.Decimal(6, 2), monto)
      .input('voucher_foto_url', sql.NVarChar(500), voucherFotoUrl || null)
      .output('id_pago_out', sql.Int)
      .execute('operaciones.sp_registrar_pago_tupa');
    return { id_pago: result.output.id_pago_out };
  }

  async conciliarPagoTupa({ idPago, idValidador, nuevoEstado, motivoObservacion }) {
    const pool = await getPool();
    await pool
      .request()
      .input('id_pago', sql.Int, idPago)
      .input('id_validador', sql.Int, idValidador)
      .input('nuevo_estado', sql.VarChar(20), nuevoEstado)
      .input('motivo_observacion', sql.NVarChar(500), motivoObservacion || null)
      .execute('operaciones.sp_conciliar_pago_tupa');
    return { id_pago: idPago, estado_pago: nuevoEstado };
  }

  async emitirActaInfraccion({ numeroActa, idPuesto, idFiscalizador, idInfraccion, observacion, fotoEvidenciaUrl }) {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('numero_acta', sql.VarChar(30), numeroActa)
      .input('id_puesto', sql.Int, idPuesto)
      .input('id_fiscalizador', sql.Int, idFiscalizador)
      .input('id_infraccion', sql.Int, idInfraccion)
      .input('observacion', sql.NVarChar(500), observacion)
      .input('foto_evidencia_url', sql.NVarChar(500), fotoEvidenciaUrl || null)
      .output('id_acta_out', sql.Int)
      .execute('operaciones.sp_emitir_acta_infraccion');
    return { id_acta: result.output.id_acta_out };
  }

  // Especialización Grupo 10: Integración nativa JSON y XML en SQL Server
  async exportarPadronJsonNativo(giroComercial = null) {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('giro_comercial', sql.VarChar(60), giroComercial)
      .execute('operaciones.sp_exportar_padron_json');
    const jsonChunks = result.recordset.map((row) => Object.values(row)[0]).join('');
    return jsonChunks ? JSON.parse(jsonChunks) : { padron_comerciantes: [] };
  }

  async exportarPadronXmlNativo(giroComercial = null) {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('giro_comercial', sql.VarChar(60), giroComercial)
      .execute('operaciones.sp_exportar_padron_xml');
    const xmlChunks = result.recordset.map((row) => Object.values(row)[0]).join('');
    return `<?xml version="1.0" encoding="UTF-8"?>${xmlChunks || '<padron_feria_huamanga />'}`;
  }

  async importarComerciantesJson(comerciantesArray) {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('json_payload', sql.NVarChar(sql.MAX), JSON.stringify(comerciantesArray))
      .output('insertados_out', sql.Int)
      .execute('operaciones.sp_importar_comerciantes_json');
    return { insertados: result.output.insertados_out };
  }

  async importarActasXml(xmlString) {
    const pool = await getPool();
    const result = await pool
      .request()
      .input('xml_payload', sql.Xml, xmlString)
      .output('insertadas_out', sql.Int)
      .execute('operaciones.sp_importar_actas_xml');
    return { insertadas: result.output.insertadas_out };
  }
}

module.exports = new FeriaSqlRepository();
