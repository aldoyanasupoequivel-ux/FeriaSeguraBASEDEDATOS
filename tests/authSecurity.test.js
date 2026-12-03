// ============================================================================
// PRUEBAS DE SEGURIDAD DE AUTENTICACIÓN Y TOKENS FIRMADOS (PATCH-003)
// ============================================================================

const http = require('http');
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

describe('PATCH-003: Autenticación segura, tokens HMAC-SHA256 y cierre de sesión', () => {
    let server;
    let baseUrl;

    beforeAll(async () => {
        await new Promise((resolve) => {
            server = app.listen(0, () => {
                baseUrl = `http://127.0.0.1:${server.address().port}`;
                resolve();
            });
        });
    });

    afterAll(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        await auditoriaService.esperarSincronizacionesPendientes();
        await closePool();
    });

    test('Genera tokens firmados de 3 segmentos y rechaza tokens Base64 legados sin firma', async () => {
        const firmado = authService.generarToken({
            id_usuario: 4,
            identificador: '45871234',
            id_rol: 4
        });
        expect(firmado.split('.').length).toBe(3);
        expect(authService.verificarToken(firmado)).toMatchObject({
            id_usuario: 4,
            identificador: '45871234',
            id_rol: 4
        });

        // Token legado sin firma (vulnerable antes de PATCH-003)
        const tokenLegado = Buffer.from(JSON.stringify({
            id_usuario: 1,
            identificador: 'superadmin',
            id_rol: 1,
            exp: Date.now() + 3600000
        })).toString('base64');

        expect(authService.verificarToken(tokenLegado)).toBeNull();

        const res = await fetch(`${baseUrl}/api/acl/matriz`, {
            headers: { Authorization: `Bearer ${tokenLegado}` }
        });
        expect(res.status).toBe(401);
    });

    test('Rechaza tokens manipulados (escalamiento de privilegios) y tokens expirados', async () => {
        const tokenComerciante = authService.generarToken({
            id_usuario: 4,
            identificador: '45871234',
            id_rol: 4
        });

        // Manipular payload para intentar escalar a Superadmin (id_rol: 1) manteniendo la firma original
        const [hdr, pay, sig] = tokenComerciante.split('.');
        const payloadAlterado = Buffer.from(JSON.stringify({
            id_usuario: 1,
            identificador: 'superadmin',
            id_rol: 1,
            exp: Date.now() + 3600000
        })).toString('base64url');
        const tokenManipulado = `${hdr}.${payloadAlterado}.${sig}`;

        expect(authService.verificarToken(tokenManipulado)).toBeNull();
        const resTamper = await fetch(`${baseUrl}/api/acl/matriz`, {
            headers: { Authorization: `Bearer ${tokenManipulado}` }
        });
        expect(resTamper.status).toBe(401);

        // Token expirado
        const tokenExpirado = authService.generarToken({
            id_usuario: 1,
            identificador: 'superadmin',
            id_rol: 1,
            exp: Date.now() - 5000
        });
        expect(authService.verificarToken(tokenExpirado)).toBeNull();
        const resExp = await fetch(`${baseUrl}/api/acl/matriz`, {
            headers: { Authorization: `Bearer ${tokenExpirado}` }
        });
        expect(resExp.status).toBe(401);
    });

    test('No confía en un id_rol inflado en el token si el servidor tiene otro rol para ese usuario', async () => {
        // Usuario 4 en db.usuarios tiene id_rol = 4 (COMERCIANTE)
        const tokenRolInflado = authService.generarToken({
            id_usuario: 4,
            identificador: '45871234',
            id_rol: 1 // Intento de reclamar rol Superadmin
        });

        const res = await fetch(`${baseUrl}/api/acl/matriz`, {
            headers: { Authorization: `Bearer ${tokenRolInflado}` }
        });
        expect(res.status).toBe(403);
    });

    test('Rechaza cuentas inhabilitadas (activo: false) aunque presenten token firmado válido', async () => {
        const user4 = db.usuarios.find(u => u.id_usuario === 4);
        const origActivo = user4.activo;
        user4.activo = false;
        try {
            const token = authService.generarToken({
                id_usuario: 4,
                identificador: '45871234',
                id_rol: 4
            });
            const res = await fetch(`${baseUrl}/api/reservas/mi-credencial/pdf`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            expect(res.status).toBe(401);
        } finally {
            user4.activo = origActivo;
        }
    });

    test('Rechaza tokens enviados por query string (?token=) en descarga de credencial PDF', async () => {
        const token = authService.generarToken({
            id_usuario: 4,
            identificador: '45871234',
            id_rol: 4
        });
        const res = await fetch(`${baseUrl}/api/reservas/mi-credencial/pdf?token=${encodeURIComponent(token)}`);
        expect(res.status).toBe(401);
    });

    test('POST /api/auth/logout revoca el token e impide reutilizarlo', async () => {
        const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identificador: 'superadmin', password: 'Admin2026#' })
        });
        expect(loginRes.status).toBe(200);
        const loginData = await loginRes.json();
        const token = loginData.data.token;

        // Antes del logout puede acceder
        const okRes = await fetch(`${baseUrl}/api/acl/matriz`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        expect(okRes.status).toBe(200);

        // Logout revoca el token
        const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` }
        });
        expect(logoutRes.status).toBe(200);

        // Después del logout, el mismo token es rechazado con 401
        const afterRes = await fetch(`${baseUrl}/api/acl/matriz`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        expect(afterRes.status).toBe(401);
    });
});
