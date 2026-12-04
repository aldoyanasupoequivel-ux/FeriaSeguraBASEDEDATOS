/**
 * ============================================================================
 * SUITE DE PRUEBAS AUTOMATIZADAS: REPORTE ANALÍTICO CONSOLIDADO (FSAH-13 / HU-10)
 * ============================================================================
 * Responsable: Aldo Marcos Yanasupo Esquivel
 * Valida:
 * - Criterio 1 (Camino Feliz - Consulta Consolidada por Feria, Avenida y Sector)
 * - Criterio 2 (Caso Borde - Sector sin Actividad y 0 Puestos sin división por 0)
 * - Seguridad ACL sobre endpoint /api/reportes/consolidado (DASHBOARD_CONSOLIDADO)
 * ============================================================================
 */

jest.mock('../src/db/connection', () => ({
    query: jest.fn().mockResolvedValue({ rows: [] }),
    getClient: jest.fn(),
    getPool: jest.fn(),
    closePool: jest.fn().mockResolvedValue()
}));

const http = require('http');
const app = require('../server');
const { db, reiniciarCatastro, inicializarMatrizACL } = require('../src/db');
const catastroService = require('../src/services/catastroService');
const reservaService = require('../src/services/reservaService');
const controlElectricoService = require('../src/services/controlElectricoService');
const pagoService = require('../src/services/pagoService');
const infraccionService = require('../src/services/infraccionService');
const reporteService = require('../src/services/reporteService');
const authService = require('../src/services/authService');
const auditoriaService = require('../src/services/auditoriaService');

function peticionHttp(server, metodo, ruta, { token = null, body = null } = {}) {
    return new Promise((resolve, reject) => {
        const addr = server.address();
        const payload = body ? JSON.stringify(body) : null;
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;
        if (payload) headers['Content-Length'] = Buffer.byteLength(payload);

        const req = http.request(
            {
                hostname: '127.0.0.1',
                port: addr.port,
                path: ruta,
                method: metodo,
                headers
            },
            (res) => {
                let raw = '';
                res.on('data', (chunk) => { raw += chunk; });
                res.on('end', () => {
                    try {
                        resolve({ status: res.statusCode, body: JSON.parse(raw) });
                    } catch (_) {
                        resolve({ status: res.statusCode, body: raw });
                    }
                });
            }
        );
        req.on('error', reject);
        if (payload) req.write(payload);
        req.end();
    });
}

