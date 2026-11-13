// ============================================================================
// SERVICIO DE SEGURIDAD Y HASHING DE CONTRASEÑAS (FSAH-6 / FSAH-15)
// Historia: FSAH-6 (HU-03) | Subtarea: FSAH-15
// Modulo: Seguridad y Control de Acceso
// Algoritmo: scrypt asincrono nativo (Node.js crypto)
// Configuracion alineada a OWASP Password Storage Cheat Sheet
// ============================================================================

const crypto = require('crypto');
const util = require('util');

const scryptAsync = util.promisify(crypto.scrypt);

// Configuracion criptografica recomendada por OWASP
const SCRYPT_CONFIG = Object.freeze({
    version: '1',
    cost: 131072,            // N: Factor de costo CPU/memoria (2^17)
    blockSize: 8,            // r: Tamaño de bloque
    parallelization: 1,      // p: Factor de paralelismo
    keylen: 64,              // Longitud de clave derivada en bytes (512 bits)
    saltlen: 16,             // Longitud de la sal aleatoria en bytes (128 bits)
    maxmem: 256 * 1024 * 1024 // 256 MB maximo de memoria para derivacion segura
});

// Politica moderna de contraseñas seguras para cuentas ciudadanas sin MFA
// Longitud minima de 15 caracteres; permite frases de contraseña sin restricciones arbitrarias
const PASSWORD_POLICY = Object.freeze({
    minLength: 15,
    maxLength: 64
});

// Patron estricto para validar hashes compatibles con la configuracion soportada
// scrypt$v=1$n=131072$r=8$p=1$<salt_hex_32>$<hash_hex_128>
const HASH_FORMAT_REGEX = /^scrypt\$v=1\$n=131072\$r=8\$p=1\$([0-9a-f]{32})\$([0-9a-f]{128})$/i;

/**
 * Valida si una contraseña candidata cumple con la politica de longitud y formato.
 * Permite frases de contraseña sin forzar combinaciones arbitrarias de caracteres.
 *
 * @param {any} password - Valor a evaluar
 * @returns {{ valido: boolean, mensaje?: string }} Resultado de la validacion
 */
function validarPoliticaPassword(password) {
    if (typeof password !== 'string') {
        return { valido: false, mensaje: 'La contraseña debe ser una cadena de texto.' };
    }
    if (password.length < PASSWORD_POLICY.minLength) {
        return {
            valido: false,
            mensaje: `La contraseña debe contener al menos ${PASSWORD_POLICY.minLength} caracteres.`
        };
    }
    if (password.length > PASSWORD_POLICY.maxLength) {
        return {
            valido: false,
            mensaje: `La contraseña no debe superar los ${PASSWORD_POLICY.maxLength} caracteres.`
        };
    }
    return { valido: true };
}

/**
 * Genera un hash criptografico seguro mediante scrypt asincrono y sal aleatoria individual.
 * Formato resultante: scrypt$v=1$n=131072$r=8$p=1$<salt_hex>$<hash_hex>
 *
 * @param {string} password - Contraseña en texto plano
 * @returns {Promise<string>} Hash estructurado almacenable en usuarios.password_hash
 */
async function hashearPassword(password) {
    if (typeof password !== 'string') {
        throw new TypeError('La contraseña a hashear debe ser una cadena de texto.');
    }

    const salt = crypto.randomBytes(SCRYPT_CONFIG.saltlen);

    const derivedKey = await scryptAsync(password, salt, SCRYPT_CONFIG.keylen, {
        cost: SCRYPT_CONFIG.cost,
        blockSize: SCRYPT_CONFIG.blockSize,
        parallelization: SCRYPT_CONFIG.parallelization,
        maxmem: SCRYPT_CONFIG.maxmem
    });

    const saltHex = salt.toString('hex').toLowerCase();
    const hashHex = derivedKey.toString('hex').toLowerCase();

    return `scrypt$v=${SCRYPT_CONFIG.version}$n=${SCRYPT_CONFIG.cost}$r=${SCRYPT_CONFIG.blockSize}$p=${SCRYPT_CONFIG.parallelization}$${saltHex}$${hashHex}`;
}

/**
 * Verifica si una contraseña coincide exactamente con el hash estructurado.
 * Valida estrictamente el algoritmo, version, parametros y longitudes hexadecimales antes de derivar.
 * Utiliza crypto.timingSafeEqual para prevenir ataques de tiempo.
 *
 * @param {string} password - Contraseña a verificar
 * @param {string} storedHash - Hash estructurado registrado
 * @returns {Promise<boolean>} true si coincide, false en caso contrario o ante formato invalido
 */
async function verificarPassword(password, storedHash) {
    if (typeof password !== 'string' || typeof storedHash !== 'string') {
        return false;
    }

    // Validacion estricta de estructura completa y lista blanca de parametros soportados
    const match = storedHash.match(HASH_FORMAT_REGEX);
    if (!match) {
        return false;
    }

    const saltHex = match[1];
    const hashHex = match[2];

    const salt = Buffer.from(saltHex, 'hex');
    const expectedHash = Buffer.from(hashHex, 'hex');

    if (salt.length !== SCRYPT_CONFIG.saltlen || expectedHash.length !== SCRYPT_CONFIG.keylen) {
        return false;
    }

    try {
        const derivedKey = await scryptAsync(password, salt, SCRYPT_CONFIG.keylen, {
            cost: SCRYPT_CONFIG.cost,
            blockSize: SCRYPT_CONFIG.blockSize,
            parallelization: SCRYPT_CONFIG.parallelization,
            maxmem: SCRYPT_CONFIG.maxmem
        });

        return crypto.timingSafeEqual(expectedHash, derivedKey);
    } catch {
        return false;
    }
}

module.exports = {
    validarPoliticaPassword,
    hashearPassword,
    verificarPassword,
    PASSWORD_POLICY,
    SCRYPT_CONFIG
};
