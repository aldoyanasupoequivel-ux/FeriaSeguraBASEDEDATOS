// ============================================================================
// SUITE DE PRUEBAS JEST: HISTORIA HU-09 / FSAH-12 (Erik Hernando Ayala Cisneros)
// Módulo: EP-03 Fiscalización en Campo y Registro Móvil de Actas de Infracción
// Criterios de Aceptación:
//   - Criterio 1 (Registro de Acta con Foto): Guarda el acta vinculada al expediente
//   - Criterio 2 (Validación de Tipificación): Impide envío sin infracción tipificada
// ============================================================================

jest.mock('../src/db/connection', () => ({
    query: jest.fn().mockResolvedValue({ rows: [] }),
    getClient: jest.fn(),
    getPool: jest.fn(),
    closePool: jest.fn().mockResolvedValue()
}));

const { db, reiniciarCatastro } = require('../src/db');
const auditoriaService = require('../src/services/auditoriaService');
const {
    listarCatalogoInfracciones,
    obtenerInfraccionPorTipo,
    generarNumeroActa,
    registrarActaInfraccion,
    listarActasPorPuesto,
    listarActasPorFiscalizador,
    obtenerExpedienteComerciante,
    listarTodasActas
} = require('../src/services/infraccionService');

describe('HU-09 / FSAH-12: Registro móvil de actas de infracción con evidencia fotográfica', () => {

    beforeEach(() => {
        reiniciarCatastro();
        db.actas_infraccion = [];
    });

    afterAll(async () => {
        await auditoriaService.esperarSincronizacionesPendientes();
    });

    describe('1. Catálogo Oficial de Infracciones Tipificadas (Ordenanza Municipal MPH)', () => {
        test('Debe listar el catálogo municipal con tipificaciones, gravedad y base legal', () => {
            const catalogo = listarCatalogoInfracciones();
            expect(Array.isArray(catalogo)).toBe(true);
            expect(catalogo.length).toBeGreaterThanOrEqual(5);

            // Verificar tipificaciones clave de los Criterios de Aceptación
            const sobrecarga = catalogo.find(i => i.tipo_infraccion === 'SOBRECARGA_ELECTRICA');
            expect(sobrecarga).toBeDefined();
            expect(sobrecarga.gravedad).toBe('MUY_GRAVE');
            expect(sobrecarga.base_legal).toContain('Ordenanza');

            const pirotecnia = catalogo.find(i => i.tipo_infraccion === 'VENTA_NO_AUTORIZADA');
            expect(pirotecnia).toBeDefined();
            expect(pirotecnia.gravedad).toBe('MUY_GRAVE');

            const vias = catalogo.find(i => i.tipo_infraccion === 'INVASION_CORREDOR_PEATONAL');
            expect(vias).toBeDefined();
            expect(vias.base_legal).toContain('CENEPRED');
        });

        test('Debe encontrar una infracción por tipo o por código identificador', () => {
            const inf1 = obtenerInfraccionPorTipo('SOBRECARGA_ELECTRICA');
            expect(inf1).not.toBeNull();
            expect(inf1.codigo_infraccion).toBe('INF-ELEC-01');

            const inf2 = obtenerInfraccionPorTipo('INF-VENTA-02');
            expect(inf2).not.toBeNull();
            expect(inf2.tipo_infraccion).toBe('VENTA_NO_AUTORIZADA');

            const infInexistente = obtenerInfraccionPorTipo('FALTA_INVENTADA');
            expect(infInexistente).toBeNull();
        });
    });

    describe('2. CRITERIO 2: Validación Estricta de Tipificación según Ordenanza Municipal', () => {
        test('Dado que el fiscalizador intenta registrar un acta sin seleccionar un tipo tipificado, cuando presiona Guardar, entonces el sistema impide el envío', () => {
            expect(() => {
                registrarActaInfraccion({
                    id_puesto: 1,
                    id_fiscalizador: 3, // Fiscalizador Serenazgo
                    tipo_infraccion: '', // Vacío
                    observacion: 'Se encontró artefacto eléctrico no autorizado en el puesto',
                    foto_evidencia_url: 'https://evidencias.munihuamanga.gob.pe/foto1.jpg'
                });
            }).toThrow('Debe seleccionar una infracción tipificada conforme a la ordenanza municipal.');
        });

        test('Dado un tipo de infracción que no pertenece al catálogo oficial, el sistema debe rechazar la solicitud', () => {
            expect(() => {
                registrarActaInfraccion({
                    id_puesto: 1,
                    id_fiscalizador: 3,
                    tipo_infraccion: 'VENTA_DE_COMIDA_CALLEJERA_DESCONOCIDA',
                    observacion: 'Venta sin permiso aparente',
                    foto_evidencia_url: null
                });
            }).toThrow('Debe seleccionar una infracción tipificada conforme a la ordenanza municipal.');
        });

        test('Rechaza si tipo_infraccion es null o undefined', () => {
            expect(() => {
                registrarActaInfraccion({
                    id_puesto: 1,
                    id_fiscalizador: 3,
                    tipo_infraccion: null,
                    observacion: 'Constatación sin tipificar'
                });
            }).toThrow('Debe seleccionar una infracción tipificada conforme a la ordenanza municipal.');
        });
    });

    describe('3. CRITERIO 1: Registro de Acta con Evidencia Fotográfica y Vínculo al Expediente', () => {
        beforeEach(() => {
            // Registrar comerciante y reserva en puesto 1
            db.comerciantes = db.comerciantes || [];
            db.comerciantes.push({
                id_comerciante: 10,
                id_usuario: 50,
                dni: '45871234',
                nombres: 'María Teresa',
                apellidos: 'Quispe Huamán',
                telefono: '966123456',
                giro_comercial: 'ARTESANIAS'
            });

            db.reservas.push({
                id_reserva: 101,
                id_comerciante: 10,
                id_puesto: 1,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'AUTORIZADO',
                total_potencia_w: 1200
            });
        });

        test('Dado que el fiscalizador detecta sobrecarga eléctrica o pirotecnia, cuando selecciona la falta, ingresa observación y adjunta foto, entonces el acta se guarda de inmediato vinculada al expediente', () => {
            const fotoSimulada = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD...'; // Simulación foto celular
            const resultado = registrarActaInfraccion({
                id_puesto: 1,
                id_fiscalizador: 3, // Fiscalizador con id_usuario: 3
                tipo_infraccion: 'SOBRECARGA_ELECTRICA',
                observacion: 'Se constata cocina eléctrica de 2500W no declarada y cable mellizo sobrecargado.',
                foto_evidencia_url: fotoSimulada
            });

            expect(resultado.exito).toBe(true);
            expect(resultado.data).toBeDefined();

            const acta = resultado.data;
            // Correlativo oficial
            expect(acta.numero_acta).toMatch(/^ACTA-2026-\d{4}$/);
            expect(acta.id_puesto).toBe(1);
            expect(acta.codigo_puesto).toBe('MC-ART-01');
            expect(acta.tipo_infraccion).toBe('SOBRECARGA_ELECTRICA');
            expect(acta.gravedad).toBe('MUY_GRAVE');
            expect(acta.foto_evidencia_url).toBe(fotoSimulada);

            // Vínculo con el expediente del comerciante titular
            expect(acta.id_comerciante).toBe(10);
            expect(acta.comerciante_dni).toBe('45871234');
            expect(acta.comerciante_nombre).toBe('María Teresa Quispe Huamán');
            expect(acta.giro_comercial).toBe('ARTESANIAS');

            // Persistencia en la base de datos
            expect(db.actas_infraccion.length).toBe(1);
            expect(db.actas_infraccion[0].numero_acta).toBe(acta.numero_acta);
        });

        test('Permite registrar acta por venta no autorizada de pirotécnicos con vinculación', () => {
            const resultado = registrarActaInfraccion({
                id_puesto: 1,
                id_fiscalizador: 3,
                tipo_infraccion: 'VENTA_NO_AUTORIZADA',
                observacion: 'Incautación de 3 cajas de artefactos pirotécnicos detonantes prohibidos por Ley 30299.',
                foto_evidencia_url: 'https://muni.gob.pe/fotos/incautacion_01.jpg'
            });

            expect(resultado.exito).toBe(true);
            expect(resultado.data.tipo_infraccion).toBe('VENTA_NO_AUTORIZADA');
            expect(resultado.data.comerciante_dni).toBe('45871234');
        });

        test('Permite registrar acta en un puesto sin titular formalizado (ambulante no registrado)', () => {
            // Puesto 2 no tiene reserva activa
            const resultado = registrarActaInfraccion({
                id_puesto: 2,
                id_fiscalizador: 3,
                tipo_infraccion: 'INVASION_CORREDOR_PEATONAL',
                observacion: 'Ocupación ilegal de corredor peatonal sin autorización municipal.',
                foto_evidencia_url: 'https://muni.gob.pe/fotos/invasion.jpg'
            });

            expect(resultado.exito).toBe(true);
            expect(resultado.data.id_comerciante).toBeNull();
            expect(resultado.data.comerciante_nombre).toContain('NO REGISTRADO');
        });
    });

    describe('4. Validaciones de Integridad y Consultas de Expediente', () => {
        test('Rechaza si el puesto no existe en el catastro', () => {
            expect(() => {
                registrarActaInfraccion({
                    id_puesto: 9999,
                    id_fiscalizador: 3,
                    tipo_infraccion: 'SOBRECARGA_ELECTRICA',
                    observacion: 'Intervención en puesto fantasma'
                });
            }).toThrow('El puesto especificado no existe en el catastro municipal.');
        });

        test('Rechaza si la observación no tiene detalle suficiente (< 5 caracteres)', () => {
            expect(() => {
                registrarActaInfraccion({
                    id_puesto: 1,
                    id_fiscalizador: 3,
                    tipo_infraccion: 'SOBRECARGA_ELECTRICA',
                    observacion: 'mal'
                });
            }).toThrow('Debe ingresar una observación detallada del hecho constatado en campo');
        });

        test('Consulta las actas vinculadas al historial de un puesto y al expediente del comerciante', () => {
            db.comerciantes = db.comerciantes || [];
            db.comerciantes.push({
                id_comerciante: 20,
                dni: '78901234',
                nombres: 'Carlos',
                apellidos: 'Mendoza',
                giro_comercial: 'GASTRONOMIA'
            });

            db.reservas.push({
                id_reserva: 201,
                id_comerciante: 20,
                id_puesto: 3,
                estado_reserva: 'AUTORIZADO',
                total_potencia_w: 500
            });

            // Emitir dos actas para el puesto 3
            registrarActaInfraccion({
                id_puesto: 3,
                id_fiscalizador: 3,
                tipo_infraccion: 'SOBRECARGA_ELECTRICA',
                observacion: 'Uso de freidora industrial no declarada de 1500W.'
            });

            registrarActaInfraccion({
                id_puesto: 3,
                id_fiscalizador: 3,
                tipo_infraccion: 'INVASION_CORREDOR_PEATONAL',
                observacion: 'Mesas colocadas ocupando el pasillo de evacuación de 3 metros.'
            });

            // Listar actas del puesto 3
            const actasPuesto = listarActasPorPuesto(3);
            expect(actasPuesto.length).toBe(2);

            // Obtener expediente sancionador del comerciante 20
            const expediente = obtenerExpedienteComerciante(20);
            expect(expediente.total_infracciones).toBe(2);
            expect(expediente.infracciones_graves).toBe(2);
            expect(expediente.comerciante.dni).toBe('78901234');
        });
    });
});
