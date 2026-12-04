// ============================================================================
// VALIDADOR ESTRICTO DE IMÁGENES Y EVIDENCIAS FOTOGRÁFICAS (PATCH-006)
// Permite únicamente JPEG, PNG y WEBP; rechaza SVG, XSS, rutas transversales
// y protocolos peligrosos (javascript:, data:text/html, file:, etc.).
// ============================================================================

const ALLOWED_IMAGE_MIMES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp'
]);

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

function crearErrorValidacion(mensaje, codigo = 'FORMATO_IMAGEN_NO_PERMITIDO') {
    const err = new Error(mensaje);
    err.status = 422;
    err.codigo = codigo;
    return err;
}

function verificarMagicBytes(mime, buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
    const m = mime.toLowerCase();

    if (m === 'image/jpeg' || m === 'image/jpg') {
        return buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF;
    }

    if (m === 'image/png') {
        return (
            buffer.length >= 8 &&
            buffer[0] === 0x89 &&
            buffer[1] === 0x50 &&
            buffer[2] === 0x4E &&
            buffer[3] === 0x47 &&
            buffer[4] === 0x0D &&
            buffer[5] === 0x0A &&
            buffer[6] === 0x1A &&
            buffer[7] === 0x0A
        );
    }

    if (m === 'image/webp') {
        return (
            buffer.length >= 12 &&
            buffer.toString('ascii', 0, 4) === 'RIFF' &&
            buffer.toString('ascii', 8, 12) === 'WEBP'
        );
    }

    return false;
}

function validarImagenEvidencia(valor, { obligatorio = true, maxBytes = MAX_IMAGE_BYTES } = {}) {
    if (valor === undefined || valor === null || (typeof valor === 'string' && !valor.trim())) {
        if (obligatorio) {
            throw crearErrorValidacion('Debe adjuntar una imagen válida en formato JPG, PNG o WEBP.', 'IMAGEN_REQUERIDA');
        }
        return null;
    }

    if (typeof valor !== 'string') {
        throw crearErrorValidacion('El formato de la imagen adjunta no es válido.');
    }

    const limpio = valor.trim();

    if (/[\0<>]/.test(limpio) || /(javascript:|vbscript:|data:text\/|data:application\/|image\/svg\+xml)/i.test(limpio)) {
        throw crearErrorValidacion('Contenido o protocolo no permitido en la imagen adjunta (SVG/scripts bloqueados).');
    }

    if (limpio.toLowerCase().startsWith('data:')) {
        const match = limpio.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s.]+)$/i);
        if (!match) {
            throw crearErrorValidacion('Solo se permiten imágenes Data-URL base64 en formato JPG, PNG o WEBP.');
        }

        const mime = match[1].toLowerCase();
        if (!ALLOWED_IMAGE_MIMES.has(mime)) {
            throw crearErrorValidacion('Tipo MIME de imagen no permitido.');
        }

        const b64Clean = match[2].replace(/\s+/g, '');
        const buffer = Buffer.from(b64Clean, 'base64');

        if (buffer.length > maxBytes) {
            throw crearErrorValidacion(`La imagen excede el tamaño máximo permitido (${Math.round(maxBytes / (1024 * 1024))} MB).`, 'IMAGEN_EXCEDE_LIMITE');
        }

        if (!verificarMagicBytes(mime, buffer)) {
            throw crearErrorValidacion('La firma binaria de la imagen no corresponde al formato declarado (JPG, PNG o WEBP).');
        }

        return limpio;
    }

    if (limpio.startsWith('/imagenes/')) {
        if (limpio.includes('..') || !/^\/imagenes\/[a-zA-Z0-9_./-]+\.(jpg|jpeg|png|webp)$/i.test(limpio)) {
            throw crearErrorValidacion('Ruta de imagen local inválida o no permitida.');
        }
        return limpio;
    }

    if (/^https:\/\//i.test(limpio)) {
        let parsed;
        try {
            parsed = new URL(limpio);
        } catch {
            throw crearErrorValidacion('URL de imagen inválida.');
        }
        if (parsed.protocol !== 'https:' || parsed.pathname.includes('..')) {
            throw crearErrorValidacion('URL de imagen no permitida.');
        }
        if (!/\.(jpg|jpeg|png|webp)$/i.test(parsed.pathname)) {
            throw crearErrorValidacion('La URL de evidencia debe apuntar a una imagen JPG, PNG o WEBP.');
        }
        return limpio;
    }

    throw crearErrorValidacion('Formato de evidencia fotográfica no permitido. Use JPG, PNG o WEBP.');
}

module.exports = {
    ALLOWED_IMAGE_MIMES,
    MAX_IMAGE_BYTES,
    verificarMagicBytes,
    validarImagenEvidencia
};
