/**
 * ============================================================================
 * PRUEBAS UNITARIAS - HISTORIA DE USUARIO FSAH-11
 * "Módulo móvil de fiscalización en campo con lector QR"
 * Responsable: Jhover Erickson Vasquez Quispe
 *
 * Criterios de Aceptación:
 * 1. (CA 1 - Comerciante Conforme):
 *    Al enfocar la cámara del smartphone al QR del puesto autorizado, el sistema
 *    descodifica y valida criptográficamente el token y estado en base de datos.
 *    Muestra marco verde (#15803D), estado AUTORIZADO, foto del titular, DNI,
 *    giro comercial y lista de artefactos eléctricos declarados.
 *
 * 2. (CA 2 - Código QR Falso o Adulterado):
 *    Al escanear un QR inexistente, manipulado o vencido, el endpoint falla y
 *    muestra alerta roja (#9E3B3B) con el mensaje exacto:
 *    "AUTORIZACIÓN NO VÁLIDA O INEXISTENTE"
 *    sin exponer datos personales.
 * ============================================================================
 */

jest.mock('../src/db/connection', () => ({
    query: jest.fn().mockResolvedValue({ rows: [] }),
    getClient: jest.fn(),
    getPool: jest.fn(),
    closePool: jest.fn().mockResolvedValue()
}));

const {
    parsearPayloadQR,
    obtenerArtefactosPorReserva,
    verificarAutorizacionQR,
    MENSAJE_NO_AUTORIZADO
} = require('../src/services/fiscalizacionService');

const {
    firmarPayloadQR
} = require('../src/services/credencialService');

const { db, reiniciarCatastro } = require('../src/db');
const auditoriaService = require('../src/services/auditoriaService');

