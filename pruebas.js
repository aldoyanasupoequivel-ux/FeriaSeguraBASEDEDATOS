// ============================================================================
// SUITE DE PRUEBAS AUTOMATIZADAS: HISTORIA FSAH-4
// Módulo: Autenticación Unificada y Matriz Dinámica ACL
// Criterios de Aceptación: Dado - Cuando - Entonces
// ============================================================================

const assert = require('assert');
const authService = require('./src/services/authService');
const aclService = require('./src/services/aclService');
const { db, inicializarMatrizACL } = require('./src/db');

let pruebasPasadas = 0;
let pruebasFalladas = 0;

function test(nombre, fn) {
    try {
        fn();
        console.log(`  ✅ PASÓ: ${nombre}`);
        pruebasPasadas++;
    } catch (err) {
        console.error(`  ❌ FALLÓ: ${nombre}`);
        console.error(`     Error: ${err.message}`);
        pruebasFalladas++;
    }
}

console.log('================================================================');
console.log('🧪 EJECUTANDO PRUEBAS UNITARIAS - HISTORIA FSAH-4 (SEGURIDAD & ACL)');
console.log('================================================================\n');

// Reiniciar estado
inicializarMatrizACL();

// ----------------------------------------------------------------------------
// CRITERIO 1: Acceso de Funcionario por Código Institucional
// ----------------------------------------------------------------------------
console.log('📌 CRITERIO 1: Acceso de Funcionarios por Código Institucional');

test('Dado un Administrador con código ADM-2026-01, Cuando inicia sesión con su clave, Entonces el sistema lo autentica y retorna rol ADMIN_MUNICIPAL', () => {
    const res = authService.login('ADM-2026-01', 'Muni2026#');
    assert.strictEqual(res.usuario.identificador, 'ADM-2026-01');
    assert.strictEqual(res.usuario.rol, 'ADMIN_MUNICIPAL');
    assert.strictEqual(res.usuario.tipo_identificador, 'CODIGO_INSTITUCIONAL');
    assert.ok(res.token, 'Debe emitir un token');
    assert.ok(res.permisos.includes('FERIAS_CONFIGURAR'), 'Debe tener permiso de configurar ferias');
});

test('Dado un Fiscalizador con código FIS-2026-05, Cuando inicia sesión, Entonces el sistema valida su rol y datos de Serenazgo', () => {
    const res = authService.login('FIS-2026-05', 'Muni2026#');
    assert.strictEqual(res.usuario.identificador, 'FIS-2026-05');
    assert.strictEqual(res.usuario.rol, 'FISCALIZADOR');
    assert.ok(res.permisos.includes('QR_ESCANEAR_MOVIL'), 'Debe tener permiso de escanear QR móvil');
});

// ----------------------------------------------------------------------------
// CRITERIO 2: Acceso de Comerciante por DNI Único
// ----------------------------------------------------------------------------
console.log('\n📌 CRITERIO 2: Acceso de Comerciantes por DNI (8 Dígitos)');

test('Dado un Comerciante con DNI 45871234, Cuando inicia sesión, Entonces el sistema reconoce su identidad ciudadana y permisos de postulación', () => {
    const res = authService.login('45871234', 'Muni2026#');
    assert.strictEqual(res.usuario.identificador, '45871234');
    assert.strictEqual(res.usuario.rol, 'COMERCIANTE');
    assert.strictEqual(res.usuario.tipo_identificador, 'DNI_CIUDADANO');
    assert.ok(res.permisos.includes('PUESTO_POSTULAR'), 'Debe tener permiso de postulación a puesto');
});

// ----------------------------------------------------------------------------
// CRITERIO 3: Matriz Dinámica ACL en Tiempo Real
// ----------------------------------------------------------------------------
console.log('\n📌 CRITERIO 3: Matriz Dinámica ACL (Switches en Tiempo Real)');

