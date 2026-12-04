/**
 * ============================================================================
 * PRUEBAS DE INTEGRACIÓN HTTP - HISTORIA DE USUARIO FSAH-11
 * "Módulo móvil de fiscalización en campo con lector QR"
 * Responsable: Jhover Erickson Vasquez Quispe
 *
 * Endpoints evaluados:
 * - POST /api/fiscalizacion/verificar-qr (Protegido con QR_ESCANEAR_MOVIL)
 * - GET  /api/fiscalizacion/historial     (Protegido con QR_ESCANEAR_MOVIL)
 * ============================================================================
 */

const app = require('../../server');
const authService = require('../../src/services/authService');
const credencialService = require('../../src/services/credencialService');
const fiscalizacionService = require('../../src/services/fiscalizacionService');
const auditoriaService = require('../../src/services/auditoriaService');
const { closePool } = require('../../src/db/connection');
const { db, reiniciarCatastro } = require('../../src/db');

describe('Integración HTTP - Módulo de Fiscalización Móvil QR (FSAH-11)', () => {

    let server;
    let baseUrl;
    let tokenFiscalizador;
    let tokenComerciante;

    const datosReservaAutorizada = {
        id_reserva: 101,
        dni: '45871234',
        titular: 'Rosa Gutiérrez Prado',
        codigo_puesto: 'MC-ART-01',
        giro_comercial: 'ARTESANIAS',
        feria: 'Feria Navideña Huamanga 2026',
        ordenanza: 'OM-045-2026-MPH',
        ubicacion_calle: 'Av. Mariscal Cáceres cuadra 8',
        fecha_inicio: '2026-12-01',
        fecha_fin: '2026-12-31',
        estado: 'AUTORIZADO'
    };

    beforeAll(async () => {
        reiniciarCatastro();

        // Sembrar reserva autorizada oficial para pruebas de integracion HTTP
        db.reservas.push({
            id_reserva: 101,
            id_comerciante: 1,
            id_puesto: 1,
            fecha_reserva: new Date('2026-11-20T10:00:00Z'),
            fecha_vencimiento_24h: new Date('2026-12-31T23:59:59Z'),
            estado_reserva: 'AUTORIZADO',
            total_potencia_w: 55
        });

        await new Promise((resolve) => {
            server = app.listen(0, () => {
                const port = server.address().port;
                baseUrl = `http://127.0.0.1:${port}`;
                resolve();
            });
        });

        // Token para Fiscalizador Municipal (id_rol: 3, permiso QR_ESCANEAR_MOVIL activo)
        tokenFiscalizador = authService.generarToken({
            id_usuario: 3,
            identificador: 'FIS-2026-05',
            id_rol: 3,
            rol: 'FISCALIZADOR'
        });

        // Token para Comerciante (id_rol: 4, NO cuenta con QR_ESCANEAR_MOVIL)
        tokenComerciante = authService.generarToken({
            id_usuario: 4,
            identificador: '45871234',
            id_rol: 4,
            rol: 'COMERCIANTE'
        });
    });

    afterAll(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        await auditoriaService.esperarSincronizacionesPendientes();
        await closePool();
    });

    // ========================================================================
    // CONTROL DE ACCESO (ACL Y AUTENTICACIÓN)
    // ========================================================================
    describe('Control de Acceso y Permisos ACL', () => {

        test('Rechaza con HTTP 401 si no se envía token de autenticación', async () => {
            const res = await fetch(`${baseUrl}/api/fiscalizacion/verificar-qr`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ qr_string: 'test' })
            });

            expect(res.status).toBe(401);
            const data = await res.json();
            expect(data.error).toBe('No autorizado');
        });

        test('Rechaza con HTTP 403 si el rol no tiene el permiso QR_ESCANEAR_MOVIL (ej: COMERCIANTE)', async () => {
            const res = await fetch(`${baseUrl}/api/fiscalizacion/verificar-qr`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${tokenComerciante}`
                },
                body: JSON.stringify({ qr_string: 'test' })
            });

            expect(res.status).toBe(403);
            const data = await res.json();
            expect(data.permiso_requerido).toBe('QR_ESCANEAR_MOVIL');
        });
    });

    // ========================================================================
    // CRITERIO 1: COMERCIANTE CONFORME (CA 1)
    // ========================================================================
    describe('Criterio 1: Inspección de Comerciante Conforme', () => {

        test('Dado un QR firmado auténtico y reserva AUTORIZADA, retorna 200 con datos completos del puesto y artefactos', async () => {
            const qrFirmado = credencialService.firmarPayloadQR(datosReservaAutorizada);

            const res = await fetch(`${baseUrl}/api/fiscalizacion/verificar-qr`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${tokenFiscalizador}`
                },
                body: JSON.stringify({ qr_string: JSON.stringify(qrFirmado) })
            });

            expect(res.status).toBe(200);
            const data = await res.json();

            expect(data.ok).toBe(true);
            expect(data.valido).toBe(true);
            expect(data.autorizado).toBe(true);
            expect(data.estado).toBe('AUTORIZADO');
            expect(data.datos).toBeDefined();

            // Validación de titular y puesto
            expect(data.datos.comerciante.dni).toBe('45871234');
            expect(data.datos.comerciante.titular).toBe('Rosa Gutiérrez Prado');
            expect(data.datos.comerciante.giro_comercial).toContain('Artesanías');
            expect(data.datos.puesto.codigo_puesto).toBe('MC-ART-01');

            // Validación de artefactos eléctricos declarados
            expect(Array.isArray(data.datos.artefactos_electricos)).toBe(true);
            expect(data.datos.total_potencia_w).toBeGreaterThan(0);
        });
    });

    // ========================================================================
    // CRITERIO 2: CÓDIGO QR FALSO O ADULTERADO (CA 2)
    // ========================================================================
    describe('Criterio 2: Inspección de QR Falso o Adulterado', () => {

        test('Dado un QR con firma adulterada, retorna 200 con no autorizado y mensaje exacto', async () => {
            const qrFirmado = credencialService.firmarPayloadQR(datosReservaAutorizada);
            const qrAdulterado = {
                ...qrFirmado,
                firma_digital: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
            };

            const res = await fetch(`${baseUrl}/api/fiscalizacion/verificar-qr`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${tokenFiscalizador}`
                },
                body: JSON.stringify({ qr_string: JSON.stringify(qrAdulterado) })
            });

            expect(res.status).toBe(200);
            const data = await res.json();

            expect(data.ok).toBe(true);
            expect(data.valido).toBe(false);
            expect(data.autorizado).toBe(false);
            expect(data.mensaje).toBe(fiscalizacionService.MENSAJE_NO_AUTORIZADO);
            expect(data.datos).toBeUndefined(); // Sin fuga de información
        });

        test('Dado un QR con postulación inexistente, retorna el mensaje exacto', async () => {
            const qrInexistente = credencialService.firmarPayloadQR({
                ...datosReservaAutorizada,
                id_reserva: 99988
            });

            const res = await fetch(`${baseUrl}/api/fiscalizacion/verificar-qr`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${tokenFiscalizador}`
                },
                body: JSON.stringify({ qr_string: JSON.stringify(qrInexistente) })
            });

            const data = await res.json();
            expect(data.ok).toBe(true);
            expect(data.autorizado).toBe(false);
            expect(data.mensaje).toBe(fiscalizacionService.MENSAJE_NO_AUTORIZADO);
        });

        test('Dado un QR con postulación no pagada (PENDIENTE_PAGO), retorna no autorizado con mensaje exacto', async () => {
            db.reservas.push({
                id_reserva: 888,
                id_comerciante: 3,
                id_puesto: 2,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            const qrSinPago = credencialService.firmarPayloadQR({
                id_reserva: 888,
                dni: '41239876',
                titular: 'Cerámica Tradicional',
                codigo_puesto: 'MC-ART-02',
                giro_comercial: 'CERAMICA',
                feria: 'Feria Navideña Huamanga 2026',
                ordenanza: 'OM-045-2026-MPH',
                estado: 'AUTORIZADO'
            });

            const res = await fetch(`${baseUrl}/api/fiscalizacion/verificar-qr`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${tokenFiscalizador}`
                },
                body: JSON.stringify({ qr_string: JSON.stringify(qrSinPago) })
            });

            const data = await res.json();
            expect(data.ok).toBe(true);
            expect(data.autorizado).toBe(false);
            expect(data.mensaje).toBe(fiscalizacionService.MENSAJE_NO_AUTORIZADO);
        });
    });

    // ========================================================================
    // BITÁCORA DE FISCALIZACIÓN
    // ========================================================================
    describe('Bitácora de Fiscalización en Campo', () => {

        test('Permite al fiscalizador consultar su historial de intervenciones', async () => {
            const res = await fetch(`${baseUrl}/api/fiscalizacion/historial`, {
                headers: { 'Authorization': `Bearer ${tokenFiscalizador}` }
            });

            expect(res.status).toBe(200);
            const data = await res.json();
            expect(data.ok).toBe(true);
            expect(Array.isArray(data.data)).toBe(true);
        });
    });
});
