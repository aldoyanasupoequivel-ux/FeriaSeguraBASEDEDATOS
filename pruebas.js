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
const controlElectricoService = require('./src/services/controlElectricoService');
const pagoService = require('./src/services/pagoService');
const infraccionService = require('./src/services/infraccionService');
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

    // Crear feria base para las pruebas unitarias de catastro
    catastroService.crearFeria({
        id_feria: 1,
        nombre: 'Feria Huamanga Segura - Navidad 2026',
        ordenanza_municipal: 'OM-045-2026-MPH',
        fecha_inicio: '2026-12-15',
        fecha_fin: '2026-12-31',
        descripcion: 'Feria tradicional navideña para pruebas unitarias.',
        giro_comercial: 'ARTESANIAS'
    });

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

    // ============================================================================
    // SUITE 4: HISTORIA HU-05 / FSAH-8 (CONTROL DE SOBRECARGA ELÉCTRICA - TOPE 15 kW)
    // Responsable: Erik Hernando Ayala Cisneros (Dev 4)
    // Criterios de Aceptación:
    //   - Criterio 1: Carga Permitida (12 kW + 1.5 kW = 13.5 kW <= 15 kW)
    //   - Criterio 2: Tope Superado (14.5 kW + 1.0 kW = 15.5 kW > 15 kW -> Rechazo Defensa Civil)
    // ============================================================================
    console.log('\n================================================================');
    console.log('🧪 EJECUTANDO PRUEBAS UNITARIAS - HISTORIA HU-05 / FSAH-8 (CONTROL ELÉCTRICO 15 kW)');
    console.log('================================================================');

    console.log('\n📌 CRITERIO 1: Catálogo Oficial de Artefactos y Cálculo de Potencia en Watts');

    await test('Prueba 1: Listar catálogo oficial de artefactos autorizados por Defensa Civil', async () => {
        const catalogo = controlElectricoService.listarCatalogoArtefactos();
        assert.ok(Array.isArray(catalogo), 'El catálogo debe ser un arreglo');
        assert.ok(catalogo.length >= 10, 'Debe contener al menos 10 artefactos tipificados');
        const foco = catalogo.find(a => a.id_artefacto === 1);
        assert.ok(foco && foco.potencia_nominal_w === 20, 'Foco LED debe tener 20 W nominales');
        const freidora = catalogo.find(a => a.id_artefacto === 8);
        assert.ok(freidora && freidora.potencia_nominal_w === 1500, 'Freidora debe tener 1500 W nominales');
    });

    await test('Prueba 2: Cálculo aritmético de potencia acumulada en Watts y kiloWatts', async () => {
        const calculo = controlElectricoService.calcularPotenciaArtefactos([
            { id_artefacto: 1, cantidad: 5 },  // 100 W
            { id_artefacto: 8, cantidad: 1 }   // 1500 W
        ]);
        assert.strictEqual(calculo.total_w, 1600, 'La potencia total debe ser 1600 Watts');
        assert.strictEqual(calculo.total_kw, 1.6, 'La potencia total debe ser 1.60 kW');
    });

    console.log('\n📌 CRITERIO 2: Carga Permitida según Normas CENEPRED (12 kW + 1.5 kW = 13.5 kW <= 15 kW)');

    await test('Prueba 3: Dado un sector con 12 kW acumulados, Cuando un comerciante postula con 1.5 kW, Entonces el sistema acepta y actualiza a 13.5 kW', async () => {
        reiniciarCatastro();

    // Crear feria base para las pruebas unitarias de catastro
    catastroService.crearFeria({
        id_feria: 1,
        nombre: 'Feria Huamanga Segura - Navidad 2026',
        ordenanza_municipal: 'OM-045-2026-MPH',
        fecha_inicio: '2026-12-15',
        fecha_fin: '2026-12-31',
        descripcion: 'Feria tradicional navideña para pruebas unitarias.',
        giro_comercial: 'ARTESANIAS'
    });

        // 1. Simular carga previa del sector 1 con 12 kW (12,000 W)
        db.reservas.push({
            id_reserva: 101,
            id_comerciante: 2,
            id_puesto: 1, // Sector 1
            fecha_reserva: new Date(),
            fecha_vencimiento_24h: new Date(Date.now() + 86400000),
            estado_reserva: 'PENDIENTE_PAGO',
            total_potencia_w: 12000
        });

        const cargaInicial = controlElectricoService.obtenerCargaSector(1);
        assert.strictEqual(cargaInicial.potencia_acumulada_kw, 12.0, 'La carga previa del sector debe ser exactamente 12.0 kW');
        assert.strictEqual(cargaInicial.potencia_disponible_kw, 3.0, 'La capacidad disponible previa debe ser 3.0 kW');

        // 2. Reserva del comerciante postulante en puesto 2 (Sector 1)
        db.reservas.push({
            id_reserva: 102,
            id_comerciante: 1,
            id_puesto: 2,
            fecha_reserva: new Date(),
            fecha_vencimiento_24h: new Date(Date.now() + 86400000),
            estado_reserva: 'PENDIENTE_PAGO',
            total_potencia_w: 0
        });

        // 3. Postulación con artefacto de 1.5 kW (Freidora de 1500 W)
        const resultado = controlElectricoService.declararCargaElectrica(102, [
            { id_artefacto: 8, cantidad: 1 } // 1 * 1500 W = 1.5 kW
        ]);

        assert.strictEqual(resultado.exito, true, 'La operación debe ser exitosa');
        assert.strictEqual(resultado.potencia_declarada_kw, 1.5, 'La potencia declarada debe ser 1.50 kW');
        assert.strictEqual(resultado.sector_carga_actualizada_kw, 13.5, 'La carga actualizada del sector debe ser 13.50 kW');

        // 4. Verificar en base de datos
        const cargaFinal = controlElectricoService.obtenerCargaSector(1);
        assert.strictEqual(cargaFinal.potencia_acumulada_kw, 13.5, 'El sector debe reflejar 13.5 kW');
        assert.strictEqual(cargaFinal.potencia_disponible_kw, 1.5, 'Deben quedar 1.5 kW disponibles');
    });

    console.log('\n📌 CRITERIO 3: Bloqueo Automático por Tope Superado de 15 kW (14.5 kW + 1.0 kW = 15.5 kW)');

    await test('Prueba 4: Dado un sector con 14.5 kW acumulados, Cuando intenta postular con 1.0 kW (totalizaría 15.5 kW), Entonces el sistema rechaza la solicitud', async () => {
        reiniciarCatastro();

    // Crear feria base para las pruebas unitarias de catastro
    catastroService.crearFeria({
        id_feria: 1,
        nombre: 'Feria Huamanga Segura - Navidad 2026',
        ordenanza_municipal: 'OM-045-2026-MPH',
        fecha_inicio: '2026-12-15',
        fecha_fin: '2026-12-31',
        descripcion: 'Feria tradicional navideña para pruebas unitarias.',
        giro_comercial: 'ARTESANIAS'
    });

        // 1. Simular carga previa del sector 1 en 14.5 kW (14,500 W)
        db.reservas.push({
            id_reserva: 201,
            id_comerciante: 2,
            id_puesto: 1,
            fecha_reserva: new Date(),
            fecha_vencimiento_24h: new Date(Date.now() + 86400000),
            estado_reserva: 'AUTORIZADA',
            total_potencia_w: 14500
        });

        // 2. Comerciante en puesto 2
        db.reservas.push({
            id_reserva: 202,
            id_comerciante: 3,
            id_puesto: 2,
            fecha_reserva: new Date(),
            fecha_vencimiento_24h: new Date(Date.now() + 86400000),
            estado_reserva: 'PENDIENTE_PAGO',
            total_potencia_w: 0
        });

        // 3. Intento de declarar 1.0 kW (Máquina de café 1000 W) -> Totalizaría 15.5 kW (> 15.0 kW)
        let errorLanzado = null;
        try {
            controlElectricoService.declararCargaElectrica(202, [
                { id_artefacto: 10, cantidad: 1 } // 1000 W = 1.0 kW
            ]);
        } catch (err) {
            errorLanzado = err;
        }

        assert.ok(errorLanzado, 'Debe lanzar excepción por sobrecarga eléctrica');
        assert.strictEqual(errorLanzado.codigo, 'SOBRECARGA_ELECTRICA_DEFENSA_CIVIL', 'Código de error debe ser SOBRECARGA_ELECTRICA_DEFENSA_CIVIL');
        assert.ok(errorLanzado.message.includes('Capacidad eléctrica máxima del sector alcanzada por normas de Defensa Civil. Solo puede postular en modalidad sin fluido eléctrico'), 'Debe emitir el mensaje reglamentario oficial');

        // 4. Verificar que el sector no se alteró
        const cargaInvariable = controlElectricoService.obtenerCargaSector(1);
        assert.strictEqual(cargaInvariable.potencia_acumulada_kw, 14.5, 'El sector debe mantenerse en 14.5 kW');
        const res202 = db.reservas.find(r => r.id_reserva === 202);
        assert.strictEqual(res202.total_potencia_w, 0, 'La reserva debe mantenerse sin potencia asignada');
    });

    console.log('\n📌 CRITERIO 4: Casos Borde y Seguridad');

    await test('Prueba 5: Actualización reduciendo potencia y rechazo en reservas canceladas', async () => {
        reiniciarCatastro();

    // Crear feria base para las pruebas unitarias de catastro
    catastroService.crearFeria({
        id_feria: 1,
        nombre: 'Feria Huamanga Segura - Navidad 2026',
        ordenanza_municipal: 'OM-045-2026-MPH',
        fecha_inicio: '2026-12-15',
        fecha_fin: '2026-12-31',
        descripcion: 'Feria tradicional navideña para pruebas unitarias.',
        giro_comercial: 'ARTESANIAS'
    });

        db.reservas.push({
            id_reserva: 301,
            id_comerciante: 1,
            id_puesto: 1,
            fecha_reserva: new Date(),
            fecha_vencimiento_24h: new Date(Date.now() + 86400000),
            estado_reserva: 'PENDIENTE_PAGO',
            total_potencia_w: 1500
        });

        // Reducción a 40 W (2 focos)
        const reduccion = controlElectricoService.declararCargaElectrica(301, [
            { id_artefacto: 1, cantidad: 2 }
        ]);
        assert.strictEqual(reduccion.potencia_declarada_w, 40);

        // Reserva cancelada
        db.reservas.push({
            id_reserva: 302,
            id_comerciante: 4,
            id_puesto: 2,
            fecha_reserva: new Date(),
            fecha_vencimiento_24h: new Date(Date.now() - 86400000),
            estado_reserva: 'CANCELADA',
            total_potencia_w: 0
        });

        assert.throws(() => {
            controlElectricoService.declararCargaElectrica(302, [{ id_artefacto: 1, cantidad: 1 }]);
        }, /Solo se puede declarar carga eléctrica sobre reservas activas/);
    });

    // ============================================================================
    // SUITE 5: HISTORIA HU-06 / FSAH-9 (PAGOS TUPA Y TEMPORIZADOR 24H - EDSON HUAMAN)
    // ============================================================================
    console.log('\n================================================================');
    console.log('🧪 EJECUTANDO PRUEBAS UNITARIAS - HISTORIA FSAH-9 (PAGOS TUPA & 24H)');
    console.log('================================================================');

    const voucherDemo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    // ----------------------------------------------------------------------------
    // CRITERIO 1: Registro de Voucher y Transición a PAGO_EN_REVISION
    // ----------------------------------------------------------------------------
    console.log('\n📌 CRITERIO 1: Registro de Voucher y Transición a PAGO_EN_REVISION');

    await test('Dado un puesto en estado RESERVADO, Cuando el comerciante sube voucher y recibo, Entonces pasa al estado PAGO_EN_REVISION', async () => {
        reiniciarCatastro();
        const puesto1 = db.puestos.find(p => p.id_puesto === 1);
        puesto1.estado = 'RESERVADO';

        db.reservas.push({
            id_reserva: 501,
            id_comerciante: 1,
            id_puesto: 1,
            fecha_reserva: new Date(),
            fecha_vencimiento_24h: new Date(Date.now() + 86400000),
            estado_reserva: 'PENDIENTE_PAGO',
            total_potencia_w: 0
        });

        const res = await pagoService.registrarComprobanteTupa(501, {
            numero_recibo: 'REC-2026-0045',
            voucher_foto_url: voucherDemo,
            id_comerciante: 1
        });

        assert.strictEqual(res.ok, true);
        assert.strictEqual(res.estado_reserva, 'PAGO_EN_REVISION');
        assert.strictEqual(res.pago.numero_recibo, 'REC-2026-0045');
        assert.strictEqual(res.pago.monto, 45.00);

        const reservaEnDb = db.reservas.find(r => r.id_reserva === 501);
        assert.strictEqual(reservaEnDb.estado_reserva, 'PAGO_EN_REVISION');

        const pagoEnDb = db.pagos_tupa.find(p => p.id_reserva === 501);
        assert.ok(pagoEnDb, 'El pago debe persistir en db.pagos_tupa');
        assert.strictEqual(pagoEnDb.estado_pago, 'PENDIENTE');
    });

    await test('Dado un número de recibo ya registrado, Cuando otro comerciante intenta usarlo, Entonces el sistema rechaza por duplicidad', async () => {
        db.reservas.push({
            id_reserva: 502,
            id_comerciante: 2,
            id_puesto: 2,
            fecha_reserva: new Date(),
            fecha_vencimiento_24h: new Date(Date.now() + 86400000),
            estado_reserva: 'PENDIENTE_PAGO',
            total_potencia_w: 0
        });

        let errorLanzado = false;
        try {
            await pagoService.registrarComprobanteTupa(502, {
                numero_recibo: 'rec-2026-0045', // Mismo código
                voucher_foto_url: voucherDemo
            });
        } catch (e) {
            errorLanzado = true;
            assert.ok(e.message.includes('ya ha sido registrado'));
        }
        assert.strictEqual(errorLanzado, true, 'Debe lanzar excepción por código duplicado');
    });

    // ----------------------------------------------------------------------------
    // CRITERIO 2: Expiración por Falta de Pago (Temporizador 24h)
    // ----------------------------------------------------------------------------
    console.log('\n📌 CRITERIO 2: Expiración por Falta de Pago tras 24 Horas');

    await test('Dado que el comerciante no registra el comprobante dentro de las 24 horas, Cuando expira el temporizador, Entonces cancela la reserva y el puesto vuelve a DISPONIBLE', () => {
        reiniciarCatastro();
        const puesto2 = db.puestos.find(p => p.id_puesto === 2);
        puesto2.estado = 'RESERVADO';

        // Reserva vencida hace 2 horas
        db.reservas.push({
            id_reserva: 601,
            id_comerciante: 2,
            id_puesto: 2,
            fecha_reserva: new Date(Date.now() - 26 * 3600 * 1000),
            fecha_vencimiento_24h: new Date(Date.now() - 2 * 3600 * 1000),
            estado_reserva: 'PENDIENTE_PAGO',
            total_potencia_w: 0
        });

        // Ejecutar comprobación del temporizador
        const resultado = pagoService.verificarExpiracionReservas();

        assert.strictEqual(resultado.ok, true);
        assert.strictEqual(resultado.expiradas_canceladas, 1);
        assert.ok(resultado.ids_reservas_canceladas.includes(601));

        // Reserva cancelada
        const reserva = db.reservas.find(r => r.id_reserva === 601);
        assert.strictEqual(reserva.estado_reserva, 'CANCELADA');

        // Puesto liberado a DISPONIBLE
        assert.strictEqual(puesto2.estado, 'DISPONIBLE');
    });

    await test('Dado un plazo de 24 horas expirado, Cuando el comerciante intenta registrar voucher tardíamente, Entonces el sistema rechaza y libera el casillero', async () => {
        const puesto3 = db.puestos.find(p => p.id_puesto === 3);
        puesto3.estado = 'RESERVADO';

        db.reservas.push({
            id_reserva: 602,
            id_comerciante: 3,
            id_puesto: 3,
            fecha_reserva: new Date(Date.now() - 25 * 3600 * 1000),
            fecha_vencimiento_24h: new Date(Date.now() - 1 * 3600 * 1000),
            estado_reserva: 'PENDIENTE_PAGO',
            total_potencia_w: 0
        });

        let rechazoExpirado = false;
        try {
            await pagoService.registrarComprobanteTupa(602, {
                numero_recibo: 'REC-TARDIO-99',
                voucher_foto_url: voucherDemo
            });
        } catch (e) {
            rechazoExpirado = true;
            assert.ok(e.message.includes('ha expirado'));
        }

        assert.strictEqual(rechazoExpirado, true);
        assert.strictEqual(puesto3.estado, 'DISPONIBLE');
    });

    // ============================================================================
    // SUITE 6: FISCALIZACIÓN EN CAMPO Y ACTAS DE INFRACCIÓN (HU-09 / FSAH-12)
    // Responsable: Erik Hernando Ayala Cisneros (Dev 4)
    // ============================================================================
    console.log('\n================================================================');
    console.log('🧪 EJECUTANDO PRUEBAS UNITARIAS - HISTORIA FSAH-12 / HU-09 (ACTAS DE INFRACCIÓN)');
    console.log('================================================================');

    console.log('\n📌 CRITERIO 1: Registro de Acta con Evidencia Fotográfica y Vínculo a Expediente');

    await test('Prueba 1: Dado que el fiscalizador detecta sobrecarga o pirotécnicos, Cuando selecciona la falta, ingresa observación y adjunta foto, Entonces el acta se guarda de inmediato vinculada al expediente', async () => {
        reiniciarCatastro();
        db.actas_infraccion = [];

        db.comerciantes = db.comerciantes || [];
        db.comerciantes.push({
            id_comerciante: 5,
            dni: '45871234',
            nombres: 'María Teresa',
            apellidos: 'Quispe Huamán',
            telefono: '966123456',
            giro_comercial: 'ARTESANIAS'
        });

        db.reservas.push({
            id_reserva: 501,
            id_comerciante: 5,
            id_puesto: 1,
            fecha_reserva: new Date(),
            fecha_vencimiento_24h: new Date(Date.now() + 86400000),
            estado_reserva: 'AUTORIZADO',
            total_potencia_w: 1200
        });

        const fotoEvidencia = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAA==';
        const res = infraccionService.registrarActaInfraccion({
            id_puesto: 1,
            id_fiscalizador: 3,
            tipo_infraccion: 'SOBRECARGA_ELECTRICA',
            observacion: 'Se constata cocina eléctrica clandestina de 2500W no declarada.',
            foto_evidencia_url: fotoEvidencia
        });

        assert.strictEqual(res.exito, true);
        assert.ok(res.data.numero_acta.startsWith('ACTA-2026-'));
        assert.strictEqual(res.data.id_puesto, 1);
        assert.strictEqual(res.data.codigo_puesto, 'MC-ART-01');
        assert.strictEqual(res.data.tipo_infraccion, 'SOBRECARGA_ELECTRICA');
        assert.strictEqual(res.data.gravedad, 'MUY_GRAVE');
        assert.strictEqual(res.data.foto_evidencia_url, fotoEvidencia);
        assert.strictEqual(res.data.id_comerciante, 5);
        assert.strictEqual(res.data.comerciante_dni, '45871234');
        assert.strictEqual(db.actas_infraccion.length, 1);
    });

    console.log('\n📌 CRITERIO 2: Validación Estricta de Tipificación según Ordenanza Municipal');

    await test('Prueba 2: Dado que el fiscalizador intenta registrar un acta sin seleccionar un tipo tipificado, Cuando presiona Guardar, Entonces el sistema impide el envío', async () => {
        assert.throws(() => {
            infraccionService.registrarActaInfraccion({
                id_puesto: 1,
                id_fiscalizador: 3,
                tipo_infraccion: '',
                observacion: 'Observación en campo sin falta tipificada',
                foto_evidencia_url: 'https://evidencia.jpg'
            });
        }, /Debe seleccionar una infracción tipificada conforme a la ordenanza municipal/);
    });

    await test('Prueba 3: Dado un tipo de infracción que no pertenece al catálogo oficial, Cuando se envía, Entonces el sistema rechaza la solicitud', async () => {
        assert.throws(() => {
            infraccionService.registrarActaInfraccion({
                id_puesto: 1,
                id_fiscalizador: 3,
                tipo_infraccion: 'FALTA_NO_REGLAMENTADA_MPH',
                observacion: 'Falta arbitraria no tipificada'
            });
        }, /Debe seleccionar una infracción tipificada conforme a la ordenanza municipal/);
    });

    console.log('\n📌 CRITERIO 3: Catálogo Municipal y Consulta del Expediente Sancionador');

    await test('Prueba 4: Debe consultar el catálogo oficial y listar las actas vinculadas al expediente del comerciante', async () => {
        const catalogo = infraccionService.listarCatalogoInfracciones();
        assert.ok(catalogo.length >= 6);

        infraccionService.registrarActaInfraccion({
            id_puesto: 1,
            id_fiscalizador: 3,
            tipo_infraccion: 'INVASION_CORREDOR_PEATONAL',
            observacion: 'Toldo colocado excediendo 1.5m hacia el corredor de evacuación.',
            foto_evidencia_url: 'https://muni.gob.pe/evidencias/toldo.jpg'
        });

        const expediente = infraccionService.obtenerExpedienteComerciante(5);
        assert.strictEqual(expediente.total_infracciones, 2);
        assert.strictEqual(expediente.comerciante.dni, '45871234');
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
