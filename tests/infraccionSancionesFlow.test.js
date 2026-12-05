// ============================================================================
// PRUEBAS INTEGRALES DE MULTAS, PAGO DE INFRACCIONES, ANULACIÓN Y AUDITORÍA
// ============================================================================

const app = require('../server');
const { db, reiniciarCatastro } = require('../src/db');
const authService = require('../src/services/authService');
const catastroService = require('../src/services/catastroService');
const auditoriaService = require('../src/services/auditoriaService');
const { closePool } = require('../src/db/connection');

jest.mock('../src/db/connection', () => {
    const actual = jest.requireActual('../src/db/connection');
    return {
        ...actual,
        query: jest.fn().mockRejectedValue(new Error('Mock PG offline')),
        closePool: jest.fn().mockResolvedValue()
    };
});

describe('Flujo completo de sanciones económicas, bloqueo entre ferias, pago, validación y anulación', () => {
    let server;
    let baseUrl;
    let tokSuper;
    let tokAdmin;
    let tokFisc;
    let tokCom;
    const png1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    beforeAll(async () => {
        reiniciarCatastro();
        await new Promise((resolve) => {
            server = app.listen(0, () => {
                baseUrl = `http://127.0.0.1:${server.address().port}`;
                resolve();
            });
        });
        tokSuper = authService.generarToken({ id_usuario: 1, identificador: 'superadmin', id_rol: 1 });
        tokAdmin = authService.generarToken({ id_usuario: 2, identificador: 'ADM-2026-01', id_rol: 2 });
        tokFisc = authService.generarToken({ id_usuario: 3, identificador: 'FIS-2026-05', id_rol: 3 });
        tokCom = authService.generarToken({ id_usuario: 4, identificador: '45871234', id_rol: 4, id_comerciante: 1 });
    });

    afterAll(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        await catastroService.esperarSincronizacionesPendientes();
        await auditoriaService.esperarSincronizacionesPendientes();
        await closePool();
    });

    test('Fiscalizador emite multa -> bloquea nueva feria -> comerciante paga -> admin valida -> superadmin anula y audita', async () => {
        // Preparar 2 ferias distintas
        const feria1 = catastroService.crearFeria({
            nombre: 'Feria Uno',
            ordenanza_municipal: 'OM-100-2026',
            fecha_inicio: '2026-11-01',
            fecha_fin: '2026-11-10'
        });
        const sec1 = db.sectores.find(s => s.id_feria === feria1.id_feria);
        const p1 = catastroService.crearPuesto({ id_sector: sec1.id_sector, codigo_puesto: 'F1-P01', precio_tupa: 45 });

        const feria2 = catastroService.crearFeria({
            nombre: 'Feria Dos',
            ordenanza_municipal: 'OM-200-2026',
            fecha_inicio: '2026-12-01',
            fecha_fin: '2026-12-10'
        });
        const sec2 = db.sectores.find(s => s.id_feria === feria2.id_feria);
        const p2 = catastroService.crearPuesto({ id_sector: sec2.id_sector, codigo_puesto: 'F2-P01', precio_tupa: 45 });

        // Vincular reserva histórica del comerciante 1 en p1
        db.reservas.push({
            id_reserva: 5501,
            id_comerciante: 1,
            id_puesto: p1.id_puesto,
            estado_reserva: 'AUTORIZADO',
            fecha_reserva: new Date()
        });

        // 1. Fiscalizador emite acta con monto_multa = 180.00
        const resActa = await fetch(`${baseUrl}/api/infracciones/actas`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokFisc}` },
            body: JSON.stringify({
                id_puesto: p1.id_puesto,
                tipo_infraccion: 'OTROS',
                observacion: 'Incumplimiento constatado en Feria Uno',
                monto_multa: 180
            })
        });
        expect(resActa.status).toBe(201);
        const actaJson = await resActa.json();
        const acta = actaJson.data;
        expect(acta.monto_multa).toBe(180);
        expect(acta.estado_sancion).toBe('PENDIENTE_PAGO');
        expect(acta.fiscalizador_nombre).toBeTruthy();

        // 2. Simular que terminó Feria Uno (reserva anterior cerrada) y comerciante intenta postular a Feria Dos
        const rPrev = db.reservas.find(r => r.id_reserva === 5501);
        rPrev.estado_reserva = 'FINALIZADA';

        const resBloq = await fetch(`${baseUrl}/api/reservas`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokCom}` },
            body: JSON.stringify({ id_puesto: p2.id_puesto })
        });
        expect(resBloq.status).toBe(403);
        const bloqJson = await resBloq.json();
        expect(bloqJson.codigo).toBe('SANCION_PENDIENTE_PAGO');

        // 3. Comerciante paga su infracción con voucher
        const resPago = await fetch(`${baseUrl}/api/infracciones/actas/${acta.id_acta}/pagar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokCom}` },
            body: JSON.stringify({
                numero_recibo: 'YAPE-MULTA-9001',
                medio_pago: 'YAPE',
                voucher_foto_url: png1x1
            })
        });
        expect(resPago.status).toBe(201);
        expect((await resPago.json()).data.estado_sancion).toBe('PAGO_EN_REVISION');

        // 4. Comerciante no puede aprobar su propio pago ni anular el acta (403)
        expect((await fetch(`${baseUrl}/api/infracciones/actas/${acta.id_acta}/conciliar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokCom}` },
            body: JSON.stringify({ accion: 'APROBAR' })
        })).status).toBe(403);

        expect((await fetch(`${baseUrl}/api/infracciones/actas/${acta.id_acta}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${tokCom}` }
        })).status).toBe(403);

        // 5. Admin Municipal aprueba el pago de la multa -> pasa a PAGADA
        const resAprobar = await fetch(`${baseUrl}/api/infracciones/actas/${acta.id_acta}/conciliar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokAdmin}` },
            body: JSON.stringify({ accion: 'APROBAR' })
        });
        expect(resAprobar.status).toBe(200);
        expect((await resAprobar.json()).data.estado_sancion).toBe('PAGADA');

        // 6. Emitir segunda acta y que Superadmin la quite/anule, verificando auditoría completa
        rPrev.estado_reserva = 'AUTORIZADO';
        const resActa2 = await fetch(`${baseUrl}/api/infracciones/actas`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokFisc}` },
            body: JSON.stringify({
                id_puesto: p1.id_puesto,
                tipo_infraccion: 'OTROS',
                observacion: 'Segunda acta de prueba para anulacion',
                monto_multa: 90
            })
        });
        const acta2 = (await resActa2.json()).data;

        const resAnular = await fetch(`${baseUrl}/api/infracciones/actas/${acta2.id_acta}`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokSuper}` },
            body: JSON.stringify({ motivo: 'Error material en campo' })
        });
        expect(resAnular.status).toBe(200);
        expect((await resAnular.json()).data.estado_sancion).toBe('ANULADA');

        // Superadmin consulta auditoría integral con nombre, usuario, fecha_hora e IP
        const resAud = await fetch(`${baseUrl}/api/auditoria?modulo=FISCALIZACION`, {
            headers: { Authorization: `Bearer ${tokSuper}` }
        });
        expect(resAud.status).toBe(200);
        const audJson = await resAud.json();
        const evAnul = audJson.data.find(e => e.accion === 'ACTA_INFRACCION_ANULADA');
        expect(evAnul).toBeDefined();
        expect(evAnul.nombre_responsable).toBeTruthy();
        expect(evAnul.ip_origen).toBeTruthy();
        expect(evAnul.fecha_hora).toBeTruthy();
    });
});
