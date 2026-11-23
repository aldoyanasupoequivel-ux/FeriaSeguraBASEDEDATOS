/**
 * ============================================================================
 * PRUEBAS UNITARIAS - HISTORIA DE USUARIO FSAH-10
 * "Emisión de Ficha Municipal oficial con Código QR firmado en PDF"
 * Responsable: Aldo Marcos Yanasupo
 * ============================================================================
 */

const {
    firmarPayloadQR,
    verificarFirmaQR,
    validarEstadoEmision,
    generarBufferQR,
    generarCredencialPDF,
    MENSAJE_PAGO_REQUERIDO
} = require('../src/services/credencialService');

describe('FSAH-10: Emisión de Ficha Municipal con Código QR firmado en PDF', () => {

    const datosAutorizados = {
        id_reserva: 101,
        dni: '45871234',
        titular: 'Rosa Gutiérrez Prado',
        codigo_puesto: 'MC-ART-01',
        giro_comercial: 'ARTESANIAS',
        feria: 'Feria Navideña Huamanga 2026',
        ordenanza: 'OM-045-2026-MPH',
        ubicacion_calle: 'Av. Mariscal Cáceres cuadra 8',
        fecha_inicio: '2026-12-01',
        fecha_fin: '2026-12-25',
        nro_operacion_tupa: 'TUPA-778899',
        estado: 'AUTORIZADO'
    };

    // ========================================================================
    // CRITERIO 1: Camino Feliz - Emisión de Ficha Oficial
    // ========================================================================
    describe('Criterio 1: Camino Feliz - Emisión de Ficha Oficial', () => {
        
        test('Dado un comerciante en estado AUTORIZADO, la validación de estado tiene éxito', () => {
            expect(() => validarEstadoEmision(datosAutorizados)).not.toThrow();
            expect(validarEstadoEmision(datosAutorizados)).toBe(true);
        });

        test('Dado datos válidos, se genera una firma digital HMAC-SHA256 íntegra', () => {
            const firmado = firmarPayloadQR(datosAutorizados);
            expect(firmado).toHaveProperty('firma_digital');
            expect(firmado.firma_digital).toHaveLength(64); // SHA-256 hex length
            expect(verificarFirmaQR(firmado)).toBe(true);
        });

        test('Dado un payload firmado, se genera un Buffer PNG para el código QR', async () => {
            const firmado = firmarPayloadQR(datosAutorizados);
            const qrBuffer = await generarBufferQR(firmado);
            expect(Buffer.isBuffer(qrBuffer)).toBe(true);
            expect(qrBuffer.length).toBeGreaterThan(500); // Valida tamaño de imagen PNG
        });

        test('Dado un comerciante AUTORIZADO, genera y descarga el documento PDF oficial', async () => {
            const pdfBuffer = await generarCredencialPDF(datosAutorizados);
            expect(Buffer.isBuffer(pdfBuffer)).toBe(true);
            expect(pdfBuffer.length).toBeGreaterThan(1000);
            
            // Verifica cabecera de archivo PDF (%PDF)
            const header = pdfBuffer.slice(0, 5).toString();
            expect(header).toBe('%PDF-');
        }, 10000);
    });

    // ========================================================================
    // CRITERIO 2: Caso Borde - Intento de Descarga sin Pago Validado
    // ========================================================================
    describe('Criterio 2: Caso Borde - Intento de Descarga sin Pago Validado', () => {

        test('Dado una postulación en estado RESERVADO, deniega la acción con el mensaje exacto', () => {
            const reservaPendiente = { ...datosAutorizados, estado: 'RESERVADO' };
            expect(() => validarEstadoEmision(reservaPendiente)).toThrow(MENSAJE_PAGO_REQUERIDO);
        });

        test('Dado una postulación en estado PAGO_EN_REVISION, deniega la acción con el mensaje exacto', () => {
            const reservaEnRevision = { ...datosAutorizados, estado: 'PAGO_EN_REVISION' };
            expect(() => validarEstadoEmision(reservaEnRevision)).toThrow(MENSAJE_PAGO_REQUERIDO);
        });

        test('Dado una postulación en estado PENDIENTE_PAGO, deniega la acción', () => {
            const reservaPendientePago = { ...datosAutorizados, estado: 'PENDIENTE_PAGO' };
            expect(() => validarEstadoEmision(reservaPendientePago)).toThrow(MENSAJE_PAGO_REQUERIDO);
        });

        test('Dado un intento forzado de generar el PDF sin pago validado, la promesa es rechazada con el mensaje oficial', async () => {
            const reservaSinPago = { ...datosAutorizados, estado: 'RESERVADO' };
            await expect(generarCredencialPDF(reservaSinPago))
                .rejects
                .toThrow(MENSAJE_PAGO_REQUERIDO);
        });
    });

    // ========================================================================
    // CRITERIO ADICIONAL: Integridad Criptográfica y Anti-Clonación
    // ========================================================================
    describe('Seguridad: Detección de Adulteración y QR Falso', () => {
        test('Dado un QR con DNI o puesto alterado, la verificación de firma falla (false)', () => {
            const firmado = firmarPayloadQR(datosAutorizados);
            
            // Clonación o adulteración del código de puesto
            const qrAdulterado = { ...firmado, codigo_puesto: 'MC-VIP-99' };
            expect(verificarFirmaQR(qrAdulterado)).toBe(false);

            // Adulteración de DNI
            const qrDniFalso = { ...firmado, dni: '00000000' };
            expect(verificarFirmaQR(qrDniFalso)).toBe(false);
        });
    });
});
