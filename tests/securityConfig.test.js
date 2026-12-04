// ============================================================================
// PRUEBAS UNITARIAS DE GESTIÓN SEGURA DE SECRETOS (PATCH-010)
// ============================================================================

const crypto = require('crypto');
const securityConfig = require('../src/config/securityConfig');
const credencialService = require('../src/services/credencialService');

describe('PATCH-010: Gestión segura de secretos y configuración de entorno', () => {
    const origEnv = { ...process.env };

    afterEach(() => {
        process.env = { ...origEnv };
    });

    test('En desarrollo/pruebas genera secretos efímeros distintos sin hardcodear claves fijas', () => {
        delete process.env.AUTH_TOKEN_SECRET;
        delete process.env.QR_HMAC_SECRET;
        process.env.NODE_ENV = 'test';

        const authSecret = securityConfig.getAuthTokenSecret();
        const qrSecret = securityConfig.getQrHmacSecret();

        expect(typeof authSecret).toBe('string');
        expect(authSecret.length).toBeGreaterThanOrEqual(64);
        expect(typeof qrSecret).toBe('string');
        expect(qrSecret.length).toBeGreaterThanOrEqual(64);
        expect(authSecret).not.toBe(qrSecret);
        expect(qrSecret).not.toBe('MPH_HUAMANGA_FERIA_SEGURA_2026_SECRET_KEY');
    });

    test('En producción rechaza secretos faltantes, débiles o por defecto', () => {
        process.env.NODE_ENV = 'production';
        delete process.env.AUTH_TOKEN_SECRET;
        delete process.env.QR_HMAC_SECRET;

        expect(() => securityConfig.getAuthTokenSecret()).toThrow(/AUTH_TOKEN_SECRET/);
        expect(() => securityConfig.getQrHmacSecret()).toThrow(/QR_HMAC_SECRET/);

        process.env.AUTH_TOKEN_SECRET = 'secret';
        process.env.QR_HMAC_SECRET = 'MPH_HUAMANGA_FERIA_SEGURA_2026_SECRET_KEY';

        expect(() => securityConfig.getAuthTokenSecret()).toThrow(/AUTH_TOKEN_SECRET/);
        expect(() => securityConfig.getQrHmacSecret()).toThrow(/QR_HMAC_SECRET/);
    });

    test('En producción rechaza usar el mismo secreto para AUTH_TOKEN_SECRET y QR_HMAC_SECRET', () => {
        process.env.NODE_ENV = 'production';
        const compartido = crypto.randomBytes(32).toString('hex');
        process.env.AUTH_TOKEN_SECRET = compartido;
        process.env.QR_HMAC_SECRET = compartido;

        expect(() => securityConfig.validateSecurityConfig()).toThrow(/claves distintas/);
    });

    test('En producción valida correctamente secretos fuertes y separados, y deshabilita contraseñas semilla en texto plano', () => {
        process.env.NODE_ENV = 'production';
        process.env.AUTH_TOKEN_SECRET = crypto.randomBytes(32).toString('hex');
        process.env.QR_HMAC_SECRET = crypto.randomBytes(32).toString('hex');

        const status = securityConfig.validateSecurityConfig();
        expect(status.valid).toBe(true);
        expect(status.mode).toBe('production');
        expect(status.demoSeedPlaintextAllowed).toBe(false);
    });

    test('credencialService firma y verifica QR usando el secreto configurado sin clave hardcodeada', () => {
        process.env.NODE_ENV = 'test';
        process.env.QR_HMAC_SECRET = crypto.randomBytes(32).toString('hex');

        const firmado = credencialService.firmarPayloadQR({
            id_reserva: 10,
            dni: '45871234',
            titular: 'Ana Quispe',
            codigo_puesto: 'A-01',
            giro_comercial: 'ARTESANIA',
            feria: 'Feria Test',
            ordenanza: 'ORD-2026'
        });

        expect(credencialService.verificarFirmaQR(firmado)).toBe(true);

        // Si rota QR_HMAC_SECRET, una firma anterior deja de ser válida
        process.env.QR_HMAC_SECRET = crypto.randomBytes(32).toString('hex');
        expect(credencialService.verificarFirmaQR(firmado)).toBe(false);
    });
});
