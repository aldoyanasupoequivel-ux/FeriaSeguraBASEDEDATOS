// ============================================================================
// PRUEBAS DE INTEGRACIÓN HTTP: HISTORIA FSAH-10
// Emisión de Ficha Municipal oficial con Código QR firmado en PDF
// Criterio 1: Descarga de documento PDF oficial si está AUTORIZADO
// Criterio 2: Denegación formal con mensaje exacto si no está AUTORIZADO
// ============================================================================

const app = require('../../server');
const { db } = require('../../src/db');
const authService = require('../../src/services/authService');
const credencialService = require('../../src/services/credencialService');
const auditoriaService = require('../../src/services/auditoriaService');
const { closePool } = require('../../src/db/connection');

describe('FSAH-10: Integración HTTP de Emisión de Credencial y Validación TUPA', () => {
    let server;
    let baseUrl;
    let tokenComerciante;
    let tokenAdmin;

    beforeAll(async () => {
        // Iniciar servidor en puerto efímero
        await new Promise((resolve) => {
            server = app.listen(0, () => {
                const port = server.address().port;
                baseUrl = `http://127.0.0.1:${port}`;
                resolve();
            });
        });

        // Generar token para comerciante de prueba y admin municipal
        tokenComerciante = authService.generarToken({
            id_usuario: 4,
            identificador: '45871234',
            id_rol: 4,
            rol: 'COMERCIANTE'
        });
        tokenAdmin = authService.generarToken({
            id_usuario: 2,
            identificador: 'ADM-2026-01',
            id_rol: 2,
            rol: 'ADMIN_MUNICIPAL'
        });

        // Sembrar puestos y ferias de prueba si no existen
        if (!db.puestos.some(p => p.id_puesto === 99)) {
            db.puestos.push({
                id_puesto: 99,
                id_sector: 1,
                codigo_puesto: 'MC-ART-99',
                ancho_m: 2.00,
                largo_m: 2.00,
                area_m2: 4.00,
                precio_tupa: 45.00,
                descripcion: 'Puesto de prueba para credencial',
                estado: 'DISPONIBLE'
            });
        }
    });

    afterAll(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        await auditoriaService.esperarSincronizacionesPendientes();
        await closePool();
    });

    describe('Criterio 2: Caso Borde - Intento de Descarga sin Pago Validado', () => {
        test('Dado que la postulación se encuentra en RESERVADO / PENDIENTE_PAGO, el sistema deniega con HTTP 403 y mensaje exacto', async () => {
            // Reserva en estado PENDIENTE_PAGO
            const reservaPendiente = {
                id_reserva: 901,
                id_comerciante: 1,
                id_puesto: 99,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 24 * 60 * 60 * 1000),
                estado_reserva: 'PENDIENTE_PAGO'
            };
            db.reservas.push(reservaPendiente);

            const res = await fetch(`${baseUrl}/api/reservas/901/credencial.pdf`, {
                headers: { 'Authorization': `Bearer ${tokenComerciante}` }
            });
            expect(res.status).toBe(403);

            const body = await res.json();
            expect(body.ok).toBe(false);
            expect(body.error).toBe('La credencial municipal solo se emite una vez validado el pago de la tasa TUPA');
        });

        test('Dado que la postulación se encuentra en PAGO_EN_REVISION, el sistema deniega con HTTP 403 y mensaje exacto', async () => {
            const reservaRevision = {
                id_reserva: 902,
                id_comerciante: 2,
                id_puesto: 99,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 24 * 60 * 60 * 1000),
                estado_reserva: 'PAGO_EN_REVISION'
            };
            db.reservas.push(reservaRevision);

            const res = await fetch(`${baseUrl}/api/reservas/902/credencial.pdf`, {
                headers: { 'Authorization': `Bearer ${tokenAdmin}` }
            });
            expect(res.status).toBe(403);

            const body = await res.json();
            expect(body.ok).toBe(false);
            expect(body.error).toBe('La credencial municipal solo se emite una vez validado el pago de la tasa TUPA');
        });

        test('El endpoint mi-credencial deniega la descarga si la reserva activa no está AUTORIZADA', async () => {
            // Comerciante 1 tiene reserva activa 901 en PENDIENTE_PAGO
            const res = await fetch(`${baseUrl}/api/reservas/mi-credencial/pdf`, {
                headers: { 'Authorization': `Bearer ${tokenComerciante}` }
            });
            expect(res.status).toBe(403);

            const body = await res.json();
            expect(body.ok).toBe(false);
            expect(body.error).toBe('La credencial municipal solo se emite una vez validado el pago de la tasa TUPA');
        });
    });

    describe('Criterio 1: Camino Feliz - Emisión de Ficha Municipal Oficial en PDF con QR firmado', () => {
        test('Dado un comerciante AUTORIZADO, se genera y descarga el PDF oficial con membrete y QR firmado', async () => {
            const reservaAutorizada = {
                id_reserva: 903,
                id_comerciante: 1,
                id_puesto: 99,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 24 * 60 * 60 * 1000),
                estado_reserva: 'AUTORIZADO',
                nro_operacion_tupa: 'OP-2026-8877'
            };
            db.reservas.push(reservaAutorizada);

            const res = await fetch(`${baseUrl}/api/reservas/903/credencial.pdf`, {
                headers: { 'Authorization': `Bearer ${tokenComerciante}` }
            });
            expect(res.status).toBe(200);

            // Verificar cabeceras HTTP de PDF
            expect(res.headers.get('content-type')).toContain('application/pdf');
            expect(res.headers.get('content-disposition')).toContain('attachment; filename=');

            // Verificar contenido binario del PDF
            const arrayBuffer = await res.arrayBuffer();
            const buffer = Buffer.from(arrayBuffer);
            expect(buffer.length).toBeGreaterThan(1000);
            expect(buffer.toString('utf8', 0, 5)).toBe('%PDF-');
        });

        test('La descarga a través de mi-credencial/pdf funciona exitosamente para comerciante AUTORIZADO', async () => {
            // Actualizar la reserva del comerciante 1 a AUTORIZADO
            const miReserva = db.reservas.find(r => r.id_reserva === 901);
            if (miReserva) {
                miReserva.estado_reserva = 'AUTORIZADO';
            }

            const res = await fetch(`${baseUrl}/api/reservas/mi-credencial/pdf`, {
                headers: { 'Authorization': `Bearer ${tokenComerciante}` }
            });
            expect(res.status).toBe(200);
            expect(res.headers.get('content-type')).toContain('application/pdf');

            const arrayBuffer = await res.arrayBuffer();
            const buffer = Buffer.from(arrayBuffer);
            expect(buffer.toString('utf8', 0, 5)).toBe('%PDF-');
        });
    });

    describe('Seguridad y Fiscalización Criptográfica del Código QR', () => {
        test('Verifica QR legítimo emitido por la plataforma y rechaza adulteraciones', async () => {
            const payloadOriginal = {
                id_reserva: 903,
                codigo_puesto: 'MC-ART-99',
                dni: '45871234',
                titular: 'Aldo Marcos Yanasupo',
                giro_comercial: 'Artesanías y Retablos',
                ordenanza: 'OM-045-2026-MPH'
            };
            const qrFirmado = credencialService.firmarPayloadQR(payloadOriginal);

            // 1. Envío de QR auténtico al endpoint de verificación
            const resOk = await fetch(`${baseUrl}/api/credenciales/verificar-qr`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ qrData: qrFirmado })
            });
            const dataOk = await resOk.json();
            expect(dataOk.ok).toBe(true);
            expect(dataOk.valido).toBe(true);

            // 2. Envío de QR adulterado (suplantación de DNI o Puesto)
            const qrAdulterado = { ...qrFirmado, dni: '99999999' };
            const resBad = await fetch(`${baseUrl}/api/credenciales/verificar-qr`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ qrData: qrAdulterado })
            });
            const dataBad = await resBad.json();
            expect(dataBad.ok).toBe(true);
            expect(dataBad.valido).toBe(false);
            expect(dataBad.mensaje).toContain('ALERTA DE SEGURIDAD');
        });
    });
});
