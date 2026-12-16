const service = require('../services/feriaSqlService');
const { sendFormatted, wantsXml } = require('../middleware/contentNegotiation');

class FeriaSqlController {
  async health(req, res, next) {
    try {
      const data = await service.obtenerEstadoSalud();
      return sendFormatted(req, res, data, 'estado_sistema');
    } catch (err) {
      return next(err);
    }
  }

  async listarPuestosDisponibles(req, res, next) {
    try {
      const puestos = await service.listarPuestosDisponibles();
      return sendFormatted(req, res, { total: puestos.length, puestos }, 'puestos_disponibles');
    } catch (err) {
      return next(err);
    }
  }

  async reporteConsolidado(req, res, next) {
    try {
      const sectores = await service.obtenerReporteConsolidado();
      return sendFormatted(req, res, { total: sectores.length, sectores }, 'reporte_consolidado');
    } catch (err) {
      return next(err);
    }
  }

  async listarRecaudacionTupa(req, res, next) {
    try {
      const pagos = await service.listarRecaudacionTupa();
      return sendFormatted(req, res, { total: pagos.length, pagos }, 'recaudacion_tupa');
    } catch (err) {
      return next(err);
    }
  }

  async listarInfracciones(req, res, next) {
    try {
      const actas = await service.listarInfraccionesActivas();
      return sendFormatted(req, res, { total: actas.length, actas }, 'infracciones_activas');
    } catch (err) {
      return next(err);
    }
  }

  async calcularRecaudacionFeria(req, res, next) {
    try {
      const data = await service.calcularRecaudacionFeria(req.params.id);
      return sendFormatted(req, res, data, 'recaudacion_feria');
    } catch (err) {
      return next(err);
    }
  }

  async calcularSaldoPendienteReserva(req, res, next) {
    try {
      const data = await service.calcularSaldoPendienteReserva(req.params.id);
      return sendFormatted(req, res, data, 'saldo_reserva');
    } catch (err) {
      return next(err);
    }
  }

  async listarAuditoria(req, res, next) {
    try {
      const eventos = await service.listarAuditoria(req.query.limite);
      return sendFormatted(req, res, { total: eventos.length, eventos }, 'auditoria_operaciones');
    } catch (err) {
      return next(err);
    }
  }

  async crearReserva(req, res, next) {
    try {
      const idComerciante = Number(req.body.id_comerciante);
      const idPuesto = Number(req.body.id_puesto);
      const result = await service.reservarPuesto(idComerciante, idPuesto);
      return sendFormatted(req, res, { mensaje: 'Reserva registrada correctamente.', ...result }, 'reserva', 201);
    } catch (err) {
      return next(err);
    }
  }

  async cancelarReserva(req, res, next) {
    try {
      const result = await service.cancelarReserva(req.params.id);
      return sendFormatted(req, res, { mensaje: 'Reserva cancelada; trigger liberó el puesto automáticamente.', ...result }, 'cancelacion_reserva');
    } catch (err) {
      return next(err);
    }
  }

  async registrarPagoTupa(req, res, next) {
    try {
      const result = await service.registrarPagoTupa(req.body);
      return sendFormatted(req, res, { mensaje: 'Comprobante TUPA registrado.', ...result }, 'pago_tupa', 201);
    } catch (err) {
      return next(err);
    }
  }

  async conciliarPagoTupa(req, res, next) {
    try {
      const idPago = Number(req.params.id);
      const result = await service.conciliarPagoTupa(idPago, req.body);
      return sendFormatted(req, res, { mensaje: 'Conciliación TUPA actualizada.', ...result }, 'conciliacion_tupa');
    } catch (err) {
      return next(err);
    }
  }

  async emitirActaInfraccion(req, res, next) {
    try {
      const result = await service.emitirActaInfraccion(req.body);
      return sendFormatted(req, res, { mensaje: 'Acta de infracción emitida.', ...result }, 'acta_infraccion', 201);
    } catch (err) {
      return next(err);
    }
  }

  // Especialización Grupo 10: Intercambio nativo JSON / XML directo desde SQL Server
  async exportarPadron(req, res, next) {
    try {
      const giro = req.query.giro || null;
      if (wantsXml(req)) {
        const xml = await service.exportarPadronXml(giro);
        return res.status(200).type('application/xml; charset=utf-8').send(xml);
      }
      const json = await service.exportarPadronJson(giro);
      return res.status(200).json(json);
    } catch (err) {
      return next(err);
    }
  }

  async importarComerciantesJson(req, res, next) {
    try {
      const lista = Array.isArray(req.body) ? req.body : req.body.comerciantes;
      const result = await service.importarComerciantesJson(lista);
      return sendFormatted(req, res, { mensaje: 'Importación JSON procesada con OPENJSON.', ...result }, 'importacion_json', 201);
    } catch (err) {
      return next(err);
    }
  }

  async importarActasXml(req, res, next) {
    try {
      const xmlBody = typeof req.body === 'string' ? req.body : '';
      const result = await service.importarActasXml(xmlBody);
      return sendFormatted(req, res, { mensaje: 'Importación XML procesada con .nodes() en SQL Server.', ...result }, 'importacion_xml', 201);
    } catch (err) {
      return next(err);
    }
  }
}

module.exports = new FeriaSqlController();
