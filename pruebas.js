// ============================================================================
// SUITE DE PRUEBAS AUTOMATIZADAS
// Módulo 1: Seguridad, Autenticación Unificada y Matriz ACL (FSAH-4 - Aldo Yanasupo)
// Módulo 2: Catastro de Vías, Sectores y Puestos 2x2m (FSAH-5 - Edson Huaman)
// Módulo 4: Reserva Concurrente y Regla Anti-Acaparamiento (FSAH-7 - Erik Ayala)
// Criterios de Aceptación: Dado - Cuando - Entonces
// ============================================================================

process.env.NODE_ENV = process.env.NODE_ENV || 'test';

const assert = require('assert');
const authService = require('./src/services/authService');
const aclService = require('./src/services/aclService');
const catastroService = require('./src/services/catastroService');
const reservaService = require('./src/services/reservaService');
const { db, inicializarMatrizACL, reiniciarReservasYPuestos, reiniciarCatastro } = require('./src/db');

let pruebasPasadas = 0;
let pruebasFalladas = 0;

async function test(nombre, fn) {
    try {
        const ret = fn();
        if (ret && typeof ret.then === 'function') {
            await ret;
        }
        console.log(`  ✅ PASÓ: ${nombre}`);
        pruebasPasadas++;
    } catch (err) {
        console.error(`  ❌ FALLÓ: ${nombre}`);
        console.error(`     Error: ${err.message}`);
        pruebasFalladas++;
    }
}

// Función auxiliar para simular el endpoint HTTP POST /api/reservas
async function simularEndpointReserva(idPuesto, idComerciante) {
    try {
        const resultado = await reservaService.reservarPuesto(idPuesto, idComerciante);
        return { status: 201, body: resultado };
    } catch (error) {
        if (error.message.includes('acaba de ser tomado')) {
            return { status: 409, body: { error: error.message, codigo: 'CONFLICTO_CONCURRENCIA' } };
        }
        if (error.message.includes('Límite alcanzado')) {
            return { status: 400, body: { error: error.message, codigo: 'LIMITE_PUESTO_EXCEDIDO' } };
        }
        return { status: 500, body: { error: error.message } };
    }
}

