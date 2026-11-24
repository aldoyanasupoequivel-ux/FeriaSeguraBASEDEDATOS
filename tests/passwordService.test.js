// ============================================================================
// SUITE DE PRUEBAS UNITARIAS: PASSWORD SERVICE (FSAH-15)
// Modulo: Seguridad y Hashing de Contraseñas
// Algoritmo: scrypt asincrono nativo (OWASP N=131072, r=8, p=1)
// ============================================================================

const {
    hashearPassword,
    verificarPassword,
    validarPoliticaPassword,
    PASSWORD_POLICY,
    SCRYPT_CONFIG
} = require('../src/services/passwordService');

describe('FSAH-15: Servicio de Contraseñas Seguras (scrypt OWASP)', () => {

    describe('Validacion de Politica de Contraseñas (Minimo 8 caracteres)', () => {
        test('Caso 1: Contraseña o frase de longitud valida (>= 8 y <= 64) es aceptada', () => {
            const res0 = validarPoliticaPassword('Clave12#'); // 8 caracteres exactos
            expect(res0.valido).toBe(true);

            const res1 = validarPoliticaPassword('HuamangaSegura2026#Exito');
            expect(res1.valido).toBe(true);

            // Permite frases de contraseña con espacios naturales
            const res2 = validarPoliticaPassword('comerciante ambulante huamanga seguro');
            expect(res2.valido).toBe(true);
        });

        test('Caso 2: Contraseña con longitud inferior a 8 caracteres es rechazada', () => {
            const res = validarPoliticaPassword('Clave12'); // 7 caracteres
            expect(res.valido).toBe(false);
            expect(res.mensaje).toContain('al menos 8 caracteres');
        });

        test('Caso 3: Contraseña que supera la longitud maxima de 64 caracteres es rechazada', () => {
            const longPass = 'A'.repeat(65);
            const res = validarPoliticaPassword(longPass);
            expect(res.valido).toBe(false);
            expect(res.mensaje).toContain('no debe superar los 64 caracteres');
        });

        test('Caso 4: Tipos de datos no string son rechazados', () => {
            expect(validarPoliticaPassword(null).valido).toBe(false);
            expect(validarPoliticaPassword(undefined).valido).toBe(false);
            expect(validarPoliticaPassword(123456789012345).valido).toBe(false);
            expect(validarPoliticaPassword({}).valido).toBe(false);
        });
    });

    describe('Generacion y Verificacion Criptografica con scrypt OWASP', () => {
        const passwordTest = 'HuamangaSegura2026#Feria';

        test('Caso 5: Genera un hash con formato estructurado scrypt con parametros OWASP (N=131072)', async () => {
            const hash = await hashearPassword(passwordTest);
            expect(typeof hash).toBe('string');
            expect(hash.startsWith('scrypt$v=1$n=131072$r=8$p=1$')).toBe(true);

            const parts = hash.split('$');
            expect(parts.length).toBe(7);
            expect(parts[5].length).toBe(32); // Sal de 16 bytes = 32 caracteres hex
            expect(parts[6].length).toBe(128); // Hash de 64 bytes = 128 caracteres hex
        }, 10000);

        test('Caso 6: Hashes distintos para la misma contraseña debido a la sal aleatoria', async () => {
            const hash1 = await hashearPassword(passwordTest);
            const hash2 = await hashearPassword(passwordTest);
            expect(hash1).not.toBe(hash2);
        }, 10000);

        test('Caso 7: Verificacion exitosa con la contraseña correcta', async () => {
            const hash = await hashearPassword(passwordTest);
            const coincide = await verificarPassword(passwordTest, hash);
            expect(coincide).toBe(true);
        }, 10000);

        test('Caso 8: Verificacion rechazada con una contraseña incorrecta', async () => {
            const hash = await hashearPassword(passwordTest);
            const coincide = await verificarPassword('OtraClaveTotalmenteDistinta1#MasLarga', hash);
            expect(coincide).toBe(false);
        }, 10000);

        test('Caso 9: Rechazo de hash con version desconocida sin lanzar excepciones', async () => {
            const hashVersionDesconocida = 'scrypt$v=2$n=131072$r=8$p=1$' + 'a'.repeat(32) + '$' + 'b'.repeat(128);
            expect(await verificarPassword(passwordTest, hashVersionDesconocida)).toBe(false);
        });

        test('Caso 10: Rechazo de hash con parametros manipulados no soportados (ej. N=16384)', async () => {
            const hashParametrosAlterados = 'scrypt$v=1$n=16384$r=8$p=1$' + 'a'.repeat(32) + '$' + 'b'.repeat(128);
            expect(await verificarPassword(passwordTest, hashParametrosAlterados)).toBe(false);
        });

        test('Caso 11: Rechazo de sal con longitud incorrecta o caracteres no hexadecimales', async () => {
            const salCorta = 'scrypt$v=1$n=131072$r=8$p=1$' + 'a'.repeat(30) + '$' + 'b'.repeat(128);
            expect(await verificarPassword(passwordTest, salCorta)).toBe(false);

            const salNoHex = 'scrypt$v=1$n=131072$r=8$p=1$' + 'z'.repeat(32) + '$' + 'b'.repeat(128);
            expect(await verificarPassword(passwordTest, salNoHex)).toBe(false);
        });

        test('Caso 12: Rechazo de clave derivada con longitud incorrecta', async () => {
            const hashCorto = 'scrypt$v=1$n=131072$r=8$p=1$' + 'a'.repeat(32) + '$' + 'b'.repeat(100);
            expect(await verificarPassword(passwordTest, hashCorto)).toBe(false);
        });

        test('Caso 13: Rechazo ante tipos no string o valores corruptos sin exponer excepciones', async () => {
            expect(await verificarPassword(passwordTest, null)).toBe(false);
            expect(await verificarPassword(passwordTest, '')).toBe(false);
            expect(await verificarPassword(null, 'scrypt$v=1$n=131072$r=8$p=1$' + 'a'.repeat(32) + '$' + 'b'.repeat(128))).toBe(false);
        });

        test('Caso 14: Rechazo de intento de hashear tipos no string', async () => {
            await expect(hashearPassword(null)).rejects.toThrow(TypeError);
            await expect(hashearPassword(12345678)).rejects.toThrow(TypeError);
        });
    });
});
