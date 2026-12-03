// ============================================================================
// PRUEBAS UNITARIAS DE COBERTURA INTEGRAL: CATASTRO SERVICE (PATCH-008)
// ============================================================================

jest.mock('../src/db/connection', () => ({
    query: jest.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
    getClient: jest.fn(),
    getPool: jest.fn(),
    closePool: jest.fn().mockResolvedValue()
}));

const { db, reiniciarCatastro } = require('../src/db');
const catastroService = require('../src/services/catastroService');
const auditoriaService = require('../src/services/auditoriaService');

describe('PATCH-008: Cobertura integral de catastroService.js', () => {
    beforeEach(() => {
        reiniciarCatastro();
        catastroService.setConnectionAdapter({
            query: jest.fn().mockResolvedValue({ rows: [], rowCount: 0 })
        });
    });

    afterAll(async () => {
        await catastroService.esperarSincronizacionesPendientes();
        await auditoriaService.esperarSincronizacionesPendientes();
        catastroService.setConnectionAdapter(null);
    });

    test('CRUD completo de Ferias: crearFeria, actualizarFeria, listarFerias, obtenerFeria y eliminarFeria', async () => {
        expect(() => catastroService.crearFeria({ nombre: '' })).toThrow(/nombre/);
        expect(() => catastroService.crearFeria({ nombre: 'F1', ordenanza_municipal: '' })).toThrow(/ordenanza/);
        expect(() => catastroService.crearFeria({ nombre: 'F1', ordenanza_municipal: 'OM-1' })).toThrow(/fechas/);

        const feria = catastroService.crearFeria({
            nombre: 'Feria Artesanal Huamanga',
            ordenanza_municipal: 'OM-2026-10',
            fecha_inicio: '2026-12-01',
            fecha_fin: '2026-12-10',
            publicada: true
        });
        expect(feria.id_feria).toBeGreaterThan(0);

        const actual = catastroService.actualizarFeria(feria.id_feria, { nombre: 'Feria Actualizada', publicada: false });
        expect(actual.nombre).toBe('Feria Actualizada');
        expect(() => catastroService.actualizarFeria(999999, { nombre: 'X' })).toThrow(/no encontrada/i);

        expect(catastroService.listarFerias().some(f => f.id_feria === feria.id_feria)).toBe(true);
        expect(catastroService.obtenerFeria(feria.id_feria).id_feria).toBe(feria.id_feria);

        const del = catastroService.eliminarFeria(feria.id_feria);
        expect(del).toBeDefined();
        expect(catastroService.obtenerFeria(feria.id_feria)).toBeNull();
        expect(() => catastroService.eliminarFeria(999999)).toThrow(/no encontrada/i);

        await catastroService.esperarSincronizacionesPendientes();
    });

    test('Vías, Sectores, Puestos individuales/masivos, bloqueo/desbloqueo y plano GIS', async () => {
        const feria = catastroService.crearFeria({
            nombre: 'Feria GIS',
            ordenanza_municipal: 'OM-2026-GIS',
            fecha_inicio: '2026-12-01',
            fecha_fin: '2026-12-15'
        });

        expect(() => catastroService.crearVia({ nombre_via: '', ancho_total_m: 10, ancho_evacuacion_libre_m: 4 })).toThrow();
        expect(() => catastroService.crearVia({ nombre_via: 'Jr. Estrecho', ancho_total_m: 6, ancho_evacuacion_libre_m: 2.0 })).toThrow(/3\.00 m/);

        const via = catastroService.crearVia({
            nombre_via: 'Av. Mariscal Cáceres',
            ancho_total_m: 12,
            ancho_evacuacion_libre_m: 4.0
        });
        expect(catastroService.listarVias().some(v => v.id_via === via.id_via)).toBe(true);

        expect(() => catastroService.crearSector({ id_feria: feria.id_feria, id_via: via.id_via, nombre_sector: 'S1', giro_comercial: 'TEXTILES', limite_potencia_kw: 20 })).toThrow(/15\.00 kW/);
        const sector = catastroService.crearSector({
            id_feria: feria.id_feria,
            id_via: via.id_via,
            nombre_sector: 'Sector Textiles',
            giro_comercial: 'TEXTILES',
            limite_potencia_kw: 15
        });
        expect(catastroService.listarSectores(feria.id_feria).length).toBeGreaterThanOrEqual(2);

        const puesto = catastroService.crearPuesto({
            id_sector: sector.id_sector,
            codigo_puesto: 'TXT-01',
            precio_tupa: 45,
            descripcion: 'Puesto artesanal'
        });
        expect(puesto.codigo_puesto).toBe('TXT-01');
        expect(() => catastroService.crearPuesto({ id_sector: sector.id_sector, codigo_puesto: 'TXT-01' })).toThrow(/ya se encuentra registrado/);

        const actPuesto = catastroService.actualizarPuesto(puesto.id_puesto, { descripcion: 'Actualizado', precio_tupa: 50 });
        expect(actPuesto).toBeDefined();
        expect(db.puestos.find(p => p.id_puesto === puesto.id_puesto).precio_tupa).toBe(50);

        const bloq = catastroService.bloquearPuesto(puesto.id_puesto, 'Hidrante');
        expect(bloq.estado).toBe('BLOQUEADO');
        const desbloq = catastroService.desbloquearPuesto(puesto.id_puesto);
        expect(desbloq.estado).toBe('DISPONIBLE');

        // guardarPlanoFeria con líneas y puestos GIS
        const plano = catastroService.guardarPlanoFeria(feria.id_feria, {
            lineas: [{ id: 'L1', nombre: 'Línea 1', puntos: [[-13.16, -74.22], [-13.161, -74.221]] }],
            puestos: [
                { id_linea: 'L1', codigo_puesto: 'L1-P01', latitud: -13.16, longitud: -74.22, tipo_espacio: 'PUESTO', precio_tupa: 45 },
                { id_linea: 'L1', codigo_puesto: 'L1-P02', latitud: -13.1605, longitud: -74.2205, tipo_espacio: 'DEFENSA_CIVIL', precio_tupa: 0 }
            ]
        });
        expect(plano.puestos.length).toBe(2);
        expect(catastroService.listarPuestos().length).toBeGreaterThanOrEqual(2);

        const delPuesto = catastroService.eliminarPuesto(puesto.id_puesto);
        expect(delPuesto).toBeDefined();

        await catastroService.esperarSincronizacionesPendientes();
    });
});
