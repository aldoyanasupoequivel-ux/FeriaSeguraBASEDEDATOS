// ============================================================================
// SERVICIO DE CAPTCHA SVG INSTITUCIONAL (ANTI-BOT / ANTI-BRUTEFORCE)
// Generación 100% local sin dependencias externas, un solo uso y expiración TTL
// ============================================================================

const crypto = require('crypto');

const ALFABETO_CAPTCHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CAPTCHA_TTL_MS = 3 * 60 * 1000; // 3 minutos
const MAX_CAPTCHAS_ACTIVOS = 2000;

const captchasActivos = new Map();

function limpiarCaptchasExpirados() {
    const ahora = Date.now();
    for (const [id, item] of captchasActivos.entries()) {
        if (item.expiraEn <= ahora) {
            captchasActivos.delete(id);
        }
    }
    if (captchasActivos.size > MAX_CAPTCHAS_ACTIVOS) {
        const exceso = captchasActivos.size - MAX_CAPTCHAS_ACTIVOS;
        let borrados = 0;
        for (const id of captchasActivos.keys()) {
            captchasActivos.delete(id);
            borrados += 1;
            if (borrados >= exceso) break;
        }
    }
}

function generarCodigoAleatorio(longitud = 5) {
    const bytes = crypto.randomBytes(longitud);
    let codigo = '';
    for (let i = 0; i < longitud; i++) {
        codigo += ALFABETO_CAPTCHA[bytes[i] % ALFABETO_CAPTCHA.length];
    }
    return codigo;
}

function renderizarSvgCaptcha(codigo) {
    const w = 138;
    const h = 44;
    const chars = codigo.split('');
    const letrasSvg = chars.map((ch, idx) => {
        const x = 16 + idx * 23;
        const y = 30 + ((idx % 2 === 0 ? -1 : 1) * (crypto.randomBytes(1)[0] % 3));
        const rot = ((crypto.randomBytes(1)[0] % 15) - 7);
        return `<text x="${x}" y="${y}" transform="rotate(${rot} ${x} ${y})" font-family="Segoe UI, Arial, sans-serif" font-size="23" font-weight="700" fill="#EA5E00" letter-spacing="1">${ch}</text>`;
    }).join('');

    const lineasRuido = [0, 1, 2].map(() => {
        const b = crypto.randomBytes(4);
        const x1 = b[0] % 30;
        const y1 = 8 + (b[1] % 28);
        const x2 = 108 + (b[2] % 28);
        const y2 = 8 + (b[3] % 28);
        return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#0B315E" stroke-opacity="0.16" stroke-width="1.2"/>`;
    }).join('');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="#FFFFFF"/>${lineasRuido}${letrasSvg}</svg>`;
    return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

function generarCaptcha() {
    limpiarCaptchasExpirados();
    const captchaId = crypto.randomBytes(12).toString('hex');
    const codigo = generarCodigoAleatorio(5);
    captchasActivos.set(captchaId, {
        codigo,
        expiraEn: Date.now() + CAPTCHA_TTL_MS
    });

    return {
        captcha_id: captchaId,
        svg_data_uri: renderizarSvgCaptcha(codigo),
        expira_en_segundos: Math.floor(CAPTCHA_TTL_MS / 1000)
    };
}

function validarCaptcha(captchaId, respuestaUsuario) {
    limpiarCaptchasExpirados();
    if (!captchaId || !respuestaUsuario) {
        return { ok: false, error: 'Ingrese el código de verificación que aparece en el recuadro.' };
    }

    const registro = captchasActivos.get(String(captchaId).trim());
    // Un solo uso: eliminar inmediatamente para evitar ataques de repetición (replay)
    captchasActivos.delete(String(captchaId).trim());

    if (!registro || registro.expiraEn <= Date.now()) {
        return { ok: false, error: 'El código de verificación expiró. Actualice el recuadro e intente nuevamente.' };
    }

    const limpio = String(respuestaUsuario).trim().toUpperCase();
    if (limpio !== registro.codigo) {
        return { ok: false, error: 'El código de verificación ingresado es incorrecto.' };
    }

    return { ok: true };
}

function debeExigirCaptcha(reqBody) {
    // En entorno de pruebas automatizadas (Jest/pruebas.js) solo se exige si el test envía captcha_id explícitamente
    if (process.env.NODE_ENV === 'test' && !(reqBody && reqBody.captcha_id)) {
        return false;
    }
    return true;
}

module.exports = {
    generarCaptcha,
    validarCaptcha,
    debeExigirCaptcha
};
