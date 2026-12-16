const express = require('express');
const controller = require('../controllers/feriaSqlController');

const router = express.Router();

// Diagnóstico y salud del entorno multinivel
router.get('/health', (req, res, next) => controller.health(req, res, next));

// Consultas basadas en Vistas de SQL Server (soportan JSON y XML via Accept o ?formato=xml)
router.get('/puestos/disponibles', (req, res, next) => controller.listarPuestosDisponibles(req, res, next));
router.get('/reportes/consolidado', (req, res, next) => controller.reporteConsolidado(req, res, next));
router.get('/pagos-tupa', (req, res, next) => controller.listarRecaudacionTupa(req, res, next));
router.get('/actas', (req, res, next) => controller.listarInfracciones(req, res, next));
router.get('/auditoria', (req, res, next) => controller.listarAuditoria(req, res, next));

// Consultas basadas en Funciones Escalares de SQL Server (soportan JSON y XML)
router.get('/ferias/:id/recaudacion', (req, res, next) => controller.calcularRecaudacionFeria(req, res, next));
router.get('/reservas/:id/saldo', (req, res, next) => controller.calcularSaldoPendienteReserva(req, res, next));

// Operaciones transaccionales (Stored Procedures ACID)
router.post('/reservas', (req, res, next) => controller.crearReserva(req, res, next));
router.patch('/reservas/:id/cancelar', (req, res, next) => controller.cancelarReserva(req, res, next));
router.post('/pagos-tupa', (req, res, next) => controller.registrarPagoTupa(req, res, next));
router.patch('/pagos-tupa/:id/conciliar', (req, res, next) => controller.conciliarPagoTupa(req, res, next));
router.post('/actas', (req, res, next) => controller.emitirActaInfraccion(req, res, next));

// Especialización Grupo 10: Integración nativa JSON y XML con SQL Server
router.get('/integracion/padron', (req, res, next) => controller.exportarPadron(req, res, next));
router.post('/integracion/comerciantes/json', (req, res, next) => controller.importarComerciantesJson(req, res, next));
router.post(
  '/integracion/actas/xml',
  express.text({ type: ['application/xml', 'text/xml', 'text/plain'], limit: '2mb' }),
  (req, res, next) => controller.importarActasXml(req, res, next)
);

module.exports = router;