describe('FSAH-11: Módulo Móvil de Fiscalización en Campo con Lector QR', () => {
    afterAll(async () => {
        await auditoriaService.esperarSincronizacionesPendientes();
    });

    const inspectorTest = {
        id_usuario: 3,
        identificador: 'FIS-2026-05',
        rol: 'FISCALIZADOR'
    };

    const datosReservaValida = {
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

    beforeEach(() => {
        reiniciarCatastro();
        // Insertar en la base de datos la reserva autorizada oficial para la prueba
        db.reservas.push({
            id_reserva: 101,
            id_comerciante: 1,
            id_puesto: 1,
            fecha_reserva: new Date('2026-11-20T10:00:00Z'),
            fecha_vencimiento_24h: new Date('2026-12-31T23:59:59Z'),
            estado_reserva: 'AUTORIZADO',
            total_potencia_w: 55
        });
    });

    // ========================================================================
    // PARSEO Y NORMALIZACIÓN DE PAYLOADS
    // ========================================================================
    describe('Parseo y Normalización de Entradas QR', () => {

        test('Parsea correctamente un objeto directo de datos', () => {
            const parsed = parsearPayloadQR(datosReservaValida);
            expect(parsed).toEqual(datosReservaValida);
        });

        test('Parsea una cadena JSON válida', () => {
            const jsonStr = JSON.stringify(datosReservaValida);
            const parsed = parsearPayloadQR(jsonStr);
            expect(parsed).toEqual(datosReservaValida);
        });

        test('Parsea una cadena codificada en Base64', () => {
            const b64 = Buffer.from(JSON.stringify(datosReservaValida)).toString('base64');
            const parsed = parsearPayloadQR(b64);
            expect(parsed).toEqual(datosReservaValida);
        });

        test('Retorna null ante cadenas vacías o basura', () => {
            expect(parsearPayloadQR('')).toBeNull();
            expect(parsearPayloadQR('   ')).toBeNull();
            expect(parsearPayloadQR('texto_aleatorio_no_json')).toBeNull();
            expect(parsearPayloadQR(null)).toBeNull();
            expect(parsearPayloadQR(undefined)).toBeNull();
        });
    });

    // ========================================================================
    // CRITERIO DE ACEPTACIÓN 1: COMERCIANTE CONFORME
    // ========================================================================
    describe('Criterio 1: CA 1 - Comerciante Conforme', () => {

        test('Verifica exitosamente una credencial con firma HMAC auténtica y estado AUTORIZADO', async () => {
            const qrFirmado = firmarPayloadQR(datosReservaValida);

            const resultado = await verificarAutorizacionQR(qrFirmado, {
                usuario: inspectorTest,
                ipOrigen: '192.168.1.50'
            });

            expect(resultado.ok).toBe(true);
            expect(resultado.valido).toBe(true);
            expect(resultado.autorizado).toBe(true);
            expect(resultado.estado).toBe('AUTORIZADO');
            expect(resultado.datos).toBeDefined();

            // Verificación de datos del titular (DNI, nombre, giro comercial)
            expect(resultado.datos.comerciante.dni).toBe('45871234');
            expect(resultado.datos.comerciante.titular).toBe('Rosa Gutiérrez Prado');
            expect(resultado.datos.comerciante.giro_comercial).toContain('Artesanías');
            expect(resultado.datos.comerciante.foto_url).toBeDefined();

            // Verificación de datos del puesto
            expect(resultado.datos.puesto.codigo_puesto).toBe('MC-ART-01');
            expect(resultado.datos.puesto.dimensiones).toBe('2.00 m x 2.00 m (4.00 m²)');

            // Verificación de artefactos eléctricos declarados
            expect(Array.isArray(resultado.datos.artefactos_electricos)).toBe(true);
            expect(resultado.datos.artefactos_electricos.length).toBeGreaterThan(0);
            expect(resultado.datos.total_potencia_w).toBeGreaterThan(0);
            expect(resultado.datos.cumple_limite_cenepred).toBe(true);
        });

        test('Calcula correctamente la potencia acumulada de artefactos eléctricos declarados', () => {
            const calculo = obtenerArtefactosPorReserva(101);
            expect(Array.isArray(calculo.artefactos)).toBe(true);
            expect(calculo.total_potencia_w).toBe(55); // 2 focos (40W) + 1 balanza (15W) = 55W

            const foco = calculo.artefactos.find(a => a.id_artefacto === 1);
            expect(foco).toBeDefined();
            expect(foco.cantidad).toBe(2);
            expect(foco.potencia_subtotal_w).toBe(40);
        });

        test('Registra auditoría conforme tras la inspección exitosa', async () => {
            const qrFirmado = firmarPayloadQR(datosReservaValida);
            await verificarAutorizacionQR(qrFirmado, {
                usuario: inspectorTest,
                ipOrigen: '192.168.1.50'
            });

            const evento = db.auditoria_seguridad.find(e =>
                e.accion === 'QR_FISCALIZACION_CONFORME' &&
                e.usuario_responsable === 'FIS-2026-05'
            );

            expect(evento).toBeDefined();
            expect(evento.modulo).toBe('FISCALIZACION');
            expect(evento.detalle).toContain('MC-ART-01');
            expect(evento.detalle).toContain('45871234');
        });
    });

    // ========================================================================
    // CRITERIO DE ACEPTACIÓN 2: CÓDIGO QR FALSO O ADULTERADO
    // ========================================================================
    describe('Criterio 2: CA 2 - Código QR Falso o Adulterado', () => {

        test('Rechaza un QR con firma adulterada con el mensaje exacto de Jira', async () => {
            const qrFirmado = firmarPayloadQR(datosReservaValida);
            // Adulteración de firma digital
            const qrAdulterado = {
                ...qrFirmado,
                firma_digital: '0000111122223333444455556666777788889999aaaabbbbccccddddeeeeffff'
            };

            const resultado = await verificarAutorizacionQR(qrAdulterado, {
                usuario: inspectorTest
            });

            expect(resultado.ok).toBe(true);
            expect(resultado.valido).toBe(false);
            expect(resultado.autorizado).toBe(false);
            expect(resultado.mensaje).toBe(MENSAJE_NO_AUTORIZADO);
            expect(resultado.datos).toBeUndefined(); // No expone datos personales
        });

        test('Rechaza un QR adulterado por suplantación de DNI', async () => {
            const qrFirmado = firmarPayloadQR(datosReservaValida);
            const qrSuplantado = {
                ...qrFirmado,
                dni: '99887766' // DNI cambiado respecto a la firma
            };

            const resultado = await verificarAutorizacionQR(qrSuplantado, {
                usuario: inspectorTest
            });

            expect(resultado.ok).toBe(true);
            expect(resultado.valido).toBe(false);
            expect(resultado.autorizado).toBe(false);
            expect(resultado.mensaje).toBe(MENSAJE_NO_AUTORIZADO);
        });

        test('Rechaza un QR con reserva inexistente en el sistema', async () => {
            const reservaInexistente = {
                ...datosReservaValida,
                id_reserva: 99999
            };
            const qrFirmado = firmarPayloadQR(reservaInexistente);

            const resultado = await verificarAutorizacionQR(qrFirmado, {
                usuario: inspectorTest
            });

            expect(resultado.ok).toBe(true);
            expect(resultado.valido).toBe(false);
            expect(resultado.autorizado).toBe(false);
            expect(resultado.mensaje).toBe(MENSAJE_NO_AUTORIZADO);
        });

        test('Rechaza una reserva que se encuentra en estado PENDIENTE_PAGO (sin validar)', async () => {
            // Crear reserva temporal sin pago validado
            db.reservas.push({
                id_reserva: 501,
                id_comerciante: 2,
                id_puesto: 2,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            const datosSinPago = {
                id_reserva: 501,
                dni: '70891234',
                titular: 'Juan Pérez',
                codigo_puesto: 'MC-ART-02',
                giro_comercial: 'TEXTILES',
                feria: 'Feria Navideña Huamanga 2026',
                ordenanza: 'OM-045-2026-MPH',
                estado: 'AUTORIZADO' // Intenta simular estado en payload
            };
            const qrFirmado = firmarPayloadQR(datosSinPago);

            const resultado = await verificarAutorizacionQR(qrFirmado, {
                usuario: inspectorTest
            });

            expect(resultado.ok).toBe(true);
            expect(resultado.valido).toBe(false);
            expect(resultado.autorizado).toBe(false);
            expect(resultado.mensaje).toBe(MENSAJE_NO_AUTORIZADO);
        });

        test('Rechaza una reserva en estado CANCELADA', async () => {
            db.reservas.push({
                id_reserva: 502,
                id_comerciante: 2,
                id_puesto: 2,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'CANCELADA',
                total_potencia_w: 0
            });

            const datosCancelados = {
                id_reserva: 502,
                dni: '70891234',
                titular: 'Juan Pérez',
                codigo_puesto: 'MC-ART-02',
                giro_comercial: 'TEXTILES',
                feria: 'Feria Navideña Huamanga 2026',
                ordenanza: 'OM-045-2026-MPH',
                estado: 'AUTORIZADO'
            };
            const qrFirmado = firmarPayloadQR(datosCancelados);

            const resultado = await verificarAutorizacionQR(qrFirmado, {
                usuario: inspectorTest
            });

            expect(resultado.ok).toBe(true);
            expect(resultado.autorizado).toBe(false);
            expect(resultado.mensaje).toBe(MENSAJE_NO_AUTORIZADO);
        });

        test('Rechaza un payload malformado o vacío con el mensaje exacto', async () => {
            const resultado = await verificarAutorizacionQR('basura_invalida_no_json', {
                usuario: inspectorTest
            });

            expect(resultado.ok).toBe(true);
            expect(resultado.valido).toBe(false);
            expect(resultado.autorizado).toBe(false);
            expect(resultado.mensaje).toBe(MENSAJE_NO_AUTORIZADO);
        });
    });
});