async function correrSuite() {
    console.log('================================================================');
    console.log('🧪 EJECUTANDO PRUEBAS UNITARIAS - HISTORIA FSAH-4 (SEGURIDAD & ACL)');
    console.log('================================================================\n');

    // Reiniciar estado ACL
    inicializarMatrizACL();

    // ----------------------------------------------------------------------------
    // CRITERIO 1: Acceso de Funcionario por Código Institucional
    // ----------------------------------------------------------------------------
    console.log('📌 CRITERIO 1: Acceso de Funcionarios por Código Institucional');

    await test('Dado un Administrador con código ADM-2026-01, Cuando inicia sesión con su clave, Entonces el sistema lo autentica y retorna rol ADMIN_MUNICIPAL', async () => {
        const res = await authService.login('ADM-2026-01', 'Muni2026#');
        assert.strictEqual(res.usuario.identificador, 'ADM-2026-01');
        assert.strictEqual(res.usuario.rol, 'ADMIN_MUNICIPAL');
        assert.strictEqual(res.usuario.tipo_identificador, 'CODIGO_INSTITUCIONAL');
        assert.ok(res.token, 'Debe emitir un token');
        assert.ok(res.permisos.includes('FERIAS_CONFIGURAR'), 'Debe tener permiso de configurar ferias');
    });

    await test('Dado un Fiscalizador con código FIS-2026-05, Cuando inicia sesión, Entonces el sistema valida su rol y datos de Serenazgo', async () => {
        const res = await authService.login('FIS-2026-05', 'Muni2026#');
        assert.strictEqual(res.usuario.identificador, 'FIS-2026-05');
        assert.strictEqual(res.usuario.rol, 'FISCALIZADOR');
        assert.ok(res.permisos.includes('QR_ESCANEAR_MOVIL'), 'Debe tener permiso de escanear QR móvil');
    });

    // ----------------------------------------------------------------------------
    // CRITERIO 2: Acceso de Comerciante por DNI Único
    // ----------------------------------------------------------------------------
    console.log('\n📌 CRITERIO 2: Acceso de Comerciantes por DNI (8 Dígitos)');

    await test('Dado un Comerciante con DNI 45871234, Cuando inicia sesión, Entonces el sistema reconoce su identidad ciudadana y permisos de postulación', async () => {
        const res = await authService.login('45871234', 'Muni2026#');
        assert.strictEqual(res.usuario.identificador, '45871234');
        assert.strictEqual(res.usuario.rol, 'COMERCIANTE');
        assert.strictEqual(res.usuario.tipo_identificador, 'DNI_CIUDADANO');
        assert.ok(res.permisos.includes('PUESTO_POSTULAR'), 'Debe tener permiso de postulación a puesto');
    });

    // ----------------------------------------------------------------------------
    // CRITERIO 3: Matriz Dinámica ACL en Tiempo Real
    // ----------------------------------------------------------------------------
    console.log('\n📌 CRITERIO 3: Matriz Dinámica ACL (Switches en Tiempo Real)');

    await test('Dado el Superadmin, Cuando desactiva el switch de QR_ESCANEAR_MOVIL (id:13) para FISCALIZADOR (id:3), Entonces el permiso pasa a FALSE de inmediato', () => {
        assert.strictEqual(aclService.verificarPermiso(3, 'QR_ESCANEAR_MOVIL'), true);

        const resultado = aclService.togglePermiso(3, 13, 'superadmin');
        assert.strictEqual(resultado.nuevo_estado, false);

        assert.strictEqual(aclService.verificarPermiso(3, 'QR_ESCANEAR_MOVIL'), false);

        const permisosEfectivos = aclService.obtenerPermisosEfectivos(3);
        assert.ok(!permisosEfectivos.includes('QR_ESCANEAR_MOVIL'), 'No debe tener el permiso revocado');
    });

    await test('Dado el Superadmin, Cuando vuelve a activar el switch de QR_ESCANEAR_MOVIL, Entonces el permiso se restablece a TRUE', () => {
        const resultado = aclService.togglePermiso(3, 13, 'superadmin');
        assert.strictEqual(resultado.nuevo_estado, true);
        assert.strictEqual(aclService.verificarPermiso(3, 'QR_ESCANEAR_MOVIL'), true);
    });

    // ----------------------------------------------------------------------------
    // CRITERIO 4: Casos Borde y Seguridad
    // ----------------------------------------------------------------------------
    console.log('\n📌 CRITERIO 4: Casos Borde y Reglas de Seguridad');

    await test('Dado credenciales erróneas, Cuando intenta hacer login, Entonces el sistema rechaza la petición con error claro', async () => {
        await assert.rejects(async () => {
            await authService.login('superadmin', 'PasswordEquivocada123');
        }, /Credenciales incorrectas/);
    });

    await test('Dado un identificador no registrado, Cuando intenta hacer login, Entonces el sistema rechaza y no crea cuentas fantasmas', async () => {
        await assert.rejects(async () => {
            await authService.login('ADM-9999-99', 'Cualquiera#');
        }, /Credenciales incorrectas/);
    });

    await test('Dado un identificador con longitud excesiva o basura (>15 caracteres), Cuando intenta ingresar, Entonces el backend rechaza por validación de seguridad', async () => {
        await assert.rejects(async () => {
            await authService.login('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'Password123#');
        }, /Identificador no válido/);
    });

    await test('Dado un DNI con longitud incorrecta (ej: 5 dígitos), Cuando intenta ingresar, Entonces el backend rechaza exigiendo exactamente 8 números', async () => {
        await assert.rejects(async () => {
            await authService.login('12345', 'Password123#');
        }, /Debe tener exactamente 8 dígitos/);
    });

    await test('Dado un intento de inyección de caracteres especiales o SQL, Cuando se envía, Entonces el backend rechaza por caracteres no permitidos', async () => {
        await assert.rejects(async () => {
            await authService.login("adm' OR 1=1", 'Password123#');
        }, /caracteres válidos|caracteres inv/);
    });

    await test('Dado el Superadmin, Cuando intenta revocar su propio permiso de gestión de la matriz, Entonces el sistema lo bloquea por seguridad', () => {
        assert.throws(() => {
            aclService.togglePermiso(1, 1, 'superadmin');
        }, /Por seguridad, no se puede revocar el permiso de gestión ACL al Superadministrador/);
    });

    // ----------------------------------------------------------------------------
    // CRITERIO 5: Generación Automática de Códigos Institucionales
    // ----------------------------------------------------------------------------
    console.log('\n📌 CRITERIO 5: Alta de Funcionarios con Código Institucional Único');

    await test('Dado un nuevo trabajador para Fiscalización, Cuando el Superadmin lo registra, Entonces genera automáticamente su código FIS-2026-XX', async () => {
        const nuevo = aclService.crearFuncionario({
            nombres: 'Edgar',
            apellidos: 'Bendezú Rojas',
            id_rol: 3, // FISCALIZADOR
            area_municipal: 'Subgerencia de Serenazgo',
            cargo: 'Inspector Nocturno'
        });

        assert.ok(nuevo.codigo_institucional.startsWith('FIS-'), 'El código debe iniciar con FIS-');
        assert.strictEqual(nuevo.rol, 'FISCALIZADOR');

        const loginRes = await authService.login(nuevo.codigo_institucional, 'Muni2026#');
        assert.strictEqual(loginRes.usuario.identificador, nuevo.codigo_institucional);
    });

    // ============================================================================
    // HISTORIA FSAH-5: CATASTRO DE VÍAS, SECTORES Y PUESTOS 2x2 M (EDSON HUAMAN)
    // ============================================================================
    console.log('\n================================================================');
    console.log('🧪 EJECUTANDO PRUEBAS UNITARIAS - HISTORIA FSAH-5 (CATASTRO & PUESTOS)');
    console.log('================================================================\n');

    reiniciarCatastro();

    // ----------------------------------------------------------------------------
    // CRITERIO 1: Camino Feliz - Generación Masiva de Puestos (2.00 x 2.00 m)
    // ----------------------------------------------------------------------------
    console.log('📌 CRITERIO 1: Generación Masiva de Puestos Reglamentarios (2x2 m)');

    await test('Dado que el Administrador configura feria y sector comercial, Cuando solicita generar 40 puestos masivos, Entonces crea registros correlativos (MC-SEC-01 al 40) con 2x2 m, 4 m² y DISPONIBLE', () => {
        // Crear sector de prueba para la generación masiva
        const nuevoSector = catastroService.crearSector({
            id_feria: 1,
            id_via: 1,
            nombre_sector: 'Sector Calzado y Cuero Cuadra 1',
            giro_comercial: 'CALZADO',
            limite_potencia_kw: 15.00
        });

        const resultado = catastroService.generarPuestosMasivos({
            id_sector: nuevoSector.id_sector,
            prefijo: 'MC-CAL',
            cantidad: 40,
            inicioCorrelativo: 1,
            ancho_m: 2.00,
            largo_m: 2.00
        });

        assert.strictEqual(resultado.exito, true);
        assert.strictEqual(resultado.total_generados, 40);
        assert.strictEqual(resultado.puestos.length, 40);

        // Validar el primer y último correlativo generado
        assert.strictEqual(resultado.puestos[0].codigo_puesto, 'MC-CAL-01');
        assert.strictEqual(resultado.puestos[39].codigo_puesto, 'MC-CAL-40');

        // Validar dimensiones exactas de 2.00 m x 2.00 m (4.00 m²) y estado DISPONIBLE
        resultado.puestos.forEach(p => {
            assert.strictEqual(p.ancho_m, 2.00, 'El ancho debe ser 2.00 m');
            assert.strictEqual(p.largo_m, 2.00, 'El largo debe ser 2.00 m');
            assert.strictEqual(p.area_m2, 4.00, 'El área debe ser 4.00 m²');
            assert.strictEqual(p.estado, 'DISPONIBLE', 'El estado inicial debe ser DISPONIBLE');
            assert.strictEqual(p.motivo_bloqueo, null);
        });
    });

    // ----------------------------------------------------------------------------
    // CRITERIO 2: Caso Borde - Código de Puesto Duplicado
    // ----------------------------------------------------------------------------
    console.log('\n📌 CRITERIO 2: Control de Duplicidad de Códigos de Puesto');

    await test('Dado un código de puesto ya existente en el catastro, Cuando se intenta registrar nuevamente la misma nomenclatura, Entonces el sistema rechaza la inserción con error de código duplicado', () => {
        // Ya existe MC-ART-01 en datos semilla
        assert.throws(() => {
            catastroService.generarPuestosMasivos({
                id_sector: 1,
                prefijo: 'MC-ART',
                cantidad: 1,
                inicioCorrelativo: 1
            });
        }, /El código de puesto ya se encuentra registrado/);
    });

    // ----------------------------------------------------------------------------
    // CRITERIO 3: Bloqueo de Puestos por Seguridad (Hidrantes / CENEPRED)
    // ----------------------------------------------------------------------------
    console.log('\n📌 CRITERIO 3: Bloqueo de Puestos por Seguridad y Defensa Civil');

    await test('Dado un puesto frente a una toma de agua de bomberos, Cuando el administrador activa Bloquear por Seguridad, Entonces cambia a estado BLOQUEADO y se deshabilita', () => {
        // Puesto 2 está DISPONIBLE
        const puestoAntes = db.puestos.find(p => p.id_puesto === 2);
        assert.strictEqual(puestoAntes.estado, 'DISPONIBLE');

        const puestoBloqueado = catastroService.bloquearPuesto(2, 'Hidrante de bomberos N° 03 CENEPRED', 'ADM-2026-01');
        assert.strictEqual(puestoBloqueado.estado, 'BLOQUEADO');
        assert.strictEqual(puestoBloqueado.motivo_bloqueo, 'Hidrante de bomberos N° 03 CENEPRED');

        // Validar registro en auditoría de seguridad
        const eventoAuditoria = db.auditoria_seguridad.find(a => a.accion === 'PUESTO_BLOQUEADO_SEGURIDAD' && a.detalle.includes('MC-ART-02'));
        assert.ok(eventoAuditoria, 'Debe registrarse en la bitácora de auditoría');
    });

    await test('Dado un puesto BLOQUEADO por seguridad, Cuando el administrador municipal lo desbloquea, Entonces vuelve a estado DISPONIBLE', () => {
        const puestoDesbloqueado = catastroService.desbloquearPuesto(2, 'ADM-2026-01');
        assert.strictEqual(puestoDesbloqueado.estado, 'DISPONIBLE');
        assert.strictEqual(puestoDesbloqueado.motivo_bloqueo, null);
    });

    // ----------------------------------------------------------------------------
    // CRITERIO 4: Validación de Vías y Corredor Libre CENEPRED (mínimo 3.00 m)
    // ----------------------------------------------------------------------------
    console.log('\n📌 CRITERIO 4: Reglas CENEPRED en Vías Públicas');

    await test('Dado una vía con corredor libre de 3.50 m, Cuando se registra, Entonces se almacena exitosamente', () => {
        const viaValida = catastroService.crearVia({
            nombre_via: 'Jr. Asamblea Cuadra 4',
            tipo_via: 'JIRON',
            ancho_total_m: 10.00,
            ancho_evacuacion_libre_m: 3.50
        });
        assert.strictEqual(viaValida.ancho_evacuacion_libre_m, 3.50);
        assert.strictEqual(viaValida.tipo_via, 'JIRON');
    });

    await test('Dado una vía con corredor menor a 3.00 m (ej: 2.20 m), Cuando se intenta registrar, Entonces se rechaza por no cumplir norma de evacuación CENEPRED', () => {
        assert.throws(() => {
            catastroService.crearVia({
                nombre_via: 'Pasaje San Agustín',
                tipo_via: 'CALLE',
                ancho_total_m: 5.00,
                ancho_evacuacion_libre_m: 2.20
            });
        }, /El ancho de evacuación libre debe ser mínimo de 3.00 metros/);
    });

    // ----------------------------------------------------------------------------
    // CRITERIO 5: Validación Estricta de Dimensiones del Puesto (2.00 x 2.00 m)
    // ----------------------------------------------------------------------------
    console.log('\n📌 CRITERIO 5: Restricción Dimensional Estricta de Puestos (2.00 x 2.00 m)');

    await test('Dado un intento de generar puestos con dimensiones distintas a 2.00 x 2.00 m (ej: 3.00 x 2.00 m), Cuando se procesa, Entonces el backend rechaza la solicitud', () => {
        assert.throws(() => {
            catastroService.generarPuestosMasivos({
                id_sector: 1,
                prefijo: 'MC-ERR',
                cantidad: 5,
                ancho_m: 3.00,
                largo_m: 2.00
            });
        }, /Las medidas del puesto ferial deben ser estrictamente de 2.00 m x 2.00 m/);
    });

    // ----------------------------------------------------------------------------
    // CRITERIO 6: Validación de Límite Eléctrico de Sector (Tope 15.00 kW)
    // ----------------------------------------------------------------------------
    console.log('\n📌 CRITERIO 6: Tope de Capacidad Eléctrica por Sector (15.00 kW)');

    await test('Dado un intento de delimitar un sector con potencia > 15.00 kW (ej: 25 kW), Cuando se envía, Entonces el backend rechaza por sobrepasar norma de Defensa Civil', () => {
        assert.throws(() => {
            catastroService.crearSector({
                id_feria: 1,
                id_via: 1,
                nombre_sector: 'Sector Peligroso',
                giro_comercial: 'ELECTRODOMESTICOS',
                limite_potencia_kw: 25.00
            });
        }, /El límite de potencia por sector no puede exceder los 15.00 kW/);
    });

    // ============================================================================
    // HISTORIA FSAH-7: RESERVA CONCURRENTE Y REGLA ANTI-ACAPARAMIENTO (ERIK AYALA)
    // ============================================================================
    console.log('\n================================================================');
    console.log('🧪 EJECUTANDO PRUEBAS UNITARIAS - HISTORIA FSAH-7 (RESERVAS CONCURRENTES)');
    console.log('================================================================\n');

    // Reiniciar puestos y reservas para garantizar pruebas limpias e independientes
    reiniciarReservasYPuestos();

    console.log('📌 CRITERIO 1: Reserva Exitosa de Puesto Disponible (HTTP 201)');

    await test('Prueba A: Reserva exitosa de un puesto disponible (retorna 201)', async () => {
        reiniciarReservasYPuestos();

        const resA = await simularEndpointReserva(1, 1);
        assert.strictEqual(resA.status, 201, 'Debe responder con código HTTP 201');
        assert.strictEqual(resA.body.exito, true, 'El cuerpo debe marcar exito: true');
        assert.strictEqual(resA.body.mensaje, 'Reserva confirmada exitosamente por 24 horas');
        assert.ok(resA.body.fecha_vencimiento_24h, 'Debe emitir la fecha límite de pago TUPA (24h)');

        const puestoEnDb = db.puestos.find(p => p.id_puesto === 1);
        assert.strictEqual(puestoEnDb.estado, 'RESERVADO', 'El estado del puesto en BD debe cambiar a RESERVADO');
        assert.strictEqual(db.reservas.length, 1, 'Debe crearse exactamente 1 registro en la tabla reservas');
        assert.strictEqual(db.reservas[0].id_comerciante, 1);
        assert.strictEqual(db.reservas[0].id_puesto, 1);
        assert.strictEqual(db.reservas[0].estado_reserva, 'PENDIENTE_PAGO');
    });

    console.log('\n📌 CRITERIO 2: Regla de Negocio Anti-Acaparamiento (1 Puesto por DNI)');

    await test('Prueba B: Intento de reserva doble por el mismo comerciante (rechazo por regla anti-acaparamiento)', async () => {
        // El comerciante 1 ya tiene el puesto 1 en estado RESERVADO
        // Intenta postular a un segundo puesto (id_puesto: 2)
        const resB = await simularEndpointReserva(2, 1);

        assert.strictEqual(resB.status, 400, 'Debe rechazar con código HTTP 400 Bad Request');
        assert.strictEqual(resB.body.codigo, 'LIMITE_PUESTO_EXCEDIDO', 'Debe retornar el código LIMITE_PUESTO_EXCEDIDO');
        assert.ok(resB.body.error.includes('Límite alcanzado'), 'El mensaje debe indicar la regla de 1 puesto por DNI');

        const puesto2 = db.puestos.find(p => p.id_puesto === 2);
        assert.strictEqual(puesto2.estado, 'DISPONIBLE', 'El puesto 2 debe seguir DISPONIBLE para otros comerciantes');
        assert.strictEqual(db.reservas.length, 1, 'No debe haberse insertado ninguna segunda reserva');
    });

    console.log('\n📌 CRITERIO 3: Concurrencia Atómica y Bloqueo Pesimista (HTTP 409 Conflict)');

    await test('Prueba C (Concurrencia): Dos llamadas simultáneas (Promise.all) compitiendo por el mismo id_puesto, verificando que una gane y la otra reciba error 409 Conflict', async () => {
        // Puesto 3 está DISPONIBLE. Comerciante 2 y Comerciante 3 compiten en el mismo milisegundo:
        const [intento1, intento2] = await Promise.all([
            simularEndpointReserva(3, 2),
            simularEndpointReserva(3, 3)
        ]);

        const exitoso = intento1.status === 201 ? intento1 : (intento2.status === 201 ? intento2 : null);
        const colisionado = intento1.status === 409 ? intento1 : (intento2.status === 409 ? intento2 : null);

        assert.ok(exitoso, 'Exactamente una de las llamadas concurrentes debe resultar exitosa con HTTP 201');
        assert.ok(colisionado, 'La segunda llamada concurrente debe ser bloqueada y retornar HTTP 409 Conflict');
        assert.strictEqual(colisionado.body.codigo, 'CONFLICTO_CONCURRENCIA', 'Debe retornar el código CONFLICTO_CONCURRENCIA');
        assert.ok(colisionado.body.error.includes('acaba de ser tomado'), 'Debe advertir que el puesto acaba de ser tomado');

        const puesto3 = db.puestos.find(p => p.id_puesto === 3);
        assert.strictEqual(puesto3.estado, 'RESERVADO', 'El puesto 3 debe quedar reservado para el ganador');
    });

    // ----------------------------------------------------------------------------
    // RESUMEN FINAL
    // ----------------------------------------------------------------------------
    console.log('\n================================================================');
    console.log(`📊 RESULTADO DE LAS PRUEBAS: ${pruebasPasadas} pasadas, ${pruebasFalladas} falladas`);
    console.log('================================================================\n');

    if (pruebasFalladas > 0) {
        process.exit(1);
    } else {
        process.exit(0);
    }
}

correrSuite();
