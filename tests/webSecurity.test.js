// ============================================================================
// PRUEBAS DE SEGURIDAD WEB, RATE LIMITING, CORS, CSP Y DISPONIBILIDAD (PATCH-005)
// ============================================================================

const app = require('../server');
const authService = require('../src/services/authService');
const auditoriaService = require('../src/services/auditoriaService');
const { closePool } = require('../src/db/connection');
const { crearRateLimiter } = require('../src/middleware/securityMiddleware');

jest.mock('../src/db/connection', () => {
    const actual = jest.requireActual('../src/db/connection');
    return {
        ...actual,
        query: jest.fn().mockRejectedValue(new Error('Unit test mock PG offline')),
        closePool: jest.fn().mockResolvedValue()
    };
});

describe('PATCH-005: Cabeceras de seguridad, CORS, límites de carga, códigos HTTP y rate limiting', () => {
    let server;
    let baseUrl;
    let tokenComerciante;

    beforeAll(async () => {
        await new Promise((resolve) => {
            server = app.listen(0, () => {
                baseUrl = `http://127.0.0.1:${server.address().port}`;
                resolve();
            });
        });

        tokenComerciante = authService.generarToken({
            id_usuario: 4,
            identificador: '45871234',
            id_rol: 4,
            id_comerciante: 1
        });
    });

    afterAll(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        await auditoriaService.esperarSincronizacionesPendientes();
        await closePool();
    });

    test('Incluye cabeceras de seguridad HTTP y CSP compatible con mapas y recursos legítimos', async () => {
        const res = await fetch(`${baseUrl}/api/salud`);
        expect(res.status).toBe(200);
        expect(res.headers.get('x-powered-by')).toBeNull();
        expect(res.headers.get('x-content-type-options')).toBe('nosniff');
        expect(res.headers.get('x-frame-options')).toBe('DENY');
        expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');

        const csp = res.headers.get('content-security-policy');
        expect(csp).toContain("default-src 'self'");
        expect(csp).toContain('https://unpkg.com');
        expect(csp).toContain('https://*.tile.openstreetmap.org');
        expect(csp).toContain("frame-ancestors 'none'");
    });

    test('CORS permite orígenes autorizados y rechaza orígenes externos no autorizados', async () => {
        const resOk = await fetch(`${baseUrl}/api/salud`, {
            headers: { Origin: 'http://localhost:3000' }
        });
        expect(resOk.status).toBe(200);
        expect(resOk.headers.get('access-control-allow-origin')).toBe('http://localhost:3000');

        const resBad = await fetch(`${baseUrl}/api/salud`, {
            headers: { Origin: 'https://sitio-malicioso.example' }
        });
        expect(resBad.status).toBe(403);
    });

    test('Rechaza payloads JSON mayores a 1 MB en rutas estándar (HTTP 413) y JSON malformado (HTTP 400)', async () => {
        const payloadGrande = JSON.stringify({ identificador: '45871234', basura: 'A'.repeat(1200 * 1024) });
        const resLarge = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payloadGrande
        });
        expect(resLarge.status).toBe(413);

        const resMalformed = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{ "identificador": '
        });
        expect(resMalformed.status).toBe(400);
    });

    test('Mapea correctamente HTTP 404 cuando se intenta reservar un puesto inexistente', async () => {
        const res = await fetch(`${baseUrl}/api/reservas`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${tokenComerciante}`
            },
            body: JSON.stringify({ id_puesto: 987654321 })
        });
        expect(res.status).toBe(404);
        const data = await res.json();
        expect(data.codigo).toBe('RECURSO_NO_ENCONTRADO');
    });

    test('Rate limiter unitario bloquea ráfagas con HTTP 429 y Retry-After', () => {
        const limiter = crearRateLimiter({ windowMs: 60000, max: 3, keyPrefix: 'test-rl' });
        const mockRes = () => {
            const headers = {};
            return {
                statusCode: 200,
                body: null,
                setHeader(k, v) { headers[k] = v; },
                getHeader(k) { return headers[k]; },
                status(c) { this.statusCode = c; return this; },
                json(b) { this.body = b; return this; }
            };
        };

        for (let i = 0; i < 3; i++) {
            const next = jest.fn();
            limiter({ ip: '127.0.0.1' }, mockRes(), next);
            expect(next).toHaveBeenCalled();
        }

        const blockedRes = mockRes();
        const blockedNext = jest.fn();
        limiter({ ip: '127.0.0.1' }, blockedRes, blockedNext);
        expect(blockedNext).not.toHaveBeenCalled();
        expect(blockedRes.statusCode).toBe(429);
        expect(blockedRes.getHeader('Retry-After')).toBeDefined();
    });

    test('Prueba controlada de carga en localhost sobre /api/auth/login activa HTTP 429 tras superar el umbral', async () => {
        let count429 = 0;
        let countTotal = 0;

        for (let i = 0; i < 28; i++) {
            const res = await fetch(`${baseUrl}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ identificador: '45871234', password: 'ClaveIncorrecta' })
            });
            countTotal += 1;
            if (res.status === 429) {
                count429 += 1;
            }
        }

        expect(countTotal).toBe(28);
        expect(count429).toBeGreaterThanOrEqual(2);
    });
});