describe('FSAH-13 (HU-10): Reporte Analítico Consolidado de Ocupación, Energía y Recaudación', () => {
    let server;

    beforeAll((done) => {
        server = app.listen(0, done);
    });

    afterAll(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        await catastroService.esperarSincronizacionesPendientes();
        await auditoriaService.esperarSincronizacionesPendientes();
    });

    beforeEach(() => {
        inicializarMatrizACL();
        reiniciarCatastro();
        db.ferias = [];
        db.sectores = [];
        db.puestos = [];
        db.reservas = [];
        db.pagos_tupa = [];
        db.actas_infraccion = [];
    });

    describe('Criterio 1: Camino Feliz - Consulta Consolidada por Feria, Avenida y Sector', () => {
        test('Calcula exactamente ocupación (%), demanda eléctrica vs 15 kW, recaudación TUPA y actas emitidas', async () => {
            // 1. Crear feria (genera su sector principal en vía 1) y 4 puestos (2x2 m, tarifa S/ 50.00)
            const feria = catastroService.crearFeria({
                nombre: 'Feria Semana Santa Huamanga 2026',
                ordenanza_municipal: 'OM-088-2026-MPH',
                fecha_inicio: '2026-04-01',
                fecha_fin: '2026-04-10',
                giro_comercial: 'ARTESANIAS',
                ubicacion_calle: 'Av. Mariscal Cáceres'
            });

            const sector = db.sectores.find(s => s.id_feria === feria.id_feria);

            catastroService.generarPuestosMasivos({
                id_sector: sector.id_sector,
                prefijo: 'SS-ART',
                cantidad: 4,
                precio_tupa: 50.00
            });

            const puestosCreados = db.puestos.filter(p => p.id_sector === sector.id_sector);
            expect(puestosCreados).toHaveLength(4);

            // 2. Reservar 2 de los 4 puestos (50% de ocupación)
            await reservaService.reservarPuesto(puestosCreados[0].id_puesto, 1);
            await reservaService.reservarPuesto(puestosCreados[1].id_puesto, 2);

            const res1 = await reservaService.obtenerMiReserva(1);
            const res2 = await reservaService.obtenerMiReserva(2);

            // 3. Declarar carga eléctrica: Puesto 1 = 1.50 kW (Freidora 1500 W), Puesto 2 = 0.60 kW (Licuadora 600 W) => Total = 2.10 kW
            controlElectricoService.declararCargaElectrica(res1.id_reserva, [{ id_artefacto: 8, cantidad: 1 }]);
            controlElectricoService.declararCargaElectrica(res2.id_reserva, [{ id_artefacto: 6, cantidad: 1 }]);

            // 4. Registrar y conciliar pago TUPA para Reserva 1 (S/ 50.00 conciliado) y dejar Reserva 2 en revisión (S/ 50.00 pendiente)
            const comp1 = await pagoService.registrarComprobanteTupa(res1.id_reserva, {
                numero_recibo: 'YAPE-908172',
                medio_pago: 'YAPE',
                voucher_foto_url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
                monto: 50.00,
                id_comerciante: 1
            });
            pagoService.conciliarPago(comp1.pago.id_pago, { accion: 'APROBAR', id_funcionario: 2 });

            await pagoService.registrarComprobanteTupa(res2.id_reserva, {
                numero_recibo: 'PLIN-445566',
                medio_pago: 'PLIN',
                voucher_foto_url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
                monto: 50.00,
                id_comerciante: 2
            });

            // 5. Emitir 2 actas de infracción en puestos del sector
            infraccionService.registrarActaInfraccion({
                id_puesto: puestosCreados[0].id_puesto,
                id_fiscalizador: 3,
                tipo_infraccion: 'INVASION_CORREDOR_PEATONAL',
                observacion: 'Mercadería excede línea amarilla en 40 cm.'
            });
            infraccionService.registrarActaInfraccion({
                id_puesto: puestosCreados[1].id_puesto,
                id_fiscalizador: 3,
                tipo_infraccion: 'SOBRECARGA_ELECTRICA',
                observacion: 'Extensión adicional no declarada en inspección.'
            });

            // 6. Consultar reporte filtrando por Feria y por Avenida via API HTTP con rol ADMIN_MUNICIPAL
            const loginAdmin = await authService.login('ADM-2026-01', 'Muni2026#');
            const resp = await peticionHttp(
                server,
                'GET',
                `/api/reportes/consolidado?id_feria=${feria.id_feria}&id_via=1`,
                { token: loginAdmin.token }
            );

            expect(resp.status).toBe(200);
            expect(resp.body.ok).toBe(true);

            const { resumen, sectores } = resp.body.data;
            expect(sectores).toHaveLength(1);

            // Verificación de las 4 dimensiones exigidas en Criterio 1:
            expect(resumen.total_puestos).toBe(4);
            expect(resumen.puestos_ocupados).toBe(2);
            expect(resumen.porcentaje_ocupacion).toBe(50);

            expect(resumen.potencia_consumida_kw).toBe(2.1);
            expect(resumen.limite_potencia_kw).toBe(15);
            expect(resumen.porcentaje_energia).toBe(14);

            expect(resumen.recaudacion_tupa_soles).toBe(50);
            expect(resumen.recaudacion_en_revision_soles).toBe(50);
            expect(resumen.pagos_conciliados).toBe(1);

            expect(resumen.total_actas_infraccion).toBe(2);
            expect(resumen.actas_por_gravedad.MUY_GRAVE).toBe(1);
            expect(resumen.actas_por_gravedad.GRAVE).toBe(1);
        });
    });

    describe('Criterio 2: Caso Borde - Sector Recién Creado sin Actividad (Cero División por Cero)', () => {
        test('Retorna todas las métricas en 0 sin NaN, Infinity ni excepciones cuando el sector no tiene reservas, pagos ni puestos', async () => {
            const feria = catastroService.crearFeria({
                nombre: 'Feria Nueva Sin Movimiento',
                ordenanza_municipal: 'OM-099-2026-MPH',
                fecha_inicio: '2026-12-01',
                fecha_fin: '2026-12-15',
                giro_comercial: 'GASTRONOMIA'
            });

            // Sector recién creado con 0 puestos, 0 reservas, 0 pagos y 0 actas
            const sectorVacio = catastroService.crearSector({
                id_feria: feria.id_feria,
                id_via: 2,
                nombre_sector: 'Sector Recién Creado Vacío',
                giro_comercial: 'GASTRONOMIA',
                limite_potencia_kw: 15.00
            });

            const reporte = reporteService.generarReporteConsolidado({
                id_sector: sectorVacio.id_sector
            });

            expect(reporte.sectores).toHaveLength(1);
            const sec = reporte.sectores[0];
            const res = reporte.resumen;

            expect(sec.total_puestos).toBe(0);
            expect(sec.puestos_ocupados).toBe(0);
            expect(sec.porcentaje_ocupacion).toBe(0);
            expect(Number.isNaN(sec.porcentaje_ocupacion)).toBe(false);
            expect(Number.isFinite(sec.porcentaje_ocupacion)).toBe(true);

            expect(sec.potencia_consumida_kw).toBe(0);
            expect(sec.limite_potencia_kw).toBe(15);
            expect(sec.porcentaje_energia).toBe(0);

            expect(sec.recaudacion_tupa_soles).toBe(0);
            expect(sec.total_actas_infraccion).toBe(0);

            expect(res.porcentaje_ocupacion).toBe(0);
            expect(res.potencia_consumida_kw).toBe(0);
            expect(res.recaudacion_tupa_soles).toBe(0);
            expect(res.total_actas_infraccion).toBe(0);
        });

        test('Retorna métricas en 0 cuando el sector tiene puestos disponibles pero ninguna reserva ni pago', () => {
            const feria = catastroService.crearFeria({
                nombre: 'Feria Habilitada Sin Postulantes',
                ordenanza_municipal: 'OM-100-2026-MPH',
                fecha_inicio: '2026-12-05',
                fecha_fin: '2026-12-20',
                giro_comercial: 'TEXTILES'
            });

            const sector = catastroService.crearSector({
                id_feria: feria.id_feria,
                id_via: 1,
                nombre_sector: 'Sector Textil Sin Actividad',
                giro_comercial: 'TEXTILES'
            });

            catastroService.generarPuestosMasivos({
                id_sector: sector.id_sector,
                prefijo: 'TX-CERO',
                cantidad: 10,
                precio_tupa: 45.00
            });

            const reporte = reporteService.generarReporteConsolidado({ id_feria: feria.id_feria });
            expect(reporte.resumen.total_puestos).toBe(10);
            expect(reporte.resumen.puestos_disponibles).toBe(10);
            expect(reporte.resumen.puestos_ocupados).toBe(0);
            expect(reporte.resumen.porcentaje_ocupacion).toBe(0);
            expect(reporte.resumen.potencia_consumida_kw).toBe(0);
            expect(reporte.resumen.recaudacion_tupa_soles).toBe(0);
            expect(reporte.resumen.total_actas_infraccion).toBe(0);
        });

        test('Maneja validaciones de filtros inexistentes o inválidos y consulta de catálogos de filtro', async () => {
            const filtros = reporteService.obtenerFiltrosReporte();
            expect(Array.isArray(filtros.ferias)).toBe(true);
            expect(Array.isArray(filtros.vias)).toBe(true);
            expect(Array.isArray(filtros.sectores)).toBe(true);

            expect(reporteService.numeroSeguro(NaN)).toBe(0);
            expect(reporteService.porcentajeSeguro(10, 0)).toBe(0);

            expect(() => reporteService.generarReporteConsolidado({ id_feria: 'abc' })).toThrow();
            expect(() => reporteService.generarReporteConsolidado({ id_feria: 99999 })).toThrow();
            expect(() => reporteService.generarReporteConsolidado({ id_via: 'xyz' })).toThrow();
            expect(() => reporteService.generarReporteConsolidado({ id_via: 99999 })).toThrow();
            expect(() => reporteService.generarReporteConsolidado({ id_sector: -5 })).toThrow();
            expect(() => reporteService.generarReporteConsolidado({ id_sector: 99999 })).toThrow();
        });
    });

    describe('Gobernanza y Seguridad ACL (Permiso DASHBOARD_CONSOLIDADO)', () => {
        test('Permite consulta a SUPERADMIN y bloquea con 403 a COMERCIANTE', async () => {
            const loginSuper = await authService.login('superadmin', 'Admin2026#');
            const okResp = await peticionHttp(server, 'GET', '/api/reportes/consolidado', {
                token: loginSuper.token
            });
            expect(okResp.status).toBe(200);
            expect(okResp.body.ok).toBe(true);

            const filtrosResp = await peticionHttp(server, 'GET', '/api/reportes/filtros', {
                token: loginSuper.token
            });
            expect(filtrosResp.status).toBe(200);
            expect(filtrosResp.body.ok).toBe(true);

            const notFoundResp = await peticionHttp(server, 'GET', '/api/reportes/consolidado?id_feria=99999', {
                token: loginSuper.token
            });
            expect(notFoundResp.status).toBe(404);

            const loginComerciante = await authService.login('45871234', 'Muni2026#');
            const denegadoResp = await peticionHttp(server, 'GET', '/api/reportes/consolidado', {
                token: loginComerciante.token
            });
            expect(denegadoResp.status).toBe(403);
        });
    });
});
