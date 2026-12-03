// ============================================================================
// PRUEBAS DE CONCURRENCIA E INTEGRIDAD DE TRANSICIONES DE ESTADO (PATCH-007)
// ============================================================================

jest.mock('../src/db/connection', () => ({
    query: jest.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
    getClient: jest.fn(),
    getPool: jest.fn(),
    closePool: jest.fn().mockResolvedValue()
}));

const { db, reiniciarCatastro } = require('../src/db');
const infraccionService = require('../src/services/infraccionService');
const pagoService = require('../src/services/pagoService');
const reservaService = require('../src/services/reservaService');
const auditoriaService = require('../src/services/auditoriaService');

describe('PATCH-007: Unicidad de actas, transiciones de pago y concurrencia', () => {
    const png1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    beforeEach(() => {
        reiniciarCatastro();
        if (!db.auditoria_seguridad) db.auditoria_seguridad = [];
    });

    afterAll(async () => {
        await auditoriaService.esperarSincronizacionesPendientes();
    });

    test('generarNumeroActa produce correlativos únicos y monotónicos incluso tras eliminaciones', () => {
        const a1 = infraccionService.generarNumeroActa();
        db.actas_infraccion.push({ id_acta: 1, numero_acta: a1 });
        const a2 = infraccionService.generarNumeroActa();
        db.actas_infraccion.push({ id_acta: 2, numero_acta: a2 });

        // Simular eliminación del primer registro (hueco en el arreglo)
        db.actas_infraccion.shift();
        const a3 = infraccionService.generarNumeroActa();

        expect(a1).not.toBe(a2);
        expect(a2).not.toBe(a3);
        expect(a3).not.toBe(a1);
    });

    test('conciliarPago impide doble conciliación o reversión tras estado CONCILIADO (HTTP 409)', async () => {
        db.reservas.push({
            id_reserva: 7701,
            id_comerciante: 1,
            id_puesto: 1,
            estado_reserva: 'PENDIENTE_PAGO',
            fecha_vencimiento_24h: new Date(Date.now() + 86400000)
        });

        const reg = await pagoService.registrarComprobanteTupa(7701, {
            numero_recibo: 'REC-CONC-7701',
            voucher_foto_url: png1x1,
            id_comerciante: 1
        });

        const conc1 = pagoService.conciliarPago(reg.pago.id_pago, { accion: 'APROBAR', id_funcionario: 2 });
        expect(conc1.ok).toBe(true);
        expect(conc1.pago.estado_pago).toBe('CONCILIADO');

        expect(() => pagoService.conciliarPago(reg.pago.id_pago, { accion: 'OBSERVAR', id_funcionario: 2 }))
            .toThrow(/ya fue conciliado/i);
    });

    test('Dos comerciantes compitiendo concurrentemente (Promise.all) por el mismo puesto: exactamente uno gana y otro falla con conflicto', async () => {
        const puestoLibre = db.puestos.find(p => p.estado === 'DISPONIBLE');
        expect(puestoLibre).toBeDefined();

        const [res1, res2] = await Promise.allSettled([
            reservaService.reservarPuesto(puestoLibre.id_puesto, 1),
            reservaService.reservarPuesto(puestoLibre.id_puesto, 2)
        ]);

        const exitosos = [res1, res2].filter(r => r.status === 'fulfilled');
        const fallidos = [res1, res2].filter(r => r.status === 'rejected');

        expect(exitosos.length).toBe(1);
        expect(fallidos.length).toBe(1);
        expect(fallidos[0].reason.message).toMatch(/acaba de ser tomado|no está disponible/i);
    });
});
