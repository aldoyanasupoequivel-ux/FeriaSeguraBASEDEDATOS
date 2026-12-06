// ============================================================================
// RUTAS DE LA API: EMPADRONAMIENTO DE COMERCIANTES (FSAH-6 / FSAH-15)
// Historia: FSAH-6 (HU-03) | Subtarea: FSAH-15
// Modulo: Empadronamiento Digital Ciudadano
// Entidad: Municipalidad Provincial de Huamanga
// ============================================================================

const express = require('express');
const router = express.Router();
const captchaService = require('../services/captchaService');
const {
    registrarComerciante,
    existeDni,
    validarFormatoDni,
    MENSAJE_DNI_DUPLICADO
} = require('../services/comercianteService');

// ----------------------------------------------------------------------------
// LIMITADORES DE SOLICITUDES EN MEMORIA (RATE LIMITERS)
// 1. Consulta de DNI: Evita enumeracion masiva de ciudadanos.
// 2. Registro: Protege el consumo de CPU/memoria del algoritmo scrypt (DoS).
// ----------------------------------------------------------------------------
const rateLimitMap = new Map();
const RATE_LIMIT_VENTANA_MS = 60 * 1000; // 1 minuto
const RATE_LIMIT_MAX_SOLICITUDES = 30;   // Maximo 30 solicitudes por minuto por IP

const rateLimitRegistroMap = new Map();
const RATE_LIMIT_REGISTRO_VENTANA_MS = 60 * 1000; // 1 minuto
const RATE_LIMIT_REGISTRO_MAX = 10;               // Maximo 10 intentos de registro por minuto por IP

function limpiarRegistrosExpirados() {
    const ahora = Date.now();
    for (const [ip, datos] of rateLimitMap.entries()) {
        if (ahora > datos.resetTime) {
            rateLimitMap.delete(ip);
        }
    }
    for (const [ip, datos] of rateLimitRegistroMap.entries()) {
        if (ahora > datos.resetTime) {
            rateLimitRegistroMap.delete(ip);
        }
    }
}

// Limpieza periodica cada 5 minutos
const intervalLimpieza = setInterval(limpiarRegistrosExpirados, 5 * 60 * 1000);
if (intervalLimpieza.unref) {
    intervalLimpieza.unref();
}

function rateLimiterDni(req, res, next) {
    const ip = req.ip || req.connection?.remoteAddress || '127.0.0.1';
    const ahora = Date.now();

    let registro = rateLimitMap.get(ip);
    if (!registro || ahora > registro.resetTime) {
        registro = {
            count: 1,
            resetTime: ahora + RATE_LIMIT_VENTANA_MS
        };
        rateLimitMap.set(ip, registro);
        return next();
    }

    if (registro.count >= RATE_LIMIT_MAX_SOLICITUDES) {
        const segundosRestantes = Math.ceil((registro.resetTime - ahora) / 1000);
        return res.status(429).json({
            ok: false,
            error: 'Demasiadas consultas de validación de DNI desde esta dirección IP. Intente nuevamente en un momento.',
            reintentarEnSegundos: segundosRestantes
        });
    }

    registro.count += 1;
    next();
}

function rateLimiterRegistro(req, res, next) {
    const ip = req.ip || req.connection?.remoteAddress || '127.0.0.1';
    const ahora = Date.now();

    let registro = rateLimitRegistroMap.get(ip);
    if (!registro || ahora > registro.resetTime) {
        registro = {
            count: 1,
            resetTime: ahora + RATE_LIMIT_REGISTRO_VENTANA_MS
        };
        rateLimitRegistroMap.set(ip, registro);
        return next();
    }

    if (registro.count >= RATE_LIMIT_REGISTRO_MAX) {
        const segundosRestantes = Math.ceil((registro.resetTime - ahora) / 1000);
        return res.status(429).json({
            ok: false,
            error: 'Demasiadas solicitudes de registro desde esta dirección IP. Intente nuevamente en un momento.',
            reintentarEnSegundos: segundosRestantes
        });
    }

    registro.count += 1;
    next();
}

