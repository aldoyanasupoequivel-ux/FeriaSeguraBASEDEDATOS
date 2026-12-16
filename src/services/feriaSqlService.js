const repository = require('../repositories/feriaSqlRepository');

class FeriaSqlService {
  async obtenerEstadoSalud() {
    const dbInfo = await repository.verificarConexion();
    return {
      estado: 'OPERATIVO',
      arquitectura: 'Multinivel (Presentación -> API REST -> Servicios -> Acceso a Datos -> SQL Server)',
      motor: 'Microsoft SQL Server',
      conexion: dbInfo
    };
  }

  async listarPuestosDisponibles() {
    return repository.listarPuestosDisponibles();
  }

  async obtenerReporteConsolidado() {
    return repository.obtenerReporteConsolidado();
  }

  async listarRecaudacionTupa() {
    return repository.listarRecaudacionTupa();
  }

  async listarInfraccionesActivas() {
    return repository.listarInfraccionesActivas();
  }

  async calcularRecaudacionFeria(idFeria) {
    const id = Number(idFeria);
    if (!Number.isInteger(id) || id <= 0) {
      const err = new Error('id_feria debe ser un entero positivo.');
      err.status = 400;
      throw err;
    }
    return repository.calcularRecaudacionFeria(id);
  }

  async calcularSaldoPendienteReserva(idReserva) {
    const id = Number(idReserva);
    if (!Number.isInteger(id) || id <= 0) {
      const err = new Error('id_reserva debe ser un entero positivo.');
      err.status = 400;
      throw err;
    }
    return repository.calcularSaldoPendienteReserva(id);
  }

  async listarAuditoria(limite) {
    const safeLimit = Math.min(Math.max(parseInt(limite, 10) || 50, 1), 200);
    return repository.listarAuditoriaOperaciones(safeLimit);
  }

  async reservarPuesto(idComerciante, idPuesto) {
    if (!Number.isInteger(idComerciante) || !Number.isInteger(idPuesto)) {
      const err = new Error('id_comerciante e id_puesto deben ser enteros válidos.');
      err.status = 400;
      throw err;
    }
    return repository.registrarReservaPuesto(idComerciante, idPuesto);
  }

  async cancelarReserva(idReserva) {
    const id = Number(idReserva);
    if (!Number.isInteger(id) || id <= 0) {
      const err = new Error('id_reserva debe ser un entero positivo.');
      err.status = 400;
      throw err;
    }
    return repository.cancelarReserva(id);
  }

  async registrarPagoTupa(payload) {
    const idReserva = Number(payload.id_reserva);
    const monto = Number(payload.monto);
    const numeroRecibo = (payload.numero_recibo || '').trim();

    if (!Number.isInteger(idReserva) || !numeroRecibo || !(monto > 0)) {
      const err = new Error('Debe enviar id_reserva, numero_recibo y monto mayor a 0.');
      err.status = 400;
      throw err;
    }

    return repository.registrarPagoTupa({
      idReserva,
      numeroRecibo,
      monto,
      voucherFotoUrl: payload.voucher_foto_url
    });
  }

  async conciliarPagoTupa(idPago, payload) {
    const idValidador = Number(payload.id_validador);
    const nuevoEstado = (payload.estado_pago || '').toUpperCase().trim();

    if (!Number.isInteger(idPago) || !Number.isInteger(idValidador) || !['CONCILIADO', 'OBSERVADO'].includes(nuevoEstado)) {
      const err = new Error('Parámetros inválidos para conciliación TUPA.');
      err.status = 400;
      throw err;
    }

    return repository.conciliarPagoTupa({
      idPago,
      idValidador,
      nuevoEstado,
      motivoObservacion: payload.motivo_observacion
    });
  }

  async emitirActaInfraccion(payload) {
    const numeroActa = (payload.numero_acta || '').trim();
    const idPuesto = Number(payload.id_puesto);
    const idFiscalizador = Number(payload.id_fiscalizador);
    const idInfraccion = Number(payload.id_infraccion);
    const observacion = (payload.observacion || '').trim();

    if (!numeroActa || !Number.isInteger(idPuesto) || !Number.isInteger(idFiscalizador) || !Number.isInteger(idInfraccion) || !observacion) {
      const err = new Error('Faltan campos obligatorios para emitir el acta de infracción.');
      err.status = 400;
      throw err;
    }

    return repository.emitirActaInfraccion({
      numeroActa,
      idPuesto,
      idFiscalizador,
      idInfraccion,
      observacion,
      fotoEvidenciaUrl: payload.foto_evidencia_url
    });
  }

  async exportarPadronJson(giro) {
    return repository.exportarPadronJsonNativo(giro || null);
  }

  async exportarPadronXml(giro) {
    return repository.exportarPadronXmlNativo(giro || null);
  }

  async importarComerciantesJson(comerciantes) {
    if (!Array.isArray(comerciantes) || comerciantes.length === 0) {
      const err = new Error('Debe enviar un arreglo JSON con al menos un comerciante.');
      err.status = 400;
      throw err;
    }
    return repository.importarComerciantesJson(comerciantes);
  }

  async importarActasXml(xmlString) {
    if (typeof xmlString !== 'string' || !xmlString.trim().startsWith('<')) {
      const err = new Error('Debe enviar un documento XML válido en el cuerpo de la petición.');
      err.status = 400;
      throw err;
    }
    return repository.importarActasXml(xmlString);
  }
}

module.exports = new FeriaSqlService();