test('Dado el Superadmin, Cuando desactiva el switch de QR_ESCANEAR_MOVIL (id:13) para FISCALIZADOR (id:3), Entonces el permiso pasa a FALSE de inmediato', () => {
    // 1. Verificar estado inicial: activo
    assert.strictEqual(aclService.verificarPermiso(3, 'QR_ESCANEAR_MOVIL'), true);

    // 2. Ejecutar toggle del switch
    const resultado = aclService.togglePermiso(3, 13, 'superadmin');
    assert.strictEqual(resultado.nuevo_estado, false);

    // 3. Verificar que la consulta en tiempo real responde FALSE
    assert.strictEqual(aclService.verificarPermiso(3, 'QR_ESCANEAR_MOVIL'), false);

    // 4. Los permisos efectivos del usuario ya no deben incluirlo
    const permisosEfectivos = aclService.obtenerPermisosEfectivos(3);
    assert.ok(!permisosEfectivos.includes('QR_ESCANEAR_MOVIL'), 'No debe tener el permiso revocado');
});

test('Dado el Superadmin, Cuando vuelve a activar el switch de QR_ESCANEAR_MOVIL, Entonces el permiso se restablece a TRUE', () => {
    const resultado = aclService.togglePermiso(3, 13, 'superadmin');
    assert.strictEqual(resultado.nuevo_estado, true);
    assert.strictEqual(aclService.verificarPermiso(3, 'QR_ESCANEAR_MOVIL'), true);
});

// ----------------------------------------------------------------------------
// CRITERIO 4: Casos Borde y Seguridad
// ----------------------------------------------------------------------------
console.log('\n📌 CRITERIO 4: Casos Borde y Reglas de Seguridad');

test('Dado credenciales erróneas, Cuando intenta hacer login, Entonces el sistema rechaza la petición con error claro', () => {
    assert.throws(() => {
        authService.login('superadmin', 'PasswordEquivocada123');
    }, /Credenciales incorrectas/);
});

test('Dado un identificador no registrado, Cuando intenta hacer login, Entonces el sistema rechaza y no crea cuentas fantasmas', () => {
    assert.throws(() => {
        authService.login('ADM-9999-99', 'Cualquiera#');
    }, /Credenciales incorrectas/);
});

test('Dado un identificador con longitud excesiva o basura (>15 caracteres), Cuando intenta ingresar, Entonces el backend rechaza por validación de seguridad', () => {
    assert.throws(() => {
        authService.login('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'Password123#');
    }, /Identificador no válido/);
});

test('Dado un DNI con longitud incorrecta (ej: 5 dígitos), Cuando intenta ingresar, Entonces el backend rechaza exigiendo exactamente 8 números', () => {
    assert.throws(() => {
        authService.login('12345', 'Password123#');
    }, /Debe tener exactamente 8 dígitos/);
});

test('Dado un intento de inyección de caracteres especiales o SQL, Cuando se envía, Entonces el backend rechaza por caracteres no permitidos', () => {
    assert.throws(() => {
        authService.login("adm' OR 1=1", 'Password123#');
    }, /caracteres inválidos/);
});

test('Dado el Superadmin, Cuando intenta revocar su propio permiso de gestión de la matriz, Entonces el sistema lo bloquea por seguridad', () => {
    assert.throws(() => {
        aclService.togglePermiso(1, 1, 'superadmin');
    }, /Por seguridad, no se puede revocar el permiso de gestión ACL al Superadministrador/);
});

// ----------------------------------------------------------------------------
// CRITERIO 5: Generación Automática de Códigos Institucionales
// ----------------------------------------------------------------------------
console.log('\n📌 CRITERIO 5: Alta de Funcionarios con Código Institucional Único');

test('Dado un nuevo trabajador para Fiscalización, Cuando el Superadmin lo registra, Entonces genera automáticamente su código FIS-2026-XX', () => {
    const nuevo = aclService.crearFuncionario({
        nombres: 'Edgar',
        apellidos: 'Bendezú Rojas',
        id_rol: 3, // FISCALIZADOR
        area_municipal: 'Subgerencia de Serenazgo',
        cargo: 'Inspector Nocturno'
    });

    assert.ok(nuevo.codigo_institucional.startsWith('FIS-'), 'El código debe iniciar con FIS-');
    assert.strictEqual(nuevo.rol, 'FISCALIZADOR');

    // Probar que el nuevo funcionario puede iniciar sesión inmediatamente con su código
    const loginRes = authService.login(nuevo.codigo_institucional, 'Muni2026#');
    assert.strictEqual(loginRes.usuario.identificador, nuevo.codigo_institucional);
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

