// ============================================================================
// SUITE DE PRUEBAS DE INTEGRACION: ENDPOINTS DE COMERCIANTES (FSAH-15)
// Historia: FSAH-6 (HU-03) | Subtarea: FSAH-15
// Modulo: Empadronamiento Digital Ciudadano
// ============================================================================

const app = require('../../server');
const connection = require('../../src/db/connection');
const { query, closePool } = connection;
const { MENSAJE_DNI_DUPLICADO } = require('../../src/services/comercianteService');

describe('FSAH-15: Pruebas Funcionales e Integradas de Endpoints HTTP', () => {
    jest.setTimeout(30000);

    let server;
    let baseUrl;
    let dbVerificada = false;
    const idsUsuariosCreados = new Set();

    beforeAll(async () => {
        // Verificacion estricta de base de datos
        const resDb = await query('SELECT current_database() AS db;');
        if (resDb.rows[0].db !== 'feriasegura_test') {
            throw new Error(`[SEGURIDAD] Base de datos no autorizada: ${resDb.rows[0].db}. Solo se permite feriasegura_test.`);
        }
        dbVerificada = true;

        // Iniciar servidor HTTP en puerto efimero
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

        // Limpieza selectiva y segura
        try {
            if (dbVerificada && idsUsuariosCreados.size > 0) {
                const resDb = await query('SELECT current_database() AS db;');
                if (resDb.rows[0].db === 'feriasegura_test') {
                    const ids = Array.from(idsUsuariosCreados);
                    await query('DELETE FROM comerciantes WHERE id_usuario = ANY($1::int[]);', [ids]);
                    await query('DELETE FROM usuarios WHERE id_usuario = ANY($1::int[]);', [ids]);
                }
            }
        } catch (err) {
            console.error('[ERROR] Error durante la limpieza:', err.message);
        } finally {
            await closePool();
        }
    });

    // ------------------------------------------------------------------------
    // PRUEBAS DE GET /api/comerciantes/validar-dni/:dni
    // ------------------------------------------------------------------------
    describe('GET /api/comerciantes/validar-dni/:dni', () => {
        test('Caso 1: DNI disponible retorna HTTP 200 con disponible=true y sin datos personales', async () => {
            const res = await fetch(`${baseUrl}/api/comerciantes/validar-dni/79998811`);
            const data = await res.json();

            expect(res.status).toBe(200);
            expect(data.ok).toBe(true);
            expect(data.disponible).toBe(true);
            expect(data.mensaje).toContain('disponible');

            // Privacidad garantizada: no debe retornar campos personales
            expect(data.nombres).toBeUndefined();
            expect(data.apellidos).toBeUndefined();
            expect(data.telefono).toBeUndefined();
            expect(data.direccion).toBeUndefined();
        });

        test('Caso 2: DNI con formato invalido retorna HTTP 400 y mensaje claro', async () => {
            const res = await fetch(`${baseUrl}/api/comerciantes/validar-dni/1234`);
            const data = await res.json();

            expect(res.status).toBe(400);
            expect(data.ok).toBe(false);
            expect(data.disponible).toBe(false);
            expect(data.error).toContain('exactamente de 8 dígitos');
        });

        test('Caso 3: DNI con letras retorna HTTP 400', async () => {
            const res = await fetch(`${baseUrl}/api/comerciantes/validar-dni/4587A234`);
            const data = await res.json();

            expect(res.status).toBe(400);
            expect(data.ok).toBe(false);
            expect(data.disponible).toBe(false);
        });
    });

    // ------------------------------------------------------------------------
    // PRUEBAS DE POST /api/comerciantes/registro
    // ------------------------------------------------------------------------
    describe('POST /api/comerciantes/registro', () => {
        const dniRegistroValido = '87771122';

        test('Caso 4: Rechazo con HTTP 400 cuando faltan datos obligatorios o estan vacios', async () => {
            const res = await fetch(`${baseUrl}/api/comerciantes/registro`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    dni: '87771122',
                    nombres: '',
                    apellidos: 'Vallejo',
                    telefono: '966000111',
                    direccion: 'Jr. Sol 123',
                    giro_comercial: 'ARTESANIAS',
                    password: 'ClaveSegura2026#Huamanga'
                })
            });
            const data = await res.json();

            expect(res.status).toBe(400);
            expect(data.ok).toBe(false);
            expect(data.error).toContain('nombres');
        });

        test('Caso 5: Rechazo con HTTP 400 ante giro comercial no permitido', async () => {
            const res = await fetch(`${baseUrl}/api/comerciantes/registro`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    dni: '87771122',
                    nombres: 'César',
                    apellidos: 'Vallejo',
                    telefono: '966000111',
                    direccion: 'Jr. Sol 123',
                    giro_comercial: 'PIROTECNIA_PROHIBIDA',
                    password: 'ClaveSegura2026#Huamanga'
                })
            });
            const data = await res.json();

            expect(res.status).toBe(400);
            expect(data.ok).toBe(false);
            expect(data.error).toContain('giro comercial');
        });

        test('Caso 6: Rechazo con HTTP 400 ante contraseña menor a 15 caracteres', async () => {
            const res = await fetch(`${baseUrl}/api/comerciantes/registro`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    dni: '87771122',
                    nombres: 'César',
                    apellidos: 'Vallejo',
                    telefono: '966000111',
                    direccion: 'Jr. Sol 123',
                    giro_comercial: 'ARTESANIAS',
                    password: 'corta'
                })
            });
            const data = await res.json();

            expect(res.status).toBe(400);
            expect(data.ok).toBe(false);
            expect(data.error).toContain('al menos 15 caracteres');
        });

        test('Caso 7: Registro exitoso con HTTP 201 y persistencia real en PostgreSQL', async () => {
            const payload = {
                dni: dniRegistroValido,
                nombres: 'César Abraham',
                apellidos: 'Vallejo Mendoza',
                telefono: '966554433',
                direccion: 'Jr. 28 de Julio 450',
                giro_comercial: 'ARTESANIAS',
                password: 'PasswordSegura2026#Huamanga'
            };

            const res = await fetch(`${baseUrl}/api/comerciantes/registro`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();

            expect(res.status).toBe(201);
            expect(data.ok).toBe(true);
            expect(data.mensaje).toContain('exitosamente');
            expect(data.data.id_comerciante).toBeGreaterThan(0);
            expect(data.data.id_usuario).toBeGreaterThan(0);
            expect(data.data.dni).toBe(dniRegistroValido);
            expect(data.data.condicion_sisfoh).toBe('NO_EVALUADO');

            idsUsuariosCreados.add(data.data.id_usuario);

            // Verificacion directa en PostgreSQL
            const userCheck = await query('SELECT identificador, tipo_identificador FROM usuarios WHERE id_usuario = $1;', [data.data.id_usuario]);
            expect(userCheck.rowCount).toBe(1);
            expect(userCheck.rows[0].identificador).toBe(dniRegistroValido);

            const comCheck = await query('SELECT dni, condicion_sisfoh FROM comerciantes WHERE id_usuario = $1;', [data.data.id_usuario]);
            expect(comCheck.rowCount).toBe(1);
            expect(comCheck.rows[0].dni).toBe(dniRegistroValido);
            expect(comCheck.rows[0].condicion_sisfoh).toBe('NO_EVALUADO');
        });

        test('Caso 8: Rechazo con HTTP 409 y mensaje exacto de Jira ante DNI activo duplicado', async () => {
            const payloadDuplicado = {
                dni: dniRegistroValido, // Mismo DNI ya registrado
                nombres: 'Intento',
                apellidos: 'Duplicado',
                telefono: '966999888',
                direccion: 'Av. Universitaria 100',
                giro_comercial: 'BAZAR',
                password: 'OtraClaveSegura2026#Huamanga'
            };

            const res = await fetch(`${baseUrl}/api/comerciantes/registro`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payloadDuplicado)
            });
            const data = await res.json();

            expect(res.status).toBe(409);
            expect(data.ok).toBe(false);
            expect(data.code).toBe('DUPLICATE_DNI');
            expect(data.error).toBe(MENSAJE_DNI_DUPLICADO);
            expect(data.error).toBe('El DNI ingresado ya cuenta con un registro activo en el sistema');
        });

        test('Caso 9: Endpoint validar-dni detecta el DNI recien registrado y reporta disponible=false', async () => {
            const res = await fetch(`${baseUrl}/api/comerciantes/validar-dni/${dniRegistroValido}`);
            const data = await res.json();

            expect(res.status).toBe(200);
            expect(data.ok).toBe(true);
            expect(data.disponible).toBe(false);
            expect(data.code).toBe('DUPLICATE_DNI');
            expect(data.error).toBe('El DNI ingresado ya cuenta con un registro activo en el sistema');
            expect(data.nombres).toBeUndefined();
        });

        test('Caso 10: Rechazo con HTTP 409 cuando la cuenta asociada al DNI esta inactiva', async () => {
            const dniInactivoEndpoint = '86667788';
            const rolRes = await query("SELECT id_rol FROM roles WHERE nombre_rol = 'COMERCIANTE' LIMIT 1;");
            const idRol = rolRes.rows[0].id_rol;

            const userInsert = await query(`
                INSERT INTO usuarios (
                    identificador, tipo_identificador, password_hash, nombres, apellidos, id_rol, activo
                ) VALUES (
                    $1, 'DNI_CIUDADANO', 'hash_antiguo', 'Inactivo', 'Endpoint', $2, FALSE
                ) RETURNING id_usuario;
            `, [dniInactivoEndpoint, idRol]);

            idsUsuariosCreados.add(userInsert.rows[0].id_usuario);

            const res = await fetch(`${baseUrl}/api/comerciantes/registro`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    dni: dniInactivoEndpoint,
                    nombres: 'Intento',
                    apellidos: 'Inactivo',
                    telefono: '966123456',
                    direccion: 'Jr. Grau 500',
                    giro_comercial: 'GASTRONOMIA',
                    password: 'ClaveSegura2026#Huamanga'
                })
            });
            const data = await res.json();

            expect(res.status).toBe(409);
            expect(data.ok).toBe(false);
            expect(data.code).toBe('INACTIVE_ACCOUNT');
            expect(data.error).toContain('inactiva');
        });

        test('Caso 11: Endpoint validar-dni reporta cuenta inactiva con disponible=false y code INACTIVE_ACCOUNT', async () => {
            const res = await fetch(`${baseUrl}/api/comerciantes/validar-dni/86667788`);
            const data = await res.json();

            expect(res.status).toBe(200);
            expect(data.ok).toBe(true);
            expect(data.disponible).toBe(false);
            expect(data.code).toBe('INACTIVE_ACCOUNT');
            expect(data.error).toContain('inactiva');
        });

        test('Caso 12: Limitacion de solicitudes (Rate Limiter) responde HTTP 429 ante rafaga de consultas', async () => {
            // Realizar solicitudes hasta superar el limite de 30 por minuto
            const promesas = [];
            for (let i = 0; i < 35; i++) {
                promesas.push(fetch(`${baseUrl}/api/comerciantes/validar-dni/70000001`));
            }
            const respuestas = await Promise.all(promesas);
            const respuestas429 = respuestas.filter(r => r.status === 429);

            expect(respuestas429.length).toBeGreaterThan(0);
            const data429 = await respuestas429[0].json();
            expect(data429.ok).toBe(false);
            expect(data429.error).toContain('Demasiadas consultas');
        });

        test('Caso 13: Limitacion de solicitudes en POST /registro responde HTTP 429 ante rafaga superior a 10 solicitudes', async () => {
            const promesas = [];
            for (let i = 0; i < 12; i++) {
                promesas.push(fetch(`${baseUrl}/api/comerciantes/registro`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ dni: '123' })
                }));
            }
            const respuestas = await Promise.all(promesas);
            const respuestas429 = respuestas.filter(r => r.status === 429);

            expect(respuestas429.length).toBeGreaterThan(0);
            const data429 = await respuestas429[0].json();
            expect(data429.ok).toBe(false);
            expect(data429.error).toContain('Demasiadas solicitudes de registro');
        });
    });
});
