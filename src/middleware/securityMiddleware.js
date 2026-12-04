// ============================================================================
// MIDDLEWARES DE SEGURIDAD WEB, RATE LIMITING, CORS Y CSP (PATCH-005)
// ============================================================================

const securityConfig = require('../config/securityConfig');

function obtenerIpCliente(req) {
    return req.ip || (req.connection && req.connection.remoteAddress) || '127.0.0.1';
}

function crearRateLimiter({
    windowMs = 60 * 1000,
    max = 60,
    keyPrefix = 'rl',
    mensaje = 'Demasiadas solicitudes. Intente nuevamente en unos momentos.'
} = {}) {
    const buckets = new Map();

    const middleware = (req, res, next) => {
        const now = Date.now();
        const ip = obtenerIpCliente(req);
        const key = `${keyPrefix}:${ip}`;

        if (buckets.size > 5000) {
            for (const [k, entry] of buckets.entries()) {
                if (entry.resetAt <= now) buckets.delete(k);
            }
        }

        let entry = buckets.get(key);
        if (!entry || entry.resetAt <= now) {
            entry = { count: 0, resetAt: now + windowMs };
            buckets.set(key, entry);
        }

        entry.count += 1;
        const remaining = Math.max(0, max - entry.count);
        res.setHeader('X-RateLimit-Limit', String(max));
        res.setHeader('X-RateLimit-Remaining', String(remaining));

        if (entry.count > max) {
            const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
            res.setHeader('Retry-After', String(retryAfterSec));
            return res.status(429).json({
                ok: false,
                error: 'Demasiadas solicitudes (429 Too Many Requests)',
                mensaje,
                retry_after_segundos: retryAfterSec
            });
        }

        next();
    };

    middleware.reset = () => buckets.clear();
    return middleware;
}

const CONTENT_SECURITY_POLICY = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://unpkg.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://*.google.com https://*.googleapis.com https://unpkg.com",
    "connect-src 'self' https://*.tile.openstreetmap.org https://*.google.com",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'"
].join('; ');

function securityHeadersMiddleware(req, res, next) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(self), microphone=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);

    if (securityConfig.isProduction() || req.secure) {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    next();
}

function obtenerOrigenesPermitidos() {
    const raw = process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000';
    return new Set(
        raw
            .split(',')
            .map(o => o.trim())
            .filter(Boolean)
    );
}

function crearCorsOptions() {
    return {
        origin: (origin, callback) => {
            if (!origin) {
                return callback(null, true);
            }
            const permitidos = obtenerOrigenesPermitidos();
            if (permitidos.has(origin)) {
                return callback(null, true);
            }
            if (!securityConfig.isProduction() && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
                return callback(null, true);
            }
            const err = new Error('Origen CORS no autorizado.');
            err.status = 403;
            return callback(err);
        },
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
        maxAge: 600
    };
}

function errorHandlerMiddleware(err, req, res, next) {
    if (!err) return next();

    if (err.type === 'entity.too.large') {
        return res.status(413).json({
            ok: false,
            error: 'Carga útil demasiado grande. Reduce el tamaño de la solicitud o archivo.'
        });
    }

    if (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
        return res.status(400).json({
            ok: false,
            error: 'Formato JSON inválido en el cuerpo de la solicitud.'
        });
    }

    if (err.status === 403) {
        return res.status(403).json({
            ok: false,
            error: 'Acceso rechazado por política de seguridad.'
        });
    }

    const status = err.status || 500;
    const mensaje = (status >= 500 && securityConfig.isProduction())
        ? 'Error interno del servidor.'
        : (err.message || 'Error interno del servidor.');

    return res.status(status).json({
        ok: false,
        error: mensaje
    });
}

module.exports = {
    crearRateLimiter,
    securityHeadersMiddleware,
    crearCorsOptions,
    errorHandlerMiddleware,
    CONTENT_SECURITY_POLICY
};
