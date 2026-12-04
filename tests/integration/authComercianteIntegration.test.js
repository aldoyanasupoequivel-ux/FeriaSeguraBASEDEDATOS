// ============================================================================
// SUITE DE PRUEBAS DE INTEGRACION: AUTENTICACION Y ACCESO DE COMERCIANTES (FSAH-15 / FSAH-4 / FSAH-7)
// Valida el flujo completo de inicio de sesion con DNI y scrypt en PostgreSQL,
// generacion de token con id_comerciante, verificacion ACL y reserva ferial.
// ============================================================================

const app = require('../../server');
const connection = require('../../src/db/connection');
const { query, closePool } = connection;
const { db, inicializarMatrizACL } = require('../../src/db');
const catastroService = require('../../src/services/catastroService');
const auditoriaService = require('../../src/services/auditoriaService');

describe('FSAH-15: Integracion de Autenticacion y Rol COMERCIANTE en PostgreSQL', () => {
    jest.setTimeout(30000);

    let server;
    let baseUrl;
    let dbVerificada = false;
    const testDni = '84445566';
    let idUsuarioCreado = null;
    let idComercianteCreado = null;
    let tokenComerciante = null;
    let idFeriaFixture = null;
    let idSectorFixture = null;
    let idPuestoFixture1 = null;
    let idPuestoFixture2 = null;
    const sufijoFixture = Date.now().toString().slice(-5);

    beforeAll(async () => {
        // 1. Verificacion estricta de base de datos
        const resDb = await query('SELECT current_database() AS db;');
        if (resDb.rows[0].db !== 'feriasegura_test') {
            throw new Error(`[SEGURIDAD] Base de datos no autorizada: ${resDb.rows[0].db}. Solo se permite feriasegura_test.`);
        }
        dbVerificada = true;

        // 2. Limpieza defensiva previa en PostgreSQL y en memoria
        await query('DELETE FROM comerciantes WHERE dni = $1;', [testDni]);
        await query('DELETE FROM usuarios WHERE identificador = $1;', [testDni]);
        inicializarMatrizACL();

        // 3. Crear fixtures deterministas de Feria, Sector y 2 Puestos DISPONIBLES (sin IDs fijos)
        const feriaFixture = catastroService.crearFeria({
            nombre: `Feria Integracion Auth ${sufijoFixture}`,
            ordenanza_municipal: `OM-AUTH-${sufijoFixture}`,
            fecha_inicio: '2026-12-01',
            fecha_fin: '2026-12-31',
            giro_comercial: 'ARTESANIAS'
        });
        idFeriaFixture = feriaFixture.id_feria;

        const sectorFixture = (db.sectores || []).find(s => s.id_feria === idFeriaFixture);
        idSectorFixture = sectorFixture ? sectorFixture.id_sector : 1;

        const puesto1 = catastroService.crearPuesto({
            id_sector: idSectorFixture,
            codigo_puesto: `AUTH-${sufijoFixture}-01`,
            precio_tupa: 45.00,
            descripcion: 'Puesto disponible 1 para prueba de integracion'
        });
        const puesto2 = catastroService.crearPuesto({
            id_sector: idSectorFixture,
            codigo_puesto: `AUTH-${sufijoFixture}-02`,
            precio_tupa: 45.00,
            descripcion: 'Puesto disponible 2 para prueba anti-acaparamiento'
        });
        idPuestoFixture1 = puesto1.id_puesto;
        idPuestoFixture2 = puesto2.id_puesto;
        await catastroService.esperarSincronizacionesPendientes();

        // 4. Iniciar servidor HTTP en puerto efimero
        await new Promise((resolve) => {
            server = app.listen(0, () => {
                const port = server.address().port;
                baseUrl = `http://127.0.0.1:${port}`;
                resolve();
            });
        });
    });

    afterAll(async () => {
        // Cerrar servidor HTTP
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }

        // Limpieza de datos ficticios en PostgreSQL
        try {
            if (dbVerificada && idUsuarioCreado) {
                await query('DELETE FROM comerciantes WHERE id_usuario = $1;', [idUsuarioCreado]);
                await query('DELETE FROM usuarios WHERE id_usuario = $1;', [idUsuarioCreado]);
            }
            if (dbVerificada && idPuestoFixture1) {
                await query('DELETE FROM puestos WHERE id_puesto IN ($1, $2);', [idPuestoFixture1, idPuestoFixture2]);
            }
            if (dbVerificada && idFeriaFixture) {
                await query('DELETE FROM ferias WHERE id_feria = $1;', [idFeriaFixture]);
            }
        } catch (err) {
            console.error('[ERROR] Error durante la limpieza de BD:', err.message);
        } finally {
            // Limpieza de estado en memoria de reservas, puestos, sectores y ferias de prueba
            if (db.reservas) {
                db.reservas = db.reservas.filter(
                    r => r.id_comerciante !== idComercianteCreado &&
                         r.id_puesto !== idPuestoFixture1 &&
                         r.id_puesto !== idPuestoFixture2
                );
            }
            if (db.puestos) {
                db.puestos = db.puestos.filter(p => p.id_puesto !== idPuestoFixture1 && p.id_puesto !== idPuestoFixture2);
            }
            if (db.sectores && idSectorFixture) {
                db.sectores = db.sectores.filter(s => s.id_sector !== idSectorFixture);
            }
            if (db.ferias && idFeriaFixture) {
                db.ferias = db.ferias.filter(f => f.id_feria !== idFeriaFixture);
            }

            await catastroService.esperarSincronizacionesPendientes();
            await auditoriaService.esperarSincronizacionesPendientes();
            await closePool();
        }
    });

    test('Caso 1: Registro exitoso de comerciante via POST /api/comerciantes/registro', async () => {
        const res = await fetch(`${baseUrl}/api/comerciantes/registro`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                dni: testDni,
                nombres: 'Saturnino',
                apellidos: 'Huaman Quispe',
                telefono: '966554433',
                direccion: 'Jr. Asamblea 340, Huamanga',
                giro_comercial: 'ARTESANIAS',
                password: 'PasswordSegura2026#Huamanga'
            })
        });

        const data = await res.json();
        expect(res.status).toBe(201);
        expect(data.ok).toBe(true);
        expect(data.data).toBeDefined();
        expect(data.data.dni).toBe(testDni);
        expect(data.data.giro_comercial).toBe('ARTESANIAS');

        idUsuarioCreado = data.data.id_usuario;
        idComercianteCreado = data.data.id_comerciante;
        expect(idUsuarioCreado).toBeGreaterThan(0);
        expect(idComercianteCreado).toBeGreaterThan(0);
    });

    test('Caso 2: Login exitoso en POST /api/auth/login con DNI y contrasena scrypt valida', async () => {
        const res = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                identificador: testDni,
                password: 'PasswordSegura2026#Huamanga'
            })
        });

        const data = await res.json();
        expect(res.status).toBe(200);
        expect(data.ok).toBe(true);
        expect(data.data.token).toBeDefined();

        const usuario = data.data.usuario;
        expect(usuario.identificador).toBe(testDni);
        expect(usuario.id_rol).toBe(4);
        expect(usuario.rol).toBe('COMERCIANTE');
        expect(usuario.tipo_identificador).toBe('DNI_CIUDADANO');
        expect(usuario.nombre_completo).toBe('Saturnino Huaman Quispe');
        expect(usuario.comerciante).toBeDefined();
        expect(usuario.comerciante.id_comerciante).toBe(idComercianteCreado);
        expect(usuario.comerciante.dni).toBe(testDni);

        // Permisos efectivos de la Matriz ACL
        expect(data.data.permisos).toContain('PUESTO_POSTULAR');
        expect(data.data.permisos).toContain('COMERCIANTE_REGISTRAR');

        // Token firmado (header.payload.signature) contiene id_comerciante
        tokenComerciante = data.data.token;
        const partesToken = tokenComerciante.split('.');
        expect(partesToken.length).toBe(3);
        const payloadToken = JSON.parse(Buffer.from(partesToken[1], 'base64url').toString('utf8'));
        expect(payloadToken.id_rol).toBe(4);
        expect(payloadToken.id_comerciante).toBe(idComercianteCreado);
    });

    test('Caso 3: Rechazo en POST /api/auth/login con contrasena errada (HTTP 400)', async () => {
        const res = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                identificador: testDni,
                password: 'ClaveTotalmenteIncorrecta999#'
            })
        });

        const data = await res.json();
        expect(res.status).toBe(400);
        expect(data.ok).toBe(false);
        expect(data.error).toContain('Credenciales incorrectas');
    });

    test('Caso 4: Rechazo en POST /api/auth/login si la cuenta esta inactiva en PostgreSQL', async () => {
        // Desactivar temporalmente la cuenta en PostgreSQL
        await query('UPDATE usuarios SET activo = FALSE WHERE id_usuario = $1;', [idUsuarioCreado]);

        const res = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                identificador: testDni,
                password: 'PasswordSegura2026#Huamanga'
            })
        });

        const data = await res.json();
        expect(res.status).toBe(400);
        expect(data.ok).toBe(false);
        expect(data.error).toContain('inhabilitada');

        // Restaurar estado activo
        await query('UPDATE usuarios SET activo = TRUE WHERE id_usuario = $1;', [idUsuarioCreado]);
    });

    test('Caso 5: Acceso autorizado al modulo de reservas POST /api/reservas con token de comerciante (HTTP 201)', async () => {
        const puesto1 = db.puestos.find(p => p.id_puesto === idPuestoFixture1);
        expect(puesto1).toBeDefined();
        puesto1.estado = 'DISPONIBLE';

        const res = await fetch(`${baseUrl}/api/reservas`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${tokenComerciante}`
            },
            body: JSON.stringify({
                id_puesto: idPuestoFixture1
            })
        });

        const data = await res.json();
        expect(res.status).toBe(201);
        expect(data.exito).toBe(true);
        expect(data.id_puesto).toBe(idPuestoFixture1);
        expect(data.id_comerciante).toBe(idComercianteCreado);
        expect(data.mensaje).toContain('Reserva confirmada exitosamente');
    });

    test('Caso 6: Regla anti-acaparamiento rechaza segunda reserva del mismo comerciante (HTTP 400)', async () => {
        const res = await fetch(`${baseUrl}/api/reservas`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${tokenComerciante}`
            },
            body: JSON.stringify({
                id_puesto: idPuestoFixture2
            })
        });

        const data = await res.json();
        expect(res.status).toBe(400);
        expect(data.codigo).toBe('LIMITE_PUESTO_EXCEDIDO');
        expect(data.error).toContain('Límite alcanzado');
    });

    test('Caso 7: Compatibilidad estricta con cuentas semilla demo autorizadas', async () => {
        // 1. Superadmin
        const resSuper = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identificador: 'superadmin', password: 'Admin2026#' })
        });
        const dataSuper = await resSuper.json();
        expect(resSuper.status).toBe(200);
        expect(dataSuper.data.usuario.rol).toBe('SUPERADMIN');

        // 2. Administrador Municipal
        const resAdmin = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identificador: 'ADM-2026-01', password: 'Muni2026#' })
        });
        const dataAdmin = await resAdmin.json();
        expect(resAdmin.status).toBe(200);
        expect(dataAdmin.data.usuario.rol).toBe('ADMIN_MUNICIPAL');

        // 3. Fiscalizador
        const resFis = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identificador: 'FIS-2026-05', password: 'Muni2026#' })
        });
        const dataFis = await resFis.json();
        expect(resFis.status).toBe(200);
        expect(dataFis.data.usuario.rol).toBe('FISCALIZADOR');

        // 4. Comerciante Semilla Demo
        const resDemoCom = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identificador: '45871234', password: 'Muni2026#' })
        });
        const dataDemoCom = await resDemoCom.json();
        expect(resDemoCom.status).toBe(200);
        expect(dataDemoCom.data.usuario.rol).toBe('COMERCIANTE');
    });
});
