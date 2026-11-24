// ============================================================================
// SUITE DE PRUEBAS JEST: HISTORIA FSAH-6 / SUBTAREA FSAH-14
// Módulo: Empadronamiento Digital Ciudadano
// Funcionalidad: Validación estricta de estructura de DNI (8 dígitos numéricos)
// ============================================================================

const {
    validarFormatoDni,
    validarDatosRegistro,
    existeDni,
    registrarComerciante,
    GIROS_PERMITIDOS,
    MENSAJE_DNI_DUPLICADO
} = require('../src/services/comercianteService');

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

    describe('FSAH-15: Validacion Unitaria del Formulario de Registro de Comerciantes', () => {
        const datosBaseValidos = {
            dni: '70891234',
            nombres: 'Juan Carlos',
            apellidos: 'Pérez Huamán',
            telefono: '966112233',
            direccion: 'Av. Mariscal Cáceres 101',
            giro_comercial: 'ARTESANIAS',
            password: 'PasswordSegura2026#'
        };

        test('Caso 17: Datos de registro validos y completos son aceptados', () => {
            const res = validarDatosRegistro(datosBaseValidos);
            expect(res.valido).toBe(true);
            expect(res.errores.length).toBe(0);
        });

        test('Caso 18: Rechazo de registro cuando el DNI tiene formato invalido', () => {
            const res = validarDatosRegistro({ ...datosBaseValidos, dni: '123' });
            expect(res.valido).toBe(false);
            expect(res.errores).toContain('El DNI debe contener exactamente 8 dígitos numéricos.');
        });

        test('Caso 19: Rechazo cuando nombres o apellidos estan vacios o son solo espacios', () => {
            const res1 = validarDatosRegistro({ ...datosBaseValidos, nombres: '   ' });
            expect(res1.valido).toBe(false);
            expect(res1.errores.some(e => e.includes('nombres'))).toBe(true);

            const res2 = validarDatosRegistro({ ...datosBaseValidos, apellidos: '' });
            expect(res2.valido).toBe(false);
            expect(res2.errores.some(e => e.includes('apellidos'))).toBe(true);
        });

        test('Caso 20: Rechazo cuando nombres o apellidos superan el limite de 80 caracteres', () => {
            const nombresLargos = 'A'.repeat(81);
            const res = validarDatosRegistro({ ...datosBaseValidos, nombres: nombresLargos });
            expect(res.valido).toBe(false);
            expect(res.errores.some(e => e.includes('80 caracteres'))).toBe(true);
        });

        test('Caso 21: Rechazo cuando el telefono excede 15 caracteres o esta vacio', () => {
            const res1 = validarDatosRegistro({ ...datosBaseValidos, telefono: '1234567890123456' });
            expect(res1.valido).toBe(false);
            expect(res1.errores.some(e => e.includes('15 caracteres'))).toBe(true);

            const res2 = validarDatosRegistro({ ...datosBaseValidos, telefono: '   ' });
            expect(res2.valido).toBe(false);
        });

        test('Caso 22: Rechazo cuando la direccion excede 150 caracteres o esta vacia', () => {
            const res1 = validarDatosRegistro({ ...datosBaseValidos, direccion: 'A'.repeat(151) });
            expect(res1.valido).toBe(false);
            expect(res1.errores.some(e => e.includes('150 caracteres'))).toBe(true);

            const res2 = validarDatosRegistro({ ...datosBaseValidos, direccion: '' });
            expect(res2.valido).toBe(false);
        });

        test('Caso 23: Rechazo de giro comercial no autorizado', () => {
            const res = validarDatosRegistro({ ...datosBaseValidos, giro_comercial: 'PIROTECNIA' });
            expect(res.valido).toBe(false);
            expect(res.errores.some(e => e.includes('giro comercial'))).toBe(true);
        });

        test('Caso 24: Aceptacion de cada uno de los 5 giros comerciales oficiales (incluyendo OTROS)', () => {
            expect(GIROS_PERMITIDOS).toContain('OTROS');
            for (const giro of GIROS_PERMITIDOS) {
                const res = validarDatosRegistro({ ...datosBaseValidos, giro_comercial: giro });
                expect(res.valido).toBe(true);
            }
        });

        test('Caso 25: Rechazo de contraseña que incumple politica de seguridad (menos de 8 caracteres)', () => {
            const res = validarDatosRegistro({ ...datosBaseValidos, password: 'corta' });
            expect(res.valido).toBe(false);
            expect(res.errores.some(e => e.includes('al menos 8 caracteres'))).toBe(true);
        });

        test('Caso 26: Rechazo cuando se envia un tipo de dato no objeto o nulo', () => {
            expect(validarDatosRegistro(null).valido).toBe(false);
            expect(validarDatosRegistro([]).valido).toBe(false);
            expect(validarDatosRegistro('string').valido).toBe(false);
        });

        test('Caso 27: El mensaje de DNI duplicado coincide exactamente con el exigido por Jira', () => {
            expect(MENSAJE_DNI_DUPLICADO).toBe('El DNI ingresado ya cuenta con un registro activo en el sistema');
        });

        test('Caso 28: existeDni arroja error controlado INVALID_DNI_FORMAT ante DNI invalido sin consultar la base de datos', async () => {
            await expect(existeDni('123')).rejects.toMatchObject({
                message: 'El formato del DNI debe ser exactamente de 8 dígitos numéricos.',
                code: 'INVALID_DNI_FORMAT'
            });

            await expect(existeDni('DNI_LETRAS')).rejects.toMatchObject({
                code: 'INVALID_DNI_FORMAT'
            });

            await expect(existeDni(null)).rejects.toMatchObject({
                code: 'INVALID_DNI_FORMAT'
            });
        });

        test('Caso 29: registrarComerciante rechaza y aborta transaccion si la cuenta de usuario se encuentra inactiva', async () => {
            const connection = require('../src/db/connection');
            const mockClient = {
                query: jest.fn().mockImplementation((sql) => {
                    if (typeof sql === 'string' && sql.startsWith('BEGIN')) return Promise.resolve();
                    if (typeof sql === 'string' && sql.startsWith('ROLLBACK')) return Promise.resolve();
                    if (typeof sql === 'string' && (sql.includes('comerciantes') || sql.includes('usuarios'))) {
                        return Promise.resolve({
                            rowCount: 1,
                            rows: [{ id_comerciante: null, id_usuario: 88, activo: false }]
                        });
                    }
                    return Promise.resolve({ rowCount: 0, rows: [] });
                }),
                release: jest.fn()
            };

            const spyGetClient = jest.spyOn(connection, 'getClient').mockResolvedValue(mockClient);

            try {
                await expect(registrarComerciante(datosBaseValidos)).rejects.toMatchObject({
                    code: 'INACTIVE_ACCOUNT',
                    message: 'La cuenta asociada al DNI ingresado se encuentra inactiva. Comuníquese con la administración municipal para su reactivación.'
                });
                expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
                expect(mockClient.release).toHaveBeenCalled();
            } finally {
                spyGetClient.mockRestore();
            }
        });

        test('Caso 30: Si ocurre un fallo durante ROLLBACK, se descarta la conexion dañada llamando release(true)', async () => {
            const connection = require('../src/db/connection');
            const mockClient = {
                query: jest.fn().mockImplementation((sql) => {
                    if (typeof sql === 'string' && sql.startsWith('BEGIN')) return Promise.resolve();
                    if (typeof sql === 'string' && sql.startsWith('ROLLBACK')) {
                        return Promise.reject(new Error('Fallo simulado de conexion en ROLLBACK'));
                    }
                    throw new Error('Error forzado en consulta transaccional');
                }),
                release: jest.fn()
            };

            const spyGetClient = jest.spyOn(connection, 'getClient').mockResolvedValue(mockClient);
            const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

            try {
                await expect(registrarComerciante(datosBaseValidos)).rejects.toThrow('Error forzado en consulta transaccional');
                expect(mockClient.release).toHaveBeenCalledWith(true);
            } finally {
                spyGetClient.mockRestore();
                consoleSpy.mockRestore();
            }
        });
    });
});

