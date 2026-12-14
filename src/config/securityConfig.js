// ============================================================================
// CONFIGURACIÓN Y GESTIÓN SEGURA DE SECRETOS (PATCH-010)
// Separa claves de autenticación y firma QR, prohíbe secretos débiles o
// respaldos hardcodeados en producción y valida el entorno al iniciar.
// ============================================================================

const crypto = require('crypto');

const WEAK_SECRET_VALUES = new Set([
    'MPH_HUAMANGA_FERIA_SEGURA_2026_SECRET_KEY',
    'secret',
    'changeme',
    'default',
    '123456',
    'password',
    'dev-secret',
    'test-secret',
    'reemplazar_por_secreto_hex_64_caracteres',
    'reemplazar_por_otro_secreto_hex_64_caracteres'
]);

const MIN_SECRET_LENGTH = 32;

// Secretos efímeros por proceso únicamente para entornos no productivos
let ephemeralAuthSecret = null;
let ephemeralQrSecret = null;

function isProduction() {
    return process.env.NODE_ENV === 'production';
}

function isValidStrongSecret(secret, minLength = MIN_SECRET_LENGTH) {
    if (typeof secret !== 'string') return false;
    const trimmed = secret.trim();
    if (trimmed.length < minLength) return false;
    if (WEAK_SECRET_VALUES.has(trimmed)) return false;
    // Evitar secretos de baja entropía (ej. mismo carácter repetido)
    if (new Set(trimmed).size < 8) return false;
    return true;
}

function getAuthTokenSecret() {
    const envSecret = process.env.AUTH_TOKEN_SECRET;
    const qrSecret = process.env.QR_HMAC_SECRET;

    if (isProduction()) {
        if (!isValidStrongSecret(envSecret)) {
            throw new Error(
                'CONFIGURACIÓN INVÁLIDA EN PRODUCCIÓN: AUTH_TOKEN_SECRET debe estar definido, ' +
                `tener al menos ${MIN_SECRET_LENGTH} caracteres de alta entropía y no usar valores por defecto.`
            );
        }
        if (qrSecret && envSecret.trim() === qrSecret.trim()) {
            throw new Error(
                'CONFIGURACIÓN INVÁLIDA EN PRODUCCIÓN: AUTH_TOKEN_SECRET y QR_HMAC_SECRET deben ser claves distintas.'
            );
        }
        return envSecret.trim();
    }

    if (typeof envSecret === 'string' && envSecret.trim().length > 0) {
        if (qrSecret && envSecret.trim() === qrSecret.trim()) {
            throw new Error('AUTH_TOKEN_SECRET y QR_HMAC_SECRET deben ser claves distintas.');
        }
        return envSecret.trim();
    }

    if (!ephemeralAuthSecret) {
        ephemeralAuthSecret = 'fsh_is382_grupo10_dev_auth_token_secret_2026_estable_a1b2c3d4';
    }
    return ephemeralAuthSecret;
}

function getQrHmacSecret() {
    const envSecret = process.env.QR_HMAC_SECRET;
    const authSecret = process.env.AUTH_TOKEN_SECRET;

    if (isProduction()) {
        if (!isValidStrongSecret(envSecret)) {
            throw new Error(
                'CONFIGURACIÓN INVÁLIDA EN PRODUCCIÓN: QR_HMAC_SECRET debe estar definido, ' +
                `tener al menos ${MIN_SECRET_LENGTH} caracteres de alta entropía y no usar el secreto legado.`
            );
        }
        if (authSecret && envSecret.trim() === authSecret.trim()) {
            throw new Error(
                'CONFIGURACIÓN INVÁLIDA EN PRODUCCIÓN: QR_HMAC_SECRET y AUTH_TOKEN_SECRET deben ser claves distintas.'
            );
        }
        return envSecret.trim();
    }

    if (typeof envSecret === 'string' && envSecret.trim().length > 0) {
        if (authSecret && envSecret.trim() === authSecret.trim()) {
            throw new Error('QR_HMAC_SECRET y AUTH_TOKEN_SECRET deben ser claves distintas.');
        }
        return envSecret.trim();
    }

    if (!ephemeralQrSecret) {
        ephemeralQrSecret = 'fsh_is382_grupo10_dev_qr_hmac_secret_2026_estable_z9y8x7w6';
    }
    return ephemeralQrSecret;
}

function allowDemoSeedPlaintext() {
    return !isProduction();
}

function validateSecurityConfig() {
    const authSecret = getAuthTokenSecret();
    const qrSecret = getQrHmacSecret();

    if (authSecret === qrSecret) {
        throw new Error('AUTH_TOKEN_SECRET y QR_HMAC_SECRET no pueden ser idénticos.');
    }

    return {
        valid: true,
        mode: isProduction() ? 'production' : (process.env.NODE_ENV || 'development'),
        demoSeedPlaintextAllowed: allowDemoSeedPlaintext()
    };
}

module.exports = {
    WEAK_SECRET_VALUES,
    MIN_SECRET_LENGTH,
    isProduction,
    isValidStrongSecret,
    getAuthTokenSecret,
    getQrHmacSecret,
    allowDemoSeedPlaintext,
    validateSecurityConfig
};
