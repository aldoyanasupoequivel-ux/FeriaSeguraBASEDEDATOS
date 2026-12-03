/**
 * ============================================================================
 * PRUEBAS UNITARIAS JEST: HISTORIA HU-06 / FSAH-9
 * ============================================================================
 * Responsable: Edson Nain Huaman Huacre (Dev 3)
 * Módulo: Formalización y Validación de Pagos de Tasa TUPA
 * Curso: Construcción y Evaluación de Software (2026-II)
 * Municipalidad Provincial de Huamanga
 *
 * Criterios de Aceptación a Probar:
 * - Criterio 1: (Registro de Voucher)
 *   Dado un puesto en estado "RESERVADO", cuando el comerciante sube la imagen
 *   de su voucher de caja municipal e ingresa el código de operación,
 *   entonces la solicitud pasa al estado "PAGO_EN_REVISION".
 *
 * - Criterio 2: (Expiración por Falta de Pago - 24 Horas)
 *   Dado que el comerciante no registra el comprobante dentro de las 24 horas
 *   de vigencia de su reserva, cuando expira el temporizador, entonces el
 *   sistema cancela automáticamente la reserva y el puesto vuelve a estado "DISPONIBLE".
 * ============================================================================
 */

jest.mock('../src/db/connection', () => ({
    query: jest.fn().mockResolvedValue({ rows: [] }),
    getClient: jest.fn(),
    getPool: jest.fn(),
    closePool: jest.fn().mockResolvedValue()
}));

const { db, reiniciarCatastro } = require('../src/db');
const auditoriaService = require('../src/services/auditoriaService');
const {
    MONTO_TUPA_ESTANDAR,
    registrarComprobanteTupa,
    verificarExpiracionReservas,
    obtenerPagoPorReserva,
    obtenerTiempoRestanteReserva,
    conciliarPago,
    listarPagos
} = require('../src/services/pagoService');

