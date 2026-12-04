// ============================================================================
// PRUEBAS DE SEGURIDAD XSS, VALIDACIÓN DE ARCHIVOS Y SQL INJECTION (PATCH-006)
// ============================================================================

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { validarImagenEvidencia } = require('../src/utils/uploadValidator');
const pagoService = require('../src/services/pagoService');
const infraccionService = require('../src/services/infraccionService');
const authService = require('../src/services/authService');
const { db, reiniciarCatastro } = require('../src/db');
const auditoriaService = require('../src/services/auditoriaService');

jest.mock('../src/db/connection', () => ({
    query: jest.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
    getClient: jest.fn(),
    getPool: jest.fn(),
    closePool: jest.fn().mockResolvedValue()
}));

describe('PATCH-006: Validación de cargas de imagen, XSS y SQL Injection', () => {
    const png1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    beforeEach(() => {
        reiniciarCatastro();
        if (!db.auditoria_seguridad) db.auditoria_seguridad = [];
    });

    afterAll(async () => {
        await auditoriaService.esperarSincronizacionesPendientes();
    });

    test('uploadValidator acepta PNG válido, JPEG válido y URL HTTPS/local segura', () => {
        expect(validarImagenEvidencia(png1x1)).toBe(png1x1);
        expect(validarImagenEvidencia('/imagenes/voucher_ejemplo.jpg')).toBe('/imagenes/voucher_ejemplo.jpg');
        expect(validarImagenEvidencia('https://evidencias.munihuamanga.gob.pe/foto.webp')).toBe('https://evidencias.munihuamanga.gob.pe/foto.webp');
    });

    test('uploadValidator rechaza SVG no confiable, protocolos peligrosos, path traversal y magic bytes falsos', () => {
        const svgXss = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>';
        expect(() => validarImagenEvidencia(svgXss)).toThrow(/no permitido/i);

        expect(() => validarImagenEvidencia('javascript:alert(document.cookie)')).toThrow();
        expect(() => validarImagenEvidencia('data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==')).toThrow();
        expect(() => validarImagenEvidencia('/imagenes/../../etc/passwd.png')).toThrow();

        // Declarar image/png pero enviar bytes de texto plano ('HELLO')
        const fakePng = `data:image/png;base64,${Buffer.from('HELLO_NOT_A_PNG').toString('base64')}`;
        expect(() => validarImagenEvidencia(fakePng)).toThrow(/firma binaria/i);

        // Exceso de tamaño
        const tinyLimit = 10;
        expect(() => validarImagenEvidencia(png1x1, { maxBytes: tinyLimit })).toThrow(/tamaño máximo/i);
    });

    test('pagoService e infraccionService rechazan evidencias SVG o maliciosas', async () => {
        db.reservas.push({
            id_reserva: 8801,
            id_comerciante: 1,
            id_puesto: 1,
            estado_reserva: 'PENDIENTE_PAGO',
            fecha_vencimiento_24h: new Date(Date.now() + 3600000)
        });

        await expect(pagoService.registrarComprobanteTupa(8801, {
            numero_recibo: 'REC-XSS-01',
            voucher_foto_url: 'data:image/svg+xml;utf8,<svg><script>alert(1)</script></svg>',
            id_comerciante: 1
        })).rejects.toThrow(/no permitido/i);

        expect(() => infraccionService.registrarActaInfraccion({
            id_puesto: 1,
            id_fiscalizador: 3,
            tipo_infraccion: 'OTROS',
            observacion: 'Infracción observada con carga maliciosa',
            foto_evidencia_url: 'javascript:alert(1)'
        })).toThrow(/no permitido/i);
    });

    test('authService.login bloquea payloads de SQL Injection en identificador', async () => {
        await expect(authService.login("' OR '1'='1", 'Admin2026#')).rejects.toThrow(/no válido|inválidos/i);
        await expect(authService.login('45871234; DROP', 'Muni2026#')).rejects.toThrow(/caracteres inválidos|no válido/i);
    });

    test('public/app.js escapa caracteres XSS y bloquea URLs de imagen peligrosas', () => {
        const appCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
        const matchEsc = appCode.match(/function escaparHtmlSeguro\(str\)\s*\{[\s\S]*?\n\}/);
        const matchUrl = appCode.match(/function sanitizarUrlImagenSegura\(url\)\s*\{[\s\S]*?\n\}/);
        expect(matchEsc).not.toBeNull();
        expect(matchUrl).not.toBeNull();

        const sandbox = {};
        vm.runInNewContext(`${matchEsc[0]}\n${matchUrl[0]}`, sandbox);

        const xssPayload = `<img src=x onerror="alert('xss')"> &`;
        const escaped = sandbox.escaparHtmlSeguro(xssPayload);
        expect(escaped).not.toContain('<');
        expect(escaped).not.toContain('>');
        expect(escaped).not.toContain('"');
        expect(escaped).not.toContain("'");
        expect(escaped).toContain('&lt;img');
        expect(escaped).toContain('&amp;');

        expect(sandbox.sanitizarUrlImagenSegura('javascript:alert(1)')).toBe('');
        expect(sandbox.sanitizarUrlImagenSegura('data:image/svg+xml;base64,PHN2Zz4=')).toBe('');
        expect(sandbox.sanitizarUrlImagenSegura(png1x1)).toBe(png1x1);
    });
});
