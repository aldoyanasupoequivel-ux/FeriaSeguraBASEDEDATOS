// ============================================================================
// SUITE DE PRUEBAS JEST: HISTORIA HU-05 / FSAH-8 (Erik Hernando Ayala Cisneros)
// Módulo: Motor de Reservas y Control Eléctrico (Tope 15 kW por Sector)
// Criterios de Aceptación:
//   - Criterio 1: Carga Permitida (12 kW + 1.5 kW = 13.5 kW <= 15 kW)
//   - Criterio 2: Tope Superado (14.5 kW + 1.0 kW = 15.5 kW > 15 kW -> Rechazado)
// ============================================================================

const { db, reiniciarCatastro } = require('../src/db');
const {
    LIMITE_DEFENSA_CIVIL_W,
    listarCatalogoArtefactos,
    obtenerCargaSector,
    calcularPotenciaArtefactos,
    declararCargaElectrica
} = require('../src/services/controlElectricoService');

describe('HU-05 / FSAH-8: Control de Sobrecarga Eléctrica (Tope 15 kW) - Jest', () => {

    beforeEach(() => {
        reiniciarCatastro();
    });

    describe('1. Catálogo Oficial de Artefactos y Cálculo de Potencia', () => {
        test('Debe listar el catálogo oficial de artefactos con potencias nominales en Watts', () => {
            const catalogo = listarCatalogoArtefactos();
            expect(Array.isArray(catalogo)).toBe(true);
            expect(catalogo.length).toBeGreaterThanOrEqual(5);

            // Verificar que los artefactos esenciales existan
            const foco = catalogo.find(a => a.id_artefacto === 1);
            expect(foco).toBeDefined();
            expect(foco.potencia_nominal_w).toBe(20);

            const freidora = catalogo.find(a => a.id_artefacto === 8);
            expect(freidora).toBeDefined();
            expect(freidora.potencia_nominal_w).toBe(1500);
        });

        test('Debe calcular correctamente subtotales y total en Watts de múltiples artefactos', () => {
            const items = [
                { id_artefacto: 1, cantidad: 5 },  // 5 * 20W = 100W
                { id_artefacto: 8, cantidad: 1 }   // 1 * 1500W = 1500W
            ];
            const calculo = calcularPotenciaArtefactos(items);
            expect(calculo.total_w).toBe(1600);
            expect(calculo.total_kw).toBe(1.6);
            expect(calculo.items.length).toBe(2);
            expect(calculo.items[0].potencia_subtotal_w).toBe(100);
            expect(calculo.items[1].potencia_subtotal_w).toBe(1500);
        });

        test('Debe rechazar si la cantidad es menor o igual a cero', () => {
            expect(() => {
                calcularPotenciaArtefactos([{ id_artefacto: 1, cantidad: 0 }]);
            }).toThrow('id_artefacto válido y cantidad mayor a cero');
        });

        test('Debe rechazar artefactos con ID inexistente', () => {
            expect(() => {
                calcularPotenciaArtefactos([{ id_artefacto: 999, cantidad: 1 }]);
            }).toThrow('no existe en el catálogo oficial');
        });
    });

    describe('2. CRITERIO 1: Carga Permitida (12 kW + 1.5 kW = 13.5 kW)', () => {
        test('Dado un sector con 12 kW acumulados, Cuando un comerciante postula con 1.5 kW, Entonces el sistema acepta y actualiza a 13.5 kW', () => {
            // Configurar sector 1 con puestos
            // Puesto 1: Reserva A con 12 kW (12,000 W)
            db.reservas.push({
                id_reserva: 101,
                id_comerciante: 2,
                id_puesto: 1, // Pertenece a sector 1
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 12000 // 12.00 kW
            });

            // Verificar carga inicial del sector: 12 kW
            const cargaInicial = obtenerCargaSector(1);
            expect(cargaInicial.potencia_acumulada_kw).toBe(12.0);
            expect(cargaInicial.potencia_disponible_kw).toBe(3.0);

            // Puesto 2: Comerciante postula solicitando 1.5 kW (Freidora 1500 W)
            db.reservas.push({
                id_reserva: 102,
                id_comerciante: 1,
                id_puesto: 2, // Pertenece a sector 1
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            const resultado = declararCargaElectrica(102, [
                { id_artefacto: 8, cantidad: 1 } // Freidora: 1500 W = 1.5 kW
            ]);

            // Debe haber sido aceptado
            expect(resultado.exito).toBe(true);
            expect(resultado.potencia_declarada_kw).toBe(1.5);
            expect(resultado.sector_carga_actualizada_kw).toBe(13.5);

            // Verificar estado del sector en la base de datos
            const cargaFinal = obtenerCargaSector(1);
            expect(cargaFinal.potencia_acumulada_w).toBe(13500);
            expect(cargaFinal.potencia_acumulada_kw).toBe(13.5);
            expect(cargaFinal.potencia_disponible_kw).toBe(1.5);
            expect(cargaFinal.porcentaje_uso).toBe(90.0);
        });
    });

    describe('3. CRITERIO 2: Tope Superado por Normas de Defensa Civil (14.5 kW + 1.0 kW = 15.5 kW)', () => {
        test('Dado un sector con 14.5 kW acumulados, Cuando intenta postular con 1.0 kW (totalizaría 15.5 kW), Entonces el sistema rechaza la solicitud', () => {
            // Configurar sector 1 con 14.5 kW previos (14,500 W)
            db.reservas.push({
                id_reserva: 201,
                id_comerciante: 2,
                id_puesto: 1,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'AUTORIZADA',
                total_potencia_w: 14500 // 14.50 kW
            });

            // Verificar carga inicial: 14.5 kW
            const cargaInicial = obtenerCargaSector(1);
            expect(cargaInicial.potencia_acumulada_kw).toBe(14.5);
            expect(cargaInicial.potencia_disponible_kw).toBe(0.5);

            // Puesto 2: Comerciante intenta registrar 1.0 kW (Máquina de café 1000 W)
            db.reservas.push({
                id_reserva: 202,
                id_comerciante: 3,
                id_puesto: 2,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 0
            });

            // Debe lanzar la excepción con el mensaje oficial exacto
            expect(() => {
                declararCargaElectrica(202, [
                    { id_artefacto: 10, cantidad: 1 } // Máquina de café: 1000 W = 1.0 kW -> Totalizaría 15.5 kW
                ]);
            }).toThrow('Capacidad eléctrica máxima del sector alcanzada por normas de Defensa Civil. Solo puede postular en modalidad sin fluido eléctrico');

            // Verificar que la reserva del puesto 2 NO se haya modificado con carga
            const reservaPostIntento = db.reservas.find(r => r.id_reserva === 202);
            expect(reservaPostIntento.total_potencia_w).toBe(0);

            // El sector debe mantenerse en 14.5 kW
            const cargaInvariable = obtenerCargaSector(1);
            expect(cargaInvariable.potencia_acumulada_kw).toBe(14.5);
        });
    });

    describe('4. Casos Borde y Seguridad', () => {
        test('Permite actualizar una reserva reduciendo su consumo eléctrico', () => {
            // Reserva inicial con 1500 W
            db.reservas.push({
                id_reserva: 301,
                id_comerciante: 1,
                id_puesto: 1,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'PENDIENTE_PAGO',
                total_potencia_w: 1500
            });

            // El usuario cambia su declaración a solo 2 focos LED (40 W)
            const resultado = declararCargaElectrica(301, [
                { id_artefacto: 1, cantidad: 2 }
            ]);

            expect(resultado.exito).toBe(true);
            expect(resultado.potencia_declarada_w).toBe(40);
            expect(resultado.sector_carga_actualizada_kw).toBe(0.04);
        });

        test('Rechaza declarar energía sobre una reserva ya cancelada', () => {
            db.reservas.push({
                id_reserva: 401,
                id_comerciante: 1,
                id_puesto: 1,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() - 86400000),
                estado_reserva: 'CANCELADA',
                total_potencia_w: 0
            });

            expect(() => {
                declararCargaElectrica(401, [{ id_artefacto: 1, cantidad: 1 }]);
            }).toThrow('Solo se puede declarar carga eléctrica sobre reservas activas');
        });

        test('Soporta interoperabilidad de género en estado de reserva (AUTORIZADO y AUTORIZADA)', () => {
            // Reserva con estado 'AUTORIZADO' (masculino emitido tras validación TUPA FSAH-10)
            db.reservas.push({
                id_reserva: 501,
                id_comerciante: 4,
                id_puesto: 1,
                fecha_reserva: new Date(),
                fecha_vencimiento_24h: new Date(Date.now() + 86400000),
                estado_reserva: 'AUTORIZADO',
                total_potencia_w: 2000
            });

            const carga = obtenerCargaSector(1);
            expect(carga.potencia_acumulada_w).toBe(2000);
            expect(carga.potencia_acumulada_kw).toBe(2.0);

            // Permite actualizar carga en reserva con estado 'AUTORIZADO'
            const res = declararCargaElectrica(501, [{ id_artefacto: 1, cantidad: 5 }]); // 5 focos = 100 W
            expect(res.exito).toBe(true);
            expect(res.potencia_declarada_w).toBe(100);
        });
    });
});