describe('HU-06 / FSAH-9: Carga y Validación de Pagos TUPA (Edson Huaman)', () => {

    const voucherValidoBase64 = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"><text>Voucher Caja Municipal S/ 45.00</text></svg>';

    beforeEach(() => {
        reiniciarCatastro();
        if (!db.auditoria_seguridad) db.auditoria_seguridad = [];
    });

    afterAll(async () => {
        await auditoriaService.esperarSincronizacionesPendientes();
    });

    // ========================================================================
    // CRITERIO DE ACEPTACIÓN 1: REGISTRO DE VOUCHER Y ESTADO PAGO_EN_REVISION
    // ========================================================================
    describe('1. Criterio 1: Registro de Voucher y Transición a PAGO_EN_REVISION', () => {

        test('Dado un puesto en estado RESERVADO y reserva PENDIENTE_PAGO, cuando el comerciante sube voucher e ingresa recibo, pasa a PAGO_EN_REVISION', async () => {
            // Configurar puesto 1 en RESERVADO
            const puesto = db.puestos.find(p => p.id_puesto === 1);
            puesto.estado = 'RESERVADO';

            // Crear reserva activa dentro de las 24 horas
            db.reservas.push({
                id_reserva: 201,
                id_comerciante: 1,
                id_puesto: 1,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 24 * 3600 * 1000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            const resultado = await registrarComprobanteTupa(201, {
                numero_recibo: 'rec-2026-9041',
                voucher_foto_url: voucherValidoBase64,
                id_comerciante: 1
            });

            // Verificaciones del Criterio 1
            expect(resultado.ok).toBe(true);
            expect(resultado.estado_reserva).toBe('PAGO_EN_REVISION');
            expect(resultado.pago.numero_recibo).toBe('REC-2026-9041');
            expect(resultado.pago.monto).toBe(45.00);
            expect(resultado.pago.estado_pago).toBe('PENDIENTE');

            // Verificar persistencia en el estado de la reserva
            const reservaActualizada = db.reservas.find(r => r.id_reserva === 201);
            expect(reservaActualizada.estado_reserva).toBe('PAGO_EN_REVISION');

            // Verificar registro en tabla pagos_tupa (3FN)
            const pagoEnDb = db.pagos_tupa.find(p => p.id_reserva === 201);
            expect(pagoEnDb).toBeDefined();
            expect(pagoEnDb.numero_recibo).toBe('REC-2026-9041');

            // Verificar auditoría de seguridad
            const auditoria = db.auditoria_seguridad.find(a => 
                a.accion === 'TUPA_VOUCHER_REGISTRADO' && a.detalle.includes('REC-2026-9041')
            );
            expect(auditoria).toBeDefined();
            expect(auditoria.modulo).toBe('TUPA');
        });

        test('Rechaza el registro si el número de comprobante ya fue utilizado por otra reserva (control de unicidad)', async () => {
            db.reservas.push({
                id_reserva: 202,
                id_comerciante: 1,
                id_puesto: 1,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            // Primer registro exitoso
            await registrarComprobanteTupa(202, {
                numero_recibo: 'OP-DUPLICADO-99',
                voucher_foto_url: voucherValidoBase64
            });

            // Segunda reserva compitiendo con el mismo comprobante
            db.reservas.push({
                id_reserva: 203,
                id_comerciante: 2,
                id_puesto: 2,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            await expect(registrarComprobanteTupa(203, {
                numero_recibo: 'op-duplicado-99',
                voucher_foto_url: voucherValidoBase64
            })).rejects.toThrow('número de comprobante o código de operación ya ha sido registrado');
        });

        test('Rechaza registro si el número de comprobante está vacío o es muy corto', async () => {
            db.reservas.push({
                id_reserva: 204,
                id_comerciante: 1,
                id_puesto: 1,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            await expect(registrarComprobanteTupa(204, {
                numero_recibo: '',
                voucher_foto_url: voucherValidoBase64
            })).rejects.toThrow('número de comprobante');

            await expect(registrarComprobanteTupa(204, {
                numero_recibo: 'AB',
                voucher_foto_url: voucherValidoBase64
            })).rejects.toThrow('al menos 4 caracteres');
        });

        test('Rechaza registro si no se adjunta la fotografía o evidencia del voucher', async () => {
            db.reservas.push({
                id_reserva: 205,
                id_comerciante: 1,
                id_puesto: 1,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            await expect(registrarComprobanteTupa(205, {
                numero_recibo: 'REC-2026-0099',
                voucher_foto_url: ''
            })).rejects.toThrow('fotografía legible del voucher');
        });

        test('Rechaza si un comerciante intenta registrar comprobante en una reserva ajena', async () => {
            db.reservas.push({
                id_reserva: 206,
                id_comerciante: 1,
                id_puesto: 1,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            await expect(registrarComprobanteTupa(206, {
                numero_recibo: 'REC-2026-0099',
                voucher_foto_url: voucherValidoBase64,
                id_comerciante: 99 // No es titular
            })).rejects.toThrow('No tiene autorización para adjuntar pagos a esta reserva');
        });

        test('Rechaza registro sobre reserva inexistente o ya AUTORIZADA', async () => {
            await expect(registrarComprobanteTupa(9999, {
                numero_recibo: 'REC-9999',
                voucher_foto_url: voucherValidoBase64
            })).rejects.toThrow('no encontrada');

            db.reservas.push({
                id_reserva: 207,
                id_comerciante: 1,
                id_puesto: 1,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'AUTORIZADO',
                total_potencia_w: 0
            });

            await expect(registrarComprobanteTupa(207, {
                numero_recibo: 'REC-YA-VALIDADO',
                voucher_foto_url: voucherValidoBase64
            })).rejects.toThrow('ya se encuentra validada');
        });
    });

    // ========================================================================
    // CRITERIO DE ACEPTACIÓN 2: EXPIRACIÓN POR FALTA DE PAGO (TEMPORIZADOR 24H)
    // ========================================================================
    describe('2. Criterio 2: Expiración por Falta de Pago (24 Horas)', () => {

        test('Dado que el comerciante no registra el comprobante en 24h, al expirar el temporizador cancela la reserva y libera el puesto a DISPONIBLE', () => {
            // Puesto 2 reservado
            const puesto2 = db.puestos.find(p => p.id_puesto === 2);
            puesto2.estado = 'RESERVADO';

            // Reserva creada hace 25 horas (plazo vencido)
            const fechaReservaAyer = new Date(Date.now() - 25 * 3600 * 1000);
            const fechaVencimientoAyer = new Date(Date.now() - 1 * 3600 * 1000); // Venció hace 1 hora

            db.reservas.push({
                id_reserva: 301,
                id_comerciante: 2,
                id_puesto: 2,
                fecha_reserva: fechaReservaAyer,
                fecha_vencimiento_24h: fechaVencimientoAyer,
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            // Puesto 3 reservado vigente (aún le quedan 10 horas)
            const puesto3 = db.puestos.find(p => p.id_puesto === 3);
            puesto3.estado = 'RESERVADO';
            db.reservas.push({
                id_reserva: 302,
                id_comerciante: 1,
                id_puesto: 3,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 10 * 3600 * 1000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            // Ejecutar el temporizador de expiración
            const resultado = verificarExpiracionReservas();

            // Verificaciones Criterio 2
            expect(resultado.ok).toBe(true);
            expect(resultado.expiradas_canceladas).toBe(1);
            expect(resultado.ids_reservas_canceladas).toContain(301);
            expect(resultado.ids_puestos_liberados).toContain(2);

            // Verificar que la reserva 301 pasó a CANCELADA
            const reserva301 = db.reservas.find(r => r.id_reserva === 301);
            expect(reserva301.estado_reserva).toBe('CANCELADA');

            // Verificar que el puesto 2 volvió a estar DISPONIBLE
            expect(puesto2.estado).toBe('DISPONIBLE');

            // Verificar que la reserva 302 sigue intacta en PENDIENTE_PAGO
            const reserva302 = db.reservas.find(r => r.id_reserva === 302);
            expect(reserva302.estado_reserva).toBe('PENDIENTE_PAGO');
            expect(puesto3.estado).toBe('RESERVADO');

            // Verificar auditoría
            const evento = db.auditoria_seguridad.find(a => 
                a.accion === 'RESERVA_EXPIRADA_FALTA_PAGO' && a.detalle.includes('#301')
            );
            expect(evento).toBeDefined();
            expect(evento.modulo).toBe('TUPA');
        });

        test('Si el comerciante intenta registrar voucher cuando ya vencieron las 24 horas, rechaza y cancela automáticamente', async () => {
            const puesto = db.puestos.find(p => p.id_puesto === 1);
            puesto.estado = 'RESERVADO';

            // Reserva vencida hace 2 horas
            db.reservas.push({
                id_reserva: 303,
                id_comerciante: 1,
                id_puesto: 1,
                fecha_reserva: new Date(Date.now() - 26 * 3600 * 1000),
                fecha_vencimiento_24h: new Date(Date.now() - 2 * 3600 * 1000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            await expect(registrarComprobanteTupa(303, {
                numero_recibo: 'REC-TARDE-01',
                voucher_foto_url: voucherValidoBase64
            })).rejects.toThrow('24 horas de vigencia de su reserva ha expirado');

            // Se canceló y liberó el puesto
            const reserva = db.reservas.find(r => r.id_reserva === 303);
            expect(reserva.estado_reserva).toBe('CANCELADA');
            expect(puesto.estado).toBe('DISPONIBLE');
        });

        test('No altera el estado de un puesto si se encuentra BLOQUEADO por hidrante de bomberos', () => {
            const puestoBloqueado = db.puestos.find(p => p.id_puesto === 5); // MC-ART-05 BLOQUEADO
            expect(puestoBloqueado.estado).toBe('BLOQUEADO');

            db.reservas.push({
                id_reserva: 304,
                id_comerciante: 1,
                id_puesto: 5,
                fecha_reserva: new Date(Date.now() - 48 * 3600 * 1000),
                fecha_vencimiento_24h: new Date(Date.now() - 24 * 3600 * 1000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            verificarExpiracionReservas();

            // Puesto debe permanecer BLOQUEADO por seguridad
            expect(puestoBloqueado.estado).toBe('BLOQUEADO');
        });
    });

    // ========================================================================
    // CONCILIACIÓN Y FUNCIONES AUXILIARES
    // ========================================================================
    describe('3. Conciliación Municipal y Consultas de Pago', () => {

        test('Calcula correctamente el tiempo restante en formato HH:MM:SS', () => {
            const fechaFin = new Date(Date.now() + (5 * 3600 + 30 * 60 + 15) * 1000); // 5h 30m 15s
            db.reservas.push({
                id_reserva: 401,
                id_comerciante: 1,
                id_puesto: 1,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: fechaFin,
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            const tiempo = obtenerTiempoRestanteReserva(401);
            expect(tiempo.expirada).toBe(false);
            expect(tiempo.segundos_restantes).toBeGreaterThan(0);
            expect(tiempo.tiempo_formateado).toMatch(/^05:30:1[4-6]$/);
        });

        test('Concilia y aprueba el pago formalizando la adjudicación definitiva en AUTORIZADO', async () => {
            const puesto = db.puestos.find(p => p.id_puesto === 1);
            puesto.estado = 'RESERVADO';

            db.reservas.push({
                id_reserva: 402,
                id_comerciante: 1,
                id_puesto: 1,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            // Comerciante registra voucher
            const reg = await registrarComprobanteTupa(402, {
                numero_recibo: 'REC-CONCILIAR-01',
                voucher_foto_url: voucherValidoBase64
            });

            // Funcionario aprueba pago
            const conciliacion = conciliarPago(reg.pago.id_pago, {
                accion: 'APROBAR',
                id_funcionario: 2 // Funcionario ADMIN_MUNICIPAL
            });

            expect(conciliacion.ok).toBe(true);
            expect(conciliacion.pago.estado_pago).toBe('CONCILIADO');
            expect(conciliacion.reserva.estado_reserva).toBe('AUTORIZADO');
            expect(puesto.estado).toBe('AUTORIZADO');

            // Verifica listado con filtro CONCILIADO
            const conciliados = listarPagos({ estado: 'CONCILIADO' });
            expect(conciliados.length).toBeGreaterThanOrEqual(1);
        });

        test('Observa el pago permitiendo al comerciante rectificar el voucher', async () => {
            db.reservas.push({
                id_reserva: 403,
                id_comerciante: 1,
                id_puesto: 1,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            const reg = await registrarComprobanteTupa(403, {
                numero_recibo: 'REC-ILEGIBLE-01',
                voucher_foto_url: voucherValidoBase64
            });

            const observacion = conciliarPago(reg.pago.id_pago, {
                accion: 'OBSERVAR',
                motivo_observacion: 'Voucher ilegible, no se aprecia el sello de caja.'
            });

            expect(observacion.ok).toBe(true);
            expect(observacion.pago.estado_pago).toBe('OBSERVADO');
            expect(observacion.reserva.estado_reserva).toBe('PENDIENTE_PAGO');
        });

        test('Actualiza el comprobante existente si la reserva ya tenía un pago previo (rectificación)', async () => {
            db.reservas.push({
                id_reserva: 404,
                id_comerciante: 1,
                id_puesto: 1,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            // Primer registro
            await registrarComprobanteTupa(404, {
                numero_recibo: 'REC-PRIMERO-01',
                voucher_foto_url: voucherValidoBase64
            });

            // Reenvío rectificado
            const res2 = await registrarComprobanteTupa(404, {
                numero_recibo: 'REC-CORREGIDO-02',
                voucher_foto_url: voucherValidoBase64
            });

            expect(res2.pago.numero_recibo).toBe('REC-CORREGIDO-02');
            const pagosDeReserva = db.pagos_tupa.filter(p => p.id_reserva === 404);
            expect(pagosDeReserva.length).toBe(1); // No duplica registros
        });

        test('Maneja casos borde de parámetros inválidos y consultas null', async () => {
            // ID de reserva inválido
            await expect(registrarComprobanteTupa('invalido', {
                numero_recibo: 'REC-001',
                voucher_foto_url: voucherValidoBase64
            })).rejects.toThrow('Identificador de reserva inválido');

            // Reserva cancelada
            db.reservas.push({
                id_reserva: 405,
                id_comerciante: 1,
                id_puesto: 1,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'CANCELADA',
                total_potencia_w: 0
            });
            await expect(registrarComprobanteTupa(405, {
                numero_recibo: 'REC-002',
                voucher_foto_url: voucherValidoBase64
            })).rejects.toThrow('CANCELADA');

            // obtenerPagoPorReserva inválido o inexistente
            expect(obtenerPagoPorReserva('abc')).toBeNull();
            expect(obtenerPagoPorReserva(99999)).toBeNull();

            // obtenerTiempoRestanteReserva inexistente o vencido
            const tInexistente = obtenerTiempoRestanteReserva(99999);
            expect(tInexistente.expirada).toBe(true);
            expect(tInexistente.segundos_restantes).toBe(0);

            // conciliarPago con idPago inexistente o acción desconocida
            expect(() => conciliarPago(99999, { accion: 'APROBAR' })).toThrow('no encontrado');
            
            // conciliar con acción desconocida
            db.reservas.push({
                id_reserva: 404,
                id_puesto: 1,
                id_comerciante: 1,
                estado_reserva: 'PAGO_EN_REVISION'
            });
            const pagoTest = {
                id_pago: 901,
                id_reserva: 404,
                numero_recibo: 'REC-TEST-901',
                monto: 45.00,
                estado_pago: 'PENDIENTE'
            };
            db.pagos_tupa.push(pagoTest);
            expect(() => conciliarPago(901, { accion: 'ACCION_DESCONOCIDA' })).toThrow('Acción desconocida');
        });
    });
});