// ----------------------------------------------------------------------------
// ENDPOINT: GET /api/comerciantes/validar-dni/:dni
// Consulta publica de disponibilidad de DNI.
// PROTECCION DE PRIVACIDAD: Retorna UNICAMENTE disponibilidad booleana y mensajes,
// nunca nombres, apellidos, telefonos ni datos personales.
// ----------------------------------------------------------------------------
router.get('/validar-dni/:dni', rateLimiterDni, async (req, res) => {
    try {
        const { dni } = req.params;

        if (!validarFormatoDni(dni)) {
            return res.status(400).json({
                ok: false,
                disponible: false,
                error: 'El formato del DNI debe ser exactamente de 8 dígitos numéricos.'
            });
        }

        const disponibilidad = await existeDni(dni);

        if (disponibilidad.usuario && disponibilidad.usuario.activo === false) {
            return res.json({
                ok: true,
                disponible: false,
                error: 'La cuenta asociada al DNI ingresado se encuentra inactiva. Comuníquese con la administración municipal para su reactivación.',
                code: 'INACTIVE_ACCOUNT'
            });
        }

        if (disponibilidad.existeEnComerciantes) {
            return res.json({
                ok: true,
                disponible: false,
                error: MENSAJE_DNI_DUPLICADO,
                code: 'DUPLICATE_DNI'
            });
        }

        if (disponibilidad.existeEnUsuarios) {
            return res.json({
                ok: true,
                disponible: false,
                error: 'El DNI ingresado ya se encuentra registrado como usuario del sistema. Requiere asociar la ficha mediante un flujo autenticado.',
                code: 'USER_EXISTS_NO_MERCHANT'
            });
        }

        return res.json({
            ok: true,
            disponible: true,
            mensaje: 'DNI disponible para registro.'
        });

    } catch (err) {
        if (err.code === 'INVALID_DNI_FORMAT') {
            return res.status(400).json({
                ok: false,
                disponible: false,
                error: err.message
            });
        }

        console.error('[ERROR] Error interno en validacion de DNI:', err.message);
        return res.status(500).json({
            ok: false,
            error: 'Ocurrió un error interno al verificar el DNI. Intente nuevamente más tarde.'
        });
    }
});

// ----------------------------------------------------------------------------
// ENDPOINT: POST /api/comerciantes/registro
// Registro publico y empadronamiento digital de comerciantes ambulantes.
// Respuestas:
// - 201 Created: Registro y empadronamiento exitoso.
// - 400 Bad Request: Datos invalidos o campos faltantes.
// - 409 Conflict: DNI duplicado, cuenta inactiva o conflicto de usuario.
// - 500 Internal Server Error: Falla del servidor sin exposicion sensible.
// ----------------------------------------------------------------------------
router.post('/registro', rateLimiterRegistro, async (req, res) => {
    try {
        if (captchaService.debeExigirCaptcha(req.body)) {
            const valCap = captchaService.validarCaptcha(req.body && req.body.captcha_id, req.body && req.body.captcha_codigo);
            if (!valCap.ok) {
                return res.status(400).json({
                    ok: false,
                    code: 'CAPTCHA_INVALIDO',
                    error: valCap.error
                });
            }
        }
        const resultado = await registrarComerciante(req.body);

        return res.status(201).json({
            ok: true,
            mensaje: 'Comerciante empadronado exitosamente.',
            data: resultado
        });

    } catch (err) {
        // Manejo de conflictos de unicidad y estados de cuenta (HTTP 409)
        if (err.code === 'DUPLICATE_DNI' || err.code === '23505') {
            return res.status(409).json({
                ok: false,
                error: MENSAJE_DNI_DUPLICADO,
                code: 'DUPLICATE_DNI'
            });
        }

        if (err.code === 'USER_EXISTS_NO_MERCHANT') {
            return res.status(409).json({
                ok: false,
                error: err.message,
                code: 'USER_EXISTS_NO_MERCHANT'
            });
        }

        if (err.code === 'INACTIVE_ACCOUNT') {
            return res.status(409).json({
                ok: false,
                error: err.message,
                code: 'INACTIVE_ACCOUNT'
            });
        }

        // Manejo de errores de validacion de datos de entrada (HTTP 400)
        if (err.code === 'VALIDATION_ERROR' || err.code === 'INVALID_DNI_FORMAT' || err.code === 'INVALID_GIRO' || err.code === '23514') {
            return res.status(400).json({
                ok: false,
                error: err.message,
                detalles: err.detalles || [err.message]
            });
        }

        // Errores no controlados o fallas internas (HTTP 500)
        console.error('[ERROR] Error interno en registro de comerciantes:', err.message);
        return res.status(500).json({
            ok: false,
            error: 'Ocurrió un error interno al procesar el empadronamiento. Intente nuevamente más tarde.'
        });
    }
});

module.exports = router;
