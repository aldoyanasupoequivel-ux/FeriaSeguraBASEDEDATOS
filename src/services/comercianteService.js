// ============================================================================
// SERVICIO DE COMERCIANTES Y EMPADRONAMIENTO (FSAH-6)
// Subtarea: FSAH-14 - Validación de estructura de DNI de 8 dígitos
// ============================================================================

/**
 * Valida si un valor cumple estrictamente la estructura formal de un DNI peruano:
 * - Debe ser de tipo string primitivo.
 * - Debe tener exactamente 8 caracteres.
 * - Debe estar compuesto exclusivamente por dígitos numéricos ASCII (0-9).
 * - Conserva y valida ceros iniciales (ej. '01234567').
 * - Rechaza letras, espacios, caracteres especiales, saltos de línea y dígitos no ASCII.
 * - Rechaza valores nulos, indefinidos, números, arreglos u objetos.
 *
 * @param {any} dni - Valor a evaluar
 * @returns {boolean} true si el formato es estrictamente válido, false en caso contrario
 */
function validarFormatoDni(dni) {
    // 1. Verificación estricta de tipo de dato: solo acepta string primitivo
    if (typeof dni !== 'string') {
        return false;
    }

    // 2. Verificación de longitud exacta: exactamente 8 caracteres
    if (dni.length !== 8) {
        return false;
    }

    // 3. Verificación de dígitos numéricos ASCII puros (del 0 al 9)
    // El patrón ^[0-9]{8}$ con anclas de inicio y fin garantiza que:
    // - No existan espacios en blanco al inicio, al final ni intermedios.
    // - No existan letras ni caracteres especiales (guiones, símbolos).
    // - No existan saltos de línea (\n, \r).
    // - No se acepten dígitos no ASCII (como dígitos arábigos o fullwidth unicode).
    return /^[0-9]{8}$/.test(dni);
}

module.exports = {
    validarFormatoDni
};
