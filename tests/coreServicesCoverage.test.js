// ============================================================================
// PRUEBAS UNITARIAS DE COBERTURA INTEGRAL: SERVICIOS CORE Y CONEXIÓN (PATCH-008)
// ============================================================================

const { db, reiniciarCatastro } = require('../src/db');
const aclService = require('../src/services/aclService');
const auditoriaService = require('../src/services/auditoriaService');
const authService = require('../src/services/authService');
const reservaService = require('../src/services/reservaService');
const passwordService = require('../src/services/passwordService');

jest.mock('../src/db/connection', () => ({
    query: jest.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
    getClient: jest.fn(),
    getPool: jest.fn(),
    closePool: jest.fn().mockResolvedValue()
}));

const connection = require('../src/db/connection');

describe('PATCH-008: Cobertura de aclService, auditoriaService, reservaService, authService y connection.js', () => {
    beforeEach(() => {
        reiniciarCatastro();
        jest.clearAllMocks();
        connection.query.mockResolvedValue({ rows: [], rowCount: 0 });
    });

    afterAll(async () => {
        await auditoriaService.esperarSincronizacionesPendientes();
    });

    describe('aclService', () => {
        test('obtenerMatriz, togglePermiso, verificarPermiso, crearFuncionario y obtenerAuditoria', () => {
            const matriz = aclService.obtenerMatriz();
            expect(matriz.roles.length).toBeGreaterThanOrEqual(4);
            expect(matriz.permisos.length).toBeGreaterThan(0);
            expect(matriz.filas.length).toBe(matriz.roles.length);

            expect(aclService.verificarPermiso(1, 'PERMISO_INEXISTENTE')).toBe(false);
            expect(() => aclService.togglePermiso(999, 999)).toThrow(/No se encontró la celda/);
            expect(() => aclService.togglePermiso(1, 1)).toThrow(/no se puede revocar/);

            const toggled = aclService.togglePermiso(3, 13, 'superadmin');
            expect(toggled.nuevo_estado).toBe(false);
            // Restaurar
            const restored = aclService.togglePermiso(3, 13, 'superadmin');
            expect(restored.nuevo_estado).toBe(true);

            expect(() => aclService.crearFuncionario({
                nombres: 'Test', apellidos: 'Bad', id_rol: 4, area_municipal: 'X', cargo: 'Y'
            })).toThrow(/ADMIN_MUNICIPAL o FISCALIZADOR/);

            expect(() => aclService.crearFuncionario({
                nombres: 'Test', apellidos: 'Short', id_rol: 2, area_municipal: 'X', cargo: 'Y', password: '123'
            })).toThrow(/al menos 8 caracteres/);

            const nuevoAdm = aclService.crearFuncionario({
                nombres: 'Carlos', apellidos: 'Gomez', id_rol: 2, area_municipal: 'Rentas', cargo: 'Jefe'
            });
            expect(nuevoAdm.codigo_institucional).toMatch(/^ADM-\d{4}-\d{2}$/);
            expect(aclService.obtenerAuditoria().length).toBeGreaterThan(0);
        });
    });

    describe('auditoriaService', () => {
        test('registrarEvento, listarAuditoria con filtros y manejo de errores de adaptador PG', async () => {
            auditoriaService.setConnectionAdapter({
                query: jest.fn().mockRejectedValue(new Error('PG timeout simulado'))
            });

            auditoriaService.registrarEvento({
                usuario_responsable: 'ADM-TEST',
                modulo: 'CATASTRO',
                accion: 'TEST_FILTRO',
                detalle: 'Prueba de bitacora [CATASTRO]',
                ip_origen: '10.0.0.5'
            });

            await auditoriaService.esperarSincronizacionesPendientes();
            expect(auditoriaService.obtenerUltimoErrorSincronizacion()).toBeInstanceOf(Error);

            const filtradosMod = auditoriaService.listarAuditoria({ modulo: 'CATASTRO', limite: 10 });
            expect(filtradosMod.some(e => e.accion === 'TEST_FILTRO')).toBe(true);

            const filtradosBusq = auditoriaService.listarAuditoria({ busqueda: '10.0.0.5', limite: 10 });
            expect(filtradosBusq.some(e => e.accion === 'TEST_FILTRO')).toBe(true);

            auditoriaService.setConnectionAdapter(null);
        });
    });

    describe('reservaService', () => {
        test('reservarPuesto (errores), obtenerMiReserva y cancelarReserva', async () => {
            await expect(reservaService.reservarPuesto(999999, 1)).rejects.toThrow(/Puesto no encontrado/);

            const bloqueado = db.puestos.find(p => p.estado === 'BLOQUEADO') || db.puestos[0];
            const prevEstado = bloqueado.estado;
            bloqueado.estado = 'BLOQUEADO';
            await expect(reservaService.reservarPuesto(bloqueado.id_puesto, 1)).rejects.toThrow(/acaba de ser tomado/);
            bloqueado.estado = prevEstado;

            const disp = db.puestos.find(p => p.estado === 'DISPONIBLE');
            const res = await reservaService.reservarPuesto(disp.id_puesto, 1);
            expect(res.id_puesto).toBe(disp.id_puesto);

            const mia = await reservaService.obtenerMiReserva(1);
            expect(mia.id_puesto).toBe(disp.id_puesto);

            const cancel = await reservaService.cancelarReserva(1);
            expect(cancel.mensaje).toBeDefined();
            const cancelEmpty = await reservaService.cancelarReserva(1);
            expect(cancelEmpty.exito).toBe(false);
        });
    });

    describe('authService con mocks de PostgreSQL', () => {
        test('login exitoso con usuario scrypt desde PG (comerciante y funcionario) y resolverUsuarioActivo', async () => {
            const hash = await passwordService.hashearPassword('ClaveSegura2026#');

            // 1. Comerciante en PG
            connection.query
                .mockResolvedValueOnce({
                    rowCount: 1,
                    rows: [{
                        id_usuario: 700,
                        identificador: '71234567',
                        tipo_identificador: 'DNI_CIUDADANO',
                        password_hash: hash,
                        nombres: 'Lucia',
                        apellidos: 'Quispe',
                        email: 'lucia@test.pe',
                        id_rol: 4,
                        activo: true,
                        nombre_rol: 'COMERCIANTE'
                    }]
                })
                .mockResolvedValueOnce({
                    rowCount: 1,
                    rows: [{
                        id_comerciante: 700,
                        dni: '71234567',
                        telefono: '999888777',
                        direccion: 'Jr. Lima 100',
                        giro_comercial: 'TEXTILES',
                        condicion_sisfoh: 'NO_POBRE'
                    }]
                });

            const loginCom = await authService.login('71234567', 'ClaveSegura2026#');
            expect(loginCom.usuario.comerciante.id_comerciante).toBe(700);

            // 2. Funcionario en PG
            connection.query
                .mockResolvedValueOnce({
                    rowCount: 1,
                    rows: [{
                        id_usuario: 701,
                        identificador: 'ADM-2026-99',
                        tipo_identificador: 'CODIGO_INSTITUCIONAL',
                        password_hash: hash,
                        nombres: 'Mario',
                        apellidos: 'Rojas',
                        email: 'mario@muni.pe',
                        id_rol: 2,
                        activo: true,
                        nombre_rol: 'ADMIN_MUNICIPAL'
                    }]
                })
                .mockResolvedValueOnce({
                    rowCount: 1,
                    rows: [{
                        codigo_institucional: 'ADM-2026-99',
                        area_municipal: 'Gerencia',
                        cargo: 'Subgerente'
                    }]
                });

            const loginFunc = await authService.login('ADM-2026-99', 'ClaveSegura2026#');
            expect(loginFunc.usuario.funcionario.codigo_institucional).toBe('ADM-2026-99');

            // 3. resolverUsuarioActivo desde PG (activo, inactivo y no encontrado)
            connection.query.mockResolvedValueOnce({
                rowCount: 1,
                rows: [{ id_usuario: 700, identificador: '71234567', id_rol: 4, activo: true, tipo_identificador: 'DNI_CIUDADANO' }]
            });
            const act = await authService.resolverUsuarioActivo({ id_usuario: 700, identificador: '71234567' });
            expect(act.activo).toBe(true);

            connection.query.mockResolvedValueOnce({
                rowCount: 1,
                rows: [{ id_usuario: 700, identificador: '71234567', id_rol: 4, activo: false, tipo_identificador: 'DNI_CIUDADANO' }]
            });
            const inact = await authService.resolverUsuarioActivo({ id_usuario: 700, identificador: '71234567' });
            expect(inact.activo).toBe(false);
        });
    });

    describe('src/db/connection.js ciclo completo de pool', () => {
        test('getPool, query, getClient y closePool con guardia de cierre concurrente', async () => {
            await jest.isolateModulesAsync(async () => {
                jest.dontMock('../src/db/connection');
                const mockClient = { release: jest.fn(), query: jest.fn() };
                const mockPoolInstance = {
                    on: jest.fn(),
                    query: jest.fn().mockResolvedValue({ rows: [{ ok: 1 }], rowCount: 1 }),
                    connect: jest.fn().mockResolvedValue(mockClient),
                    end: jest.fn().mockResolvedValue()
                };
                jest.doMock('pg', () => ({
                    Pool: jest.fn(() => mockPoolInstance)
                }));

                const realConn = require('../src/db/connection');
                const pool = realConn.getPool();
                expect(pool).toBe(mockPoolInstance);

                const qRes = await realConn.query('SELECT 1', []);
                expect(qRes.rowCount).toBe(1);

                const cli = await realConn.getClient();
                expect(cli).toBe(mockClient);

                // Cierre concurrente reutiliza la misma promesa
                const p1 = realConn.closePool();
                const p2 = realConn.closePool();
                await Promise.all([p1, p2]);
                expect(mockPoolInstance.end).toHaveBeenCalledTimes(1);
            });
        });
    });
});
