// ============================================================================
// SUITE DE PRUEBAS DE INTEGRACION: PERSISTENCIA TRANSACCIONAL EN POSTGRESQL
// Historia: FSAH-6 (HU-03) | Subtarea: FSAH-15
// Modulo: Empadronamiento Digital Ciudadano
// Entorno: PostgreSQL 16 (feriasegura_test)
// ============================================================================

const connection = require('../../src/db/connection');
const { query, getClient, closePool } = connection;
const {
    registrarComerciante,
    obtenerPorDni,
    existeDni,
    MENSAJE_DNI_DUPLICADO
} = require('../../src/services/comercianteService');
const { verificarPassword } = require('../../src/services/passwordService');

describe('FSAH-15: Pruebas de Integracion con PostgreSQL Real (Docker)', () => {
    // Configurar timeout extendido para derivacion criptografica OWASP (scrypt N=131072)
    jest.setTimeout(30000);

    // Registro de IDs creados durante las pruebas para limpieza estricta y segura
    const idsUsuariosCreados = new Set();
    let dbVerificada = false;

    // Verificacion de seguridad: Jamas ejecutar contra bases de datos que no sean feriasegura_test
    beforeAll(async () => {
        const resDb = await query('SELECT current_database() AS db;');
        const dbActual = resDb.rows[0].db;
        if (dbActual !== 'feriasegura_test') {
            throw new Error(`[SEGURIDAD] Base de datos no autorizada: ${dbActual}. Solo se permite feriasegura_test.`);
        }
        dbVerificada = true;
    });

    // Limpieza selectiva: se eliminan unicamente los registros generados en esta suite
    // Proteccion estricta: NO realizar limpiezas si falla la comprobacion de feriasegura_test
    afterAll(async () => {
        try {
            if (!dbVerificada) {
                return;
            }
            const resDb = await query('SELECT current_database() AS db;');
            if (resDb.rows[0].db !== 'feriasegura_test') {
                return;
            }
            if (idsUsuariosCreados.size > 0) {
                const ids = Array.from(idsUsuariosCreados);
                await query('DELETE FROM comerciantes WHERE id_usuario = ANY($1::int[]);', [ids]);
                await query('DELETE FROM usuarios WHERE id_usuario = ANY($1::int[]);', [ids]);
            }
        } catch (err) {
            console.error('[ERROR] Error durante la limpieza de datos de prueba:', err.message);
        } finally {
            await closePool();
        }
    });

    test('Caso 1: Conexion real exitosa de Node.js mediante el driver pg hacia feriasegura_test', async () => {
        const res = await query('SELECT 1 AS conectado, current_database() AS db, current_user AS usuario;');
        expect(res.rows[0].conectado).toBe(1);
        expect(res.rows[0].db).toBe('feriasegura_test');
        expect(res.rows[0].usuario).toBe('postgres');
    });

    test('Caso 2: Registro exitoso y atomico de usuario y ficha de comerciante en PostgreSQL', async () => {
        const datos = {
            dni: '81112233',
            nombres: 'Roberto',
            apellidos: 'Quispe Huamán',
            telefono: '966114477',
            direccion: 'Jr. Asamblea 345',
            giro_comercial: 'ARTESANIAS',
            password: 'ClaveSegura2026#Huamanga'
        };

        const resultado = await registrarComerciante(datos);
        idsUsuariosCreados.add(resultado.id_usuario);

        expect(resultado.id_comerciante).toBeGreaterThan(0);
        expect(resultado.id_usuario).toBeGreaterThan(0);
        expect(resultado.dni).toBe('81112233');
        expect(resultado.giro_comercial).toBe('ARTESANIAS');
        expect(resultado.condicion_sisfoh).toBe('NO_EVALUADO');
        expect(resultado.fecha_empadronamiento).toBeDefined();
    });

    test('Caso 3: Verificacion de integridad referencial: ambas tablas contienen el mismo DNI', async () => {
        const dni = '81112233';
        const resUser = await query('SELECT identificador FROM usuarios WHERE identificador = $1;', [dni]);
        const resComerciante = await query('SELECT dni FROM comerciantes WHERE dni = $1;', [dni]);

        expect(resUser.rowCount).toBe(1);
        expect(resComerciante.rowCount).toBe(1);
        expect(resUser.rows[0].identificador).toBe(dni);
        expect(resComerciante.rows[0].dni).toBe(dni);
    });

    test('Caso 4: Asignacion correcta del rol COMERCIANTE en la cuenta de usuario', async () => {
        const dni = '81112233';
        const res = await query(`
            SELECT u.tipo_identificador, r.nombre_rol
            FROM usuarios u
            INNER JOIN roles r ON u.id_rol = r.id_rol
            WHERE u.identificador = $1;
        `, [dni]);

        expect(res.rows[0].tipo_identificador).toBe('DNI_CIUDADANO');
        expect(res.rows[0].nombre_rol).toBe('COMERCIANTE');
    });

    test('Caso 5: Confirmacion de que la contraseña no se almacena en texto plano (scrypt OWASP)', async () => {
        const dni = '81112233';
        const res = await query('SELECT password_hash FROM usuarios WHERE identificador = $1;', [dni]);
        const hashAlmacenado = res.rows[0].password_hash;

        expect(hashAlmacenado).not.toBe('ClaveSegura2026#Huamanga');
        expect(hashAlmacenado.startsWith('scrypt$v=1$n=131072$r=8$p=1$')).toBe(true);

        const coincide = await verificarPassword('ClaveSegura2026#Huamanga', hashAlmacenado);
        expect(coincide).toBe(true);

        const coincideErroneo = await verificarPassword('ClaveFalsa999#TotalmenteDistinta', hashAlmacenado);
        expect(coincideErroneo).toBe(false);
    });

    test('Caso 6: Rechazo estricto ante intento de registrar un DNI duplicado', async () => {
        const datosDuplicados = {
            dni: '81112233', // DNI ya registrado en Caso 2
            nombres: 'Otro',
            apellidos: 'Comerciante',
            telefono: '966998877',
            direccion: 'Jr. Callao 100',
            giro_comercial: 'TEXTILES',
            password: 'OtraClaveSegura1#Huamanga'
        };

        await expect(registrarComerciante(datosDuplicados)).rejects.toThrow(MENSAJE_DNI_DUPLICADO);
    });

    test('Caso 7: Rechazo controlado cuando el DNI pertenece a un usuario preexistente sin ficha', async () => {
        // DNI semilla de FSAH-4 presente en usuarios pero sin registro en comerciantes
        const datosSemilla = {
            dni: '45871234',
            nombres: 'Rosa',
            apellidos: 'Gutiérrez Prado',
            telefono: '966554433',
            direccion: 'Jr. Cusco 200',
            giro_comercial: 'GASTRONOMIA',
            password: 'PasswordRosa2026#Segura'
        };

        await expect(registrarComerciante(datosSemilla)).rejects.toThrow(
            'El DNI ingresado ya se encuentra registrado como usuario del sistema. Requiere asociar la ficha mediante un flujo autenticado.'
        );
    });

    test('Caso 8: Concurrencia de solicitudes: dos registros simultaneos con el mismo DNI solo completan uno', async () => {
        const dniConcurrente = '82223344';
        const datosA = {
            dni: dniConcurrente,
            nombres: 'Concurrente Uno',
            apellidos: 'Prueba Uno',
            telefono: '966111111',
            direccion: 'Av. Los Libertadores 101',
            giro_comercial: 'BAZAR',
            password: 'ClaveConcurrente1#Huamanga'
        };
        const datosB = {
            dni: dniConcurrente,
            nombres: 'Concurrente Dos',
            apellidos: 'Prueba Dos',
            telefono: '966222222',
            direccion: 'Av. Los Libertadores 102',
            giro_comercial: 'BAZAR',
            password: 'ClaveConcurrente2#Huamanga'
        };

        const resultados = await Promise.allSettled([
            registrarComerciante(datosA),
            registrarComerciante(datosB)
        ]);

        const exitosos = resultados.filter(r => r.status === 'fulfilled');
        const rechazados = resultados.filter(r => r.status === 'rejected');

        expect(exitosos.length).toBe(1);
        expect(rechazados.length).toBe(1);

        idsUsuariosCreados.add(exitosos[0].value.id_usuario);
        expect(rechazados[0].reason.message).toContain(MENSAJE_DNI_DUPLICADO);

        // Confirmar en la base de datos que existe exactamente un usuario y un comerciante
        const checkUser = await query('SELECT count(*) AS total FROM usuarios WHERE identificador = $1;', [dniConcurrente]);
        const checkComerciante = await query('SELECT count(*) AS total FROM comerciantes WHERE dni = $1;', [dniConcurrente]);
        expect(parseInt(checkUser.rows[0].total, 10)).toBe(1);
        expect(parseInt(checkComerciante.rows[0].total, 10)).toBe(1);
    });

    test('Caso 9: ROLLBACK real del servicio si falla la creacion de la ficha tras insertar el usuario', async () => {
        const dniRollback = '83334455';
        const datosRollback = {
            dni: dniRollback,
            nombres: 'Prueba',
            apellidos: 'Rollback Servicio',
            telefono: '966001122',
            direccion: 'Jr. Bellido 500',
            giro_comercial: 'TEXTILES',
            password: 'PasswordRollback2026#Huamanga'
        };

        const originalGetClient = connection.getClient;
        let clienteObtenido = null;
        let queryOriginal = null;

        connection.getClient = async () => {
            const realClient = await originalGetClient();
            clienteObtenido = realClient;
            queryOriginal = realClient.query;

            realClient.query = async function (config, values, callback) {
                const queryText = (typeof config === 'string') ? config : (config && config.text ? config.text : '');
                if (queryText.includes('INSERT INTO comerciantes')) {
                    throw new Error('Fallo simulado en insercion de comerciante para verificar ROLLBACK transaccional.');
                }
                return await queryOriginal.apply(this, arguments);
            };

            return realClient;
        };

        try {
            await expect(registrarComerciante(datosRollback)).rejects.toThrow(
                'Fallo simulado en insercion de comerciante para verificar ROLLBACK transaccional.'
            );
        } finally {
            connection.getClient = originalGetClient;
            if (clienteObtenido && queryOriginal) {
                clienteObtenido.query = queryOriginal;
            }
        }

        // Confirmar en PostgreSQL que la cuenta de usuario fue revertida y no quedo huérfana
        const userCheck = await query('SELECT 1 FROM usuarios WHERE identificador = $1;', [dniRollback]);
        expect(userCheck.rowCount).toBe(0);

        // Confirmar que tampoco existe comerciante
        const comercianteCheck = await query('SELECT 1 FROM comerciantes WHERE dni = $1;', [dniRollback]);
        expect(comercianteCheck.rowCount).toBe(0);
    });

    test('Caso 10: Confirmacion de que no existen cuentas huerfanas tras operaciones', async () => {
        // Verificar que todos los usuarios de prueba creados tienen su ficha en comerciantes
        if (idsUsuariosCreados.size > 0) {
            const ids = Array.from(idsUsuariosCreados);
            const resSinFicha = await query(`
                SELECT u.id_usuario, u.identificador
                FROM usuarios u
                LEFT JOIN comerciantes c ON u.id_usuario = c.id_usuario
                WHERE u.id_usuario = ANY($1::int[]) AND c.id_comerciante IS NULL;
            `, [ids]);
            expect(resSinFicha.rowCount).toBe(0);
        }

        // Verificar que el usuario del rollback no existe
        const resUserRollback = await query('SELECT 1 FROM usuarios WHERE identificador = $1;', ['83334455']);
        expect(resUserRollback.rowCount).toBe(0);
    });

    test('Caso 11: Persistencia comprobada tras cierre y re-apertura de cliente del pool', async () => {
        const dni = '81112233';
        const ficha = await obtenerPorDni(dni);

        expect(ficha).not.toBeNull();
        expect(ficha.dni).toBe(dni);
        expect(ficha.nombres).toBe('Roberto');
        expect(ficha.apellidos).toBe('Quispe Huamán');
        expect(ficha.giro_comercial).toBe('ARTESANIAS');
    });

    test('Caso 12: Proteccion estricta de condicion_sisfoh contra manipulacion en el registro publico', async () => {
        const dniProtegido = '84445566';
        const datosManipulados = {
            dni: dniProtegido,
            nombres: 'Elena',
            apellidos: 'Cárdenas Prado',
            telefono: '966332211',
            direccion: 'Jr. Grau 234',
            giro_comercial: 'GASTRONOMIA',
            condicion_sisfoh: 'POBREZA_EXTREMA_MANIPULADA', // Intento de inyeccion de condicion
            password: 'ClaveSegura2026#Huamanga'
        };

        const resultado = await registrarComerciante(datosManipulados);
        idsUsuariosCreados.add(resultado.id_usuario);

        // La respuesta del servicio debe reportar NO_EVALUADO ignorando el valor del payload
        expect(resultado.condicion_sisfoh).toBe('NO_EVALUADO');

        // La base de datos relacional debe contener NO_EVALUADO garantizado por DEFAULT
        const resDb = await query('SELECT condicion_sisfoh FROM comerciantes WHERE dni = $1;', [dniProtegido]);
        expect(resDb.rows[0].condicion_sisfoh).toBe('NO_EVALUADO');
    });

    test('Caso 13: Rechazo controlado ante cuenta inactiva (activo = FALSE) sin reactivacion ni sobrescritura', async () => {
        const dniInactivo = '85556677';
        const rolRes = await query("SELECT id_rol FROM roles WHERE nombre_rol = 'COMERCIANTE' LIMIT 1;");
        const idRol = rolRes.rows[0].id_rol;

        const hashOriginal = 'hash_original_antiguo';
        const userInsert = await query(`
            INSERT INTO usuarios (
                identificador, tipo_identificador, password_hash, nombres, apellidos, id_rol, activo
            ) VALUES (
                $1, 'DNI_CIUDADANO', $2, 'Inactivo', 'Test', $3, FALSE
            ) RETURNING id_usuario;
        `, [dniInactivo, hashOriginal, idRol]);

        const idUsuarioInactivo = userInsert.rows[0].id_usuario;
        idsUsuariosCreados.add(idUsuarioInactivo);

        const datosIntento = {
            dni: dniInactivo,
            nombres: 'Intento Nuevo',
            apellidos: 'Intento Apellido',
            telefono: '966554433',
            direccion: 'Jr. 28 de Julio 123',
            giro_comercial: 'TEXTILES',
            password: 'NuevoPassword2026#Huamanga'
        };

        await expect(registrarComerciante(datosIntento)).rejects.toMatchObject({
            code: 'INACTIVE_ACCOUNT',
            message: 'La cuenta asociada al DNI ingresado se encuentra inactiva. Comuníquese con la administración municipal para su reactivación.'
        });

        // Verificar que la cuenta no se reactivo
        const userCheck = await query('SELECT activo, password_hash FROM usuarios WHERE id_usuario = $1;', [idUsuarioInactivo]);
        expect(userCheck.rows[0].activo).toBe(false);
        expect(userCheck.rows[0].password_hash).toBe(hashOriginal);

        // Verificar que no se creo ficha en comerciantes
        const comCheck = await query('SELECT 1 FROM comerciantes WHERE dni = $1;', [dniInactivo]);
        expect(comCheck.rowCount).toBe(0);
    });
});
