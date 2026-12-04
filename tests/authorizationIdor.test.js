// ============================================================================
// PRUEBAS DE AUTORIZACIÓN, MATRIZ ACL Y PREVENCIÓN DE IDOR (PATCH-004)
// ============================================================================

const app = require('../server');
const { db } = require('../src/db');
const authService = require('../src/services/authService');
const auditoriaService = require('../src/services/auditoriaService');
const { closePool } = require('../src/db/connection');

jest.mock('../src/db/connection', () => {
    const actual = jest.requireActual('../src/db/connection');
    return {
        ...actual,
        query: jest.fn().mockRejectedValue(new Error('Unit test mock PG offline')),
        closePool: jest.fn().mockResolvedValue()
    };
});

describe('PATCH-004: Protección de rutas, mínimo privilegio y prevención de IDOR', () => {
    let server;
    let baseUrl;
    let tokenSuperadmin;
    let tokenAdmin;
    let tokenFiscalizador;
    let tokenComerciante1;
    let tokenComerciante2;

    beforeAll(async () => {
        if (!db.usuarios.some(u => u.id_usuario === 9901)) {
            db.usuarios.push({
                id_usuario: 9901,
                identificador: '99887766',
                tipo_identificador: 'DNI_CIUDADANO',
                nombres: 'Segundo',
                apellidos: 'Comerciante',
                id_rol: 4,
                activo: true
            });
        }
        if (!db.comerciantes.some(c => c.id_comerciante === 9901)) {
            db.comerciantes.push({
                id_comerciante: 9901,
                id_usuario: 9901,
                dni: '99887766',
                nombres: 'Segundo',
                apellidos: 'Comerciante',
                giro_comercial: 'TEXTILES'
            });
        }
        if (!db.puestos.some(p => p.id_puesto === 9901)) {
            db.puestos.push({
                id_puesto: 9901,
                id_sector: 1,
                codigo_puesto: 'IDOR-P01',
                ancho_m: 2,
                largo_m: 2,
                area_m2: 4,
                precio_tupa: 45,
                estado: 'OCUPADO'
            });
        }
        if (!db.reservas.some(r => r.id_reserva === 9901)) {
            db.reservas.push({
                id_reserva: 9901,
                id_comerciante: 1,
                id_puesto: 9901,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'AUTORIZADO',
                nro_operacion_tupa: 'OP-IDOR-9901'
            });
        }

        await new Promise((resolve) => {
            server = app.listen(0, () => {
                baseUrl = `http://127.0.0.1:${server.address().port}`;
                resolve();
            });
        });

        tokenSuperadmin = authService.generarToken({ id_usuario: 1, identificador: 'superadmin', id_rol: 1 });
        tokenAdmin = authService.generarToken({ id_usuario: 2, identificador: 'ADM-2026-01', id_rol: 2 });
        tokenFiscalizador = authService.generarToken({ id_usuario: 3, identificador: 'FIS-2026-05', id_rol: 3 });
        tokenComerciante1 = authService.generarToken({ id_usuario: 4, identificador: '45871234', id_rol: 4, id_comerciante: 1 });
        tokenComerciante2 = authService.generarToken({ id_usuario: 9901, identificador: '99887766', id_rol: 4, id_comerciante: 9901 });
    });

    afterAll(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        await auditoriaService.esperarSincronizacionesPendientes();
        await closePool();
    });

    test('GET /api/reservas/:id/credencial.pdf: 401 sin token, 403 IDOR otro comerciante, 404 inexistente, 200 titular/admin', async () => {
        const resUnauth = await fetch(`${baseUrl}/api/reservas/9901/credencial.pdf`);
        expect(resUnauth.status).toBe(401);

        const resIdor = await fetch(`${baseUrl}/api/reservas/9901/credencial.pdf`, {
            headers: { Authorization: `Bearer ${tokenComerciante2}` }
        });
        expect(resIdor.status).toBe(403);

        const resNotFound = await fetch(`${baseUrl}/api/reservas/999999/credencial.pdf`, {
            headers: { Authorization: `Bearer ${tokenComerciante1}` }
        });
        expect(resNotFound.status).toBe(404);

        const resOwner = await fetch(`${baseUrl}/api/reservas/9901/credencial.pdf`, {
            headers: { Authorization: `Bearer ${tokenComerciante1}` }
        });
        expect(resOwner.status).toBe(200);
        expect(resOwner.headers.get('content-type')).toContain('application/pdf');

        const resAdmin = await fetch(`${baseUrl}/api/reservas/9901/credencial.pdf`, {
            headers: { Authorization: `Bearer ${tokenAdmin}` }
        });
        expect(resAdmin.status).toBe(200);
    });

    test('POST /api/electricidad/declarar: 401 sin token, 403 IDOR otro comerciante, 404 inexistente, 200 titular', async () => {
        const payload = { id_reserva: 9901, artefactos: [{ id_artefacto: 1, cantidad: 1 }] };

        const resUnauth = await fetch(`${baseUrl}/api/electricidad/declarar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        expect(resUnauth.status).toBe(401);

        const resIdor = await fetch(`${baseUrl}/api/electricidad/declarar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenComerciante2}` },
            body: JSON.stringify(payload)
        });
        expect(resIdor.status).toBe(403);

        const resNotFound = await fetch(`${baseUrl}/api/electricidad/declarar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenComerciante1}` },
            body: JSON.stringify({ id_reserva: 999999, artefactos: [] })
        });
        expect(resNotFound.status).toBe(404);

        const resOwner = await fetch(`${baseUrl}/api/electricidad/declarar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenComerciante1}` },
            body: JSON.stringify(payload)
        });
        expect(resOwner.status).toBe(200);
    });

    test('POST /api/acl/probar-permiso: 401 sin token, 403 para roles no autorizados, 200 para Superadmin', async () => {
        const body = JSON.stringify({ id_rol: 4, clave_permiso: 'PUESTO_POSTULAR' });

        expect((await fetch(`${baseUrl}/api/acl/probar-permiso`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body
        })).status).toBe(401);

        for (const tok of [tokenComerciante1, tokenFiscalizador, tokenAdmin]) {
            const res = await fetch(`${baseUrl}/api/acl/probar-permiso`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
                body
            });
            expect(res.status).toBe(403);
        }

        const resSuper = await fetch(`${baseUrl}/api/acl/probar-permiso`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSuperadmin}` },
            body
        });
        expect(resSuper.status).toBe(200);
    });

    test('POST /api/pagos/verificar-expiracion: 401 sin token, 403 comerciante/fiscalizador, 200 admin', async () => {
        expect((await fetch(`${baseUrl}/api/pagos/verificar-expiracion`, { method: 'POST' })).status).toBe(401);

        for (const tok of [tokenComerciante1, tokenFiscalizador]) {
            const res = await fetch(`${baseUrl}/api/pagos/verificar-expiracion`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${tok}` }
            });
            expect(res.status).toBe(403);
        }

        const resAdmin = await fetch(`${baseUrl}/api/pagos/verificar-expiracion`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${tokenAdmin}` }
        });
        expect(resAdmin.status).toBe(200);
    });

    test('POST /api/pagos/voucher: 403 IDOR sobre reserva ajena y 404 en reserva inexistente', async () => {
        const resIdor = await fetch(`${baseUrl}/api/pagos/voucher`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenComerciante2}` },
            body: JSON.stringify({ id_reserva: 9901, numero_recibo: 'REC-001' })
        });
        expect(resIdor.status).toBe(403);

        const resNotFound = await fetch(`${baseUrl}/api/pagos/voucher`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenComerciante1}` },
            body: JSON.stringify({ id_reserva: 999999, numero_recibo: 'REC-001' })
        });
        expect(resNotFound.status).toBe(404);
    });
});
