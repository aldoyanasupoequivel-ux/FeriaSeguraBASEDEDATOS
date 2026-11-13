// ============================================================================
// SUITE DE PRUEBAS JEST: HISTORIA FSAH-6 / SUBTAREA FSAH-14
// Módulo: Empadronamiento Digital Ciudadano
// Funcionalidad: Validación estricta de estructura de DNI (8 dígitos numéricos)
// ============================================================================

const { validarFormatoDni } = require('../src/services/comercianteService');

describe('FSAH-14: Validación de Estructura de DNI (8 dígitos) - Jest', () => {

    describe('Casos Válidos (Camino Feliz y Bordes Permitidos)', () => {
        test('Caso 1: DNI válido estándar de exactamente 8 dígitos numéricos ("70891234")', () => {
            expect(validarFormatoDni('70891234')).toBe(true);
        });

        test('Caso 12: DNI válido con cero inicial ("01234567") conserva el cero y es aceptado', () => {
            expect(validarFormatoDni('01234567')).toBe(true);
        });
    });

    describe('Casos Inválidos por Longitud Incorrecta', () => {
        test('Caso 2: DNI de 7 dígitos ("1234567") es rechazado por longitud insuficiente', () => {
            expect(validarFormatoDni('1234567')).toBe(false);
        });

        test('Caso 3: DNI de 9 dígitos ("123456789") es rechazado por longitud excedida', () => {
            expect(validarFormatoDni('123456789')).toBe(false);
        });

        test('Caso 9: DNI como cadena vacía ("") es rechazado', () => {
            expect(validarFormatoDni('')).toBe(false);
        });
    });

    describe('Casos Inválidos por Caracteres No Permitidos o Espacios', () => {
        test('Caso 4: DNI que contiene letras ("4587A234") es rechazado', () => {
            expect(validarFormatoDni('4587A234')).toBe(false);
        });

        test('Caso 5: DNI con espacios internos ("1234 567") es rechazado', () => {
            expect(validarFormatoDni('1234 567')).toBe(false);
        });

        test('Caso 6: DNI con espacio en blanco al inicio (" 12345678") es rechazado', () => {
            expect(validarFormatoDni(' 12345678')).toBe(false);
        });

        test('Caso 7: DNI con espacio en blanco al final ("12345678 ") es rechazado', () => {
            expect(validarFormatoDni('12345678 ')).toBe(false);
        });

        test('Caso 8: DNI con caracteres especiales o guiones ("1234-678") es rechazado', () => {
            expect(validarFormatoDni('1234-678')).toBe(false);
        });

        test('Caso 14: DNI con dígitos numéricos no ASCII ("٠١٢٣٤٥٦٧" o "１２３４５６７８") es rechazado', () => {
            expect(validarFormatoDni('٠١٢٣٤٥٦٧')).toBe(false);
            expect(validarFormatoDni('１２３４５６７８')).toBe(false);
        });

        test('Caso 15: DNI con saltos de línea ("1234\\n567" o "12345678\\n") es rechazado', () => {
            expect(validarFormatoDni('1234\n567')).toBe(false);
            expect(validarFormatoDni('12345678\n')).toBe(false);
        });
    });

    describe('Casos Inválidos por Tipos de Datos No Válidos', () => {
        test('Caso 10: DNI nulo (null) es rechazado', () => {
            expect(validarFormatoDni(null)).toBe(false);
        });

        test('Caso 11: DNI ausente o indefinido (undefined) es rechazado', () => {
            expect(validarFormatoDni(undefined)).toBe(false);
        });

        test('Caso 13: DNI recibido como tipo numérico (12345678) es rechazado (exige string)', () => {
            expect(validarFormatoDni(12345678)).toBe(false);
        });

        test('Caso 16: DNI recibido como objeto o arreglo ({}, []) es rechazado', () => {
            expect(validarFormatoDni(['70891234'])).toBe(false);
            expect(validarFormatoDni({ dni: '70891234' })).toBe(false);
        });
    });
});

