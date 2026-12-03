/**
 * ============================================================================
 * SERVICIO DE EMISIÓN DE CREDENCIAL MUNICIPAL Y CÓDIGO QR EN PDF (FSAH-10)
 * ============================================================================
 * Historia de Usuario: FSAH-10 / HU-07
 * Responsable: Aldo Marcos Yanasupo
 * 
 * Criterios de Aceptación:
 * 1. (Camino Feliz - Emisión de Ficha Oficial):
 *    Dado un comerciante cuya postulación y pago están en estado "AUTORIZADO",
 *    cuando hace clic en "Descargar Autorización Oficial",
 *    entonces se genera y descarga un documento PDF oficial con membrete de la
 *    Municipalidad Provincial de Huamanga, datos del titular, código de puesto,
 *    giro comercial y código QR firmado criptográficamente.
 * 
 * 2. (Caso Borde - Intento de Descarga sin Pago Validado):
 *    Dado que la postulación se encuentra en estado "RESERVADO", "PENDIENTE_PAGO"
 *    o "PAGO_EN_REVISION", cuando el usuario intenta forzar la descarga de la ficha,
 *    entonces el sistema deniega la acción e informa:
 *    "La credencial municipal solo se emite una vez validado el pago de la tasa TUPA".
 * ============================================================================
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const { PDFDocument, rgb, StandardFonts } = require('pdf-lib');

const LOGO_FERIASEGURA_PATH = path.join(__dirname, '..', '..', 'public', 'assets', 'logocompleto.png');
const LOGO_MUNI_PATH = path.join(__dirname, '..', '..', 'public', 'assets', 'logomuni.png');
const WATERMARK_PATH = path.join(__dirname, '..', '..', 'public', 'assets', 'fondo_watermark.png');

const assetBufferCache = new Map();

function cargarAssetPng(filePath) {
    if (assetBufferCache.has(filePath)) return assetBufferCache.get(filePath);
    try {
        if (fs.existsSync(filePath)) {
            const buf = fs.readFileSync(filePath);
            assetBufferCache.set(filePath, buf);
            return buf;
        }
    } catch {
        // fallback silencioso si el archivo no existe en entornos de prueba aislados
    }
    assetBufferCache.set(filePath, false);
    return false;
}

/**
 * Dibuja un rectángulo con esquinas redondeadas usando SVG path en pdf-lib.
 */
function drawRoundedRect(page, x, y, w, h, r, { color, borderColor, borderWidth = 0 } = {}) {
    const rad = Math.min(r, w / 2, h / 2);
    const d = [
        `M ${rad} 0`,
        `L ${w - rad} 0`,
        `Q ${w} 0 ${w} ${rad}`,
        `L ${w} ${h - rad}`,
        `Q ${w} ${h} ${w - rad} ${h}`,
        `L ${rad} ${h}`,
        `Q 0 ${h} 0 ${h - rad}`,
        `L 0 ${rad}`,
        `Q 0 0 ${rad} 0`,
        'Z'
    ].join(' ');

    page.drawSvgPath(d, {
        x,
        y: y + h,
        color,
        borderColor,
        borderWidth
    });
}

function drawTopRoundedTab(page, x, y, w, h, r, color) {
    const rad = Math.min(r, w / 2, h);
    const d = [
        `M ${rad} 0`,
        `L ${w - rad} 0`,
        `Q ${w} 0 ${w} ${rad}`,
        `L ${w} ${h}`,
        `L 0 ${h}`,
        `L 0 ${rad}`,
        `Q 0 0 ${rad} 0`,
        'Z'
    ].join(' ');
    page.drawSvgPath(d, { x, y: y + h, color });
}

const securityConfig = require('../config/securityConfig');
const MENSAJE_PAGO_REQUERIDO = 'La credencial municipal solo se emite una vez validado el pago de la tasa TUPA';

/**
 * Genera la firma digital HMAC-SHA256 para el código QR de inspección
 * @param {object} datos Datos del comerciante, puesto y feria
 * @returns {object} Payload completo con la firma criptográfica anti-clonación
 */
function firmarPayloadQR(datos) {
    const canonicalPayload = {
        id_reserva: Number(datos.id_reserva || 0),
        dni: String(datos.dni || '').trim(),
        titular: String(datos.titular || '').trim(),
        codigo_puesto: String(datos.codigo_puesto || '').trim(),
        giro_comercial: String(datos.giro_comercial || 'GENERAL').trim().toUpperCase(),
        feria: String(datos.feria || 'Feria Municipal').trim(),
        ordenanza: String(datos.ordenanza || '').trim(),
        estado: 'AUTORIZADO'
    };

    const dataString = `${canonicalPayload.id_reserva}|${canonicalPayload.dni}|${canonicalPayload.codigo_puesto}|${canonicalPayload.estado}|${canonicalPayload.ordenanza}`;
    const firmaDigital = crypto.createHmac('sha256', securityConfig.getQrHmacSecret()).update(dataString).digest('hex');

    return {
        ...canonicalPayload,
        firma_digital: firmaDigital,
        firmado_en: new Date().toISOString()
    };
}

/**
 * Valida la autenticidad de una firma QR (utilizado en HU-08 / FSAH-11 Fiscalización)
 * @param {object} qrData 
 * @returns {boolean}
 */
function verificarFirmaQR(qrData) {
    if (!qrData || !qrData.firma_digital) return false;
    const dataString = `${qrData.id_reserva}|${qrData.dni}|${qrData.codigo_puesto}|${qrData.estado}|${qrData.ordenanza}`;
    const firmaEsperada = crypto.createHmac('sha256', securityConfig.getQrHmacSecret()).update(dataString).digest('hex');
    try {
        return crypto.timingSafeEqual(Buffer.from(qrData.firma_digital, 'hex'), Buffer.from(firmaEsperada, 'hex'));
    } catch {
        return false;
    }
}

/**
 * Valida que el estado de la reserva/postulación permita la emisión de la credencial oficial
 * @param {object} reserva 
 */
function validarEstadoEmision(reserva) {
    if (!reserva) {
        throw new Error('Reserva no encontrada');
    }

    const estado = String(reserva.estado_reserva || reserva.estado || '').toUpperCase();

    if (estado !== 'AUTORIZADO') {
        const error = new Error(MENSAJE_PAGO_REQUERIDO);
        error.code = 'PAGO_NO_VALIDADO';
        error.statusCode = 403;
        throw error;
    }

    return true;
}

/**
 * Genera el Buffer de imagen del código QR a partir de los datos firmados
 * @param {object} payloadFirmado 
 * @returns {Promise<Buffer>}
 */
async function generarBufferQR(payloadFirmado) {
    const qrString = JSON.stringify(payloadFirmado);
    return await QRCode.toBuffer(qrString, {
        errorCorrectionLevel: 'H',
        type: 'png',
        margin: 1,
        width: 180,
        color: {
            dark: '#082344', // Azul Marino Institucional Huamanga
            light: '#FFFFFF'
        }
    });
}

// Paleta Oficial FeriaSegura + Municipalidad Provincial de Huamanga (Valores normalizados 0..1 para pdf-lib)
const C_IVORY = rgb(252 / 255, 246 / 255, 238 / 255);   // #FCF6EE Crema Cálido FeriaSegura
const C_TEAL = rgb(11 / 255, 49 / 255, 94 / 255);       // #0B315E Azul Marino Institucional Huamanga
const C_GOLD = rgb(234 / 255, 94 / 255, 0 / 255);       // #EA5E00 Naranja Oficial FeriaSegura
const C_DARK = rgb(10 / 255, 34 / 255, 57 / 255);       // #0A2239 Tinta Azul Noche
const C_GRAY = rgb(70 / 255, 86 / 255, 104 / 255);      // #465668 Secundario
const C_WHITE = rgb(1, 1, 1);
const C_GREEN = rgb(21 / 255, 128 / 255, 61 / 255);     // #15803D Verde semántico
const C_BORDER = rgb(220 / 255, 227 / 255, 236 / 255);  // #DCE3EC

/**
 * Genera el documento PDF oficial con diseño vectorial institucional
 * @param {object} datos Datos de la reserva, titular, puesto y feria
 * @returns {Promise<Buffer>} Buffer binario del PDF generado
 */
async function generarCredencialPDF(datos) {
    // 1. Validar que la reserva esté debidamente autorizada (Criterio 2)
    validarEstadoEmision(datos);

    // 2. Firmar criptográficamente el payload del QR (Criterio 1)
    const payloadFirmado = firmarPayloadQR(datos);

    // 3. Generar la imagen del código QR
    const qrBuffer = await generarBufferQR(payloadFirmado);

    // 4. Crear documento PDF A4 (595.28 x 841.89 pt) con pdf-lib
    const pdfDoc = await PDFDocument.create();
    pdfDoc.setTitle(`Ficha Municipal - ${datos.codigo_puesto} - ${datos.titular}`);
    pdfDoc.setAuthor('Municipalidad Provincial de Huamanga');
    pdfDoc.setSubject('Autorización Oficial de Puesto Ferial Regulado - Ley N° 27972');

    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const qrImage = await pdfDoc.embedPng(qrBuffer);

    const page = pdfDoc.addPage([595.28, 841.89]);
    const { width, height } = page.getSize();

    // Colores adicionales del diseño institucional moderno
    const C_NAVY_DEEP = rgb(10 / 255, 42 / 255, 84 / 255);      // #0A2A54
    const C_ORANGE_BRIGHT = rgb(245 / 255, 130 / 255, 32 / 255); // #F58220
    const C_CREAM_SOFT = rgb(253 / 255, 248 / 255, 241 / 255);   // #FDF8F1
    const C_CREAM_BORDER = rgb(244 / 255, 223 / 255, 198 / 255); // #F4DFC6
    const C_ROW_TINT = rgb(242 / 255, 246 / 255, 251 / 255);     // #F2F6FB
    const C_GREEN_BG = rgb(233 / 255, 247 / 255, 237 / 255);     // #E9F7ED
    const C_GREEN_BORDER = rgb(187 / 255, 232 / 255, 200 / 255); // #BBE8C8
    const C_GREEN_CHECK = rgb(62 / 255, 166 / 255, 75 / 255);    // #3EA64B
    const C_PILL_CREAM = rgb(252 / 255, 240 / 255, 227 / 255);   // #FCF0E3
    const C_DIVIDER = rgb(216 / 255, 224 / 255, 234 / 255);      // #D8E0EA
    const C_SUBTITLE = rgb(100 / 255, 116 / 255, 139 / 255);     // #64748B

    // =========================================================================
    // 1. ENCABEZADO CURVO AZUL MARINO + ONDA NARANJA
    // =========================================================================
    const orangeWave = `M 0 0 L ${width} 0 L ${width} 86 Q ${width * 0.85} 102 ${width * 0.65} 88 Q ${width * 0.35} 68 0 88 Z`;
    page.drawSvgPath(orangeWave, { x: 0, y: height, color: C_ORANGE_BRIGHT });

    const navyWave = `M 0 0 L ${width} 0 L ${width} 76 Q ${width * 0.82} 90 ${width * 0.56} 76 Q ${width * 0.25} 62 0 82 Z`;
    page.drawSvgPath(navyWave, { x: 0, y: height, color: C_NAVY_DEEP });

    // Escudo Municipalidad Provincial de Huamanga (Izquierda)
    const muniBuf = cargarAssetPng(LOGO_MUNI_PATH);
    if (muniBuf) {
        const muniImg = await pdfDoc.embedPng(muniBuf);
        const s = Math.min(48 / muniImg.width, 52 / muniImg.height);
        page.drawImage(muniImg, {
            x: 24,
            y: height - 66,
            width: muniImg.width * s,
            height: muniImg.height * s
        });
    }

    page.drawText('MUNICIPALIDAD PROVINCIAL DE', {
        x: 78,
        y: height - 34,
        size: 8.5,
        font: fontRegular,
        color: rgb(226 / 255, 232 / 255, 240 / 255)
    });
    page.drawText('HUAMANGA', {
        x: 78,
        y: height - 54,
        size: 18,
        font: fontBold,
        color: C_WHITE
    });

    page.drawLine({
        start: { x: 230, y: height - 22 },
        end: { x: 230, y: height - 58 },
        color: rgb(148 / 255, 163 / 255, 184 / 255),
        thickness: 0.8
    });

    page.drawText('SUBGERENCIA DE COMERCIO Y MERCADOS', {
        x: 242,
        y: height - 35,
        size: 8.2,
        font: fontRegular,
        color: rgb(226 / 255, 232 / 255, 240 / 255)
    });
    page.drawText('SUBGERENCIA DE FISCALIZACIÓN', {
        x: 242,
        y: height - 50,
        size: 8.2,
        font: fontRegular,
        color: rgb(226 / 255, 232 / 255, 240 / 255)
    });

    // Logo Oficial FeriaSegura (Derecha)
    const logoBuffer = cargarAssetPng(LOGO_FERIASEGURA_PATH);
    if (logoBuffer) {
        const logoImg = await pdfDoc.embedPng(logoBuffer);
        const scale = Math.min(106 / logoImg.width, 58 / logoImg.height);
        const logoW = logoImg.width * scale;
        const logoH = logoImg.height * scale;
        page.drawImage(logoImg, {
            x: width - 22 - logoW,
            y: height - 14 - logoH,
            width: logoW,
            height: logoH
        });
    }

    // =========================================================================
    // 2. TÍTULO DEL DOCUMENTO CON ÍCONO
    // =========================================================================
    const titleBlockY = height - 142;
    drawRoundedRect(page, 34, titleBlockY, 36, 36, 9, {
        color: C_PILL_CREAM,
        borderColor: C_CREAM_BORDER,
        borderWidth: 0.8
    });
    page.drawRectangle({
        x: 45,
        y: titleBlockY + 9,
        width: 14,
        height: 18,
        borderColor: C_GOLD,
        borderWidth: 1.3
    });
    page.drawLine({ start: { x: 48, y: titleBlockY + 21 }, end: { x: 56, y: titleBlockY + 21 }, color: C_GOLD, thickness: 1.1 });
    page.drawLine({ start: { x: 48, y: titleBlockY + 17 }, end: { x: 56, y: titleBlockY + 17 }, color: C_GOLD, thickness: 1.1 });
    page.drawLine({ start: { x: 48, y: titleBlockY + 13 }, end: { x: 53, y: titleBlockY + 13 }, color: C_GOLD, thickness: 1.1 });

    page.drawText('Ficha Municipal de Autorización Temporal de Puesto', {
        x: 82,
        y: titleBlockY + 19,
        size: 16.5,
        font: fontBold,
        color: C_DARK
    });
    page.drawText('Conforme a la Ley Orgánica de Municipalidades N.° 27972 y normas de seguridad CENEPRED', {
        x: 82,
        y: titleBlockY + 4,
        size: 8.8,
        font: fontRegular,
        color: C_SUBTITLE
    });

    // =========================================================================
    // 3. TARJETA CREMA DEL CÓDIGO DE PUESTO Y ESTADO AUTORIZADO
    // =========================================================================
    const bannerH = 58;
    const bannerY = titleBlockY - 18 - bannerH;
    drawRoundedRect(page, 26, bannerY, width - 52, bannerH, 12, {
        color: C_CREAM_SOFT,
        borderColor: C_CREAM_BORDER,
        borderWidth: 1
    });

    page.drawText('CÓDIGO OFICIAL DEL PUESTO REGULADO', {
        x: 42,
        y: bannerY + 33,
        size: 9.2,
        font: fontBold,
        color: C_NAVY_DEEP
    });
    page.drawText('(2.00 m x 2.00 m)', {
        x: 42,
        y: bannerY + 17,
        size: 9.5,
        font: fontRegular,
        color: C_GRAY
    });

    page.drawLine({
        start: { x: 256, y: bannerY + 12 },
        end: { x: 256, y: bannerY + bannerH - 12 },
        color: C_CREAM_BORDER,
        thickness: 1.2
    });

    page.drawText(String(datos.codigo_puesto || 'P-01'), {
        x: 272,
        y: bannerY + 18,
        size: 25,
        font: fontBold,
        color: C_NAVY_DEEP
    });

    const badgeW = 166;
    const badgeH = 40;
    const badgeX = width - 26 - 14 - badgeW;
    const badgeY = bannerY + (bannerH - badgeH) / 2;
    drawRoundedRect(page, badgeX, badgeY, badgeW, badgeH, 9, {
        color: C_GREEN_BG,
        borderColor: C_GREEN_BORDER,
        borderWidth: 0.9
    });
    page.drawCircle({ x: badgeX + 32, y: badgeY + 26, size: 7.5, color: C_GREEN_CHECK });
    page.drawLine({ start: { x: badgeX + 28.5, y: badgeY + 26 }, end: { x: badgeX + 31.2, y: badgeY + 23.2 }, color: C_WHITE, thickness: 1.5 });
    page.drawLine({ start: { x: badgeX + 31.2, y: badgeY + 23.2 }, end: { x: badgeX + 35.8, y: badgeY + 28.5 }, color: C_WHITE, thickness: 1.5 });

    page.drawText('AUTORIZADO', {
        x: badgeX + 46,
        y: badgeY + 22,
        size: 11.5,
        font: fontBold,
        color: C_GREEN
    });
    page.drawText('Tasa TUPA cancelada y verificada', {
        x: badgeX + 18,
        y: badgeY + 7,
        size: 7.4,
        font: fontRegular,
        color: C_GREEN
    });

    // =========================================================================
    // 4. TARJETA "DATOS DE LA ADJUDICACIÓN TEMPORAL" (2 COLUMNAS CON FILAS)
    // =========================================================================
    const dataCardH = 190;
    const dataCardY = bannerY - 38 - dataCardH;

    drawTopRoundedTab(page, 26, dataCardY + dataCardH - 1, 286, 26, 10, C_NAVY_DEEP);
    page.drawCircle({ x: 46, y: dataCardY + dataCardH + 14, size: 4, borderColor: C_WHITE, borderWidth: 1.1 });
    page.drawLine({ start: { x: 40, y: dataCardY + dataCardH + 7 }, end: { x: 52, y: dataCardY + dataCardH + 7 }, color: C_WHITE, thickness: 1.1 });
    page.drawText('Datos de la Adjudicación Temporal', {
        x: 60,
        y: dataCardY + dataCardH + 8,
        size: 11,
        font: fontBold,
        color: C_WHITE
    });

    drawRoundedRect(page, 26, dataCardY, width - 52, dataCardH, 11, {
        color: C_WHITE,
        borderColor: C_DIVIDER,
        borderWidth: 1
    });

    const rowsLeft = [
        { label: 'Titular Adjudicatario:', val: datos.titular || '-' },
        { label: 'Feria Municipal:', val: datos.feria || '-' },
        { label: 'Giro Comercial Autorizado:', val: datos.giro_comercial || 'GENERAL' },
        { label: 'Vigencia de la Autorización:', val: `${datos.fecha_inicio || '-'} al ${datos.fecha_fin || '-'}` },
        { label: 'Corredor de Evacuación:', val: 'Mínimo 3.00 m libre (CENEPRED)' }
    ];
    const rowsRight = [
        { label: 'Documento de Identidad (DNI):', val: datos.dni || '-' },
        { label: 'Ordenanza Municipal:', val: datos.ordenanza || '-' },
        { label: 'Ubicación de Vía / Calle:', val: datos.ubicacion_calle || 'Vía Pública Autorizada' },
        { label: 'Dimensión Reglamentaria:', val: '2.00 m x 2.00 m (Área: 4.00 m2)' },
        { label: 'Nro. Recibo / Operación TUPA:', val: datos.nro_operacion_tupa || 'OP-2026-TUPA' }
    ];

    const rowH = 31;
    const rowStartY = dataCardY + dataCardH - 12 - rowH;
    const colW = (width - 52 - 32) / 2;

    for (let i = 0; i < 5; i++) {
        const ry = rowStartY - i * (rowH + 4);
        const bg = i % 2 === 0 ? C_ROW_TINT : C_WHITE;

        const lx = 36;
        drawRoundedRect(page, lx, ry, colW, rowH, 6, { color: bg });
        page.drawCircle({ x: lx + 12, y: ry + rowH / 2, size: 3.2, color: C_NAVY_DEEP });
        page.drawText(rowsLeft[i].label, {
            x: lx + 22,
            y: ry + 18,
            size: 7.4,
            font: fontRegular,
            color: C_SUBTITLE
        });
        const leftVal = String(rowsLeft[i].val).slice(0, 38);
        page.drawText(leftVal, {
            x: lx + 22,
            y: ry + 6,
            size: 8.8,
            font: fontBold,
            color: C_DARK
        });

        const rx = 36 + colW + 12;
        drawRoundedRect(page, rx, ry, colW, rowH, 6, { color: bg });
        page.drawCircle({ x: rx + 12, y: ry + rowH / 2, size: 3.2, color: C_GOLD });
        page.drawText(rowsRight[i].label, {
            x: rx + 22,
            y: ry + 18,
            size: 7.4,
            font: fontRegular,
            color: C_SUBTITLE
        });
        const rightVal = String(rowsRight[i].val).slice(0, 38);
        page.drawText(rightVal, {
            x: rx + 22,
            y: ry + 6,
            size: 8.8,
            font: fontBold,
            color: C_DARK
        });
    }

    // =========================================================================
    // 5. TARJETA DE CONTROL Y FISCALIZACIÓN + CÓDIGO QR HMAC-SHA256
    // =========================================================================
    const qrBoxH = 186;
    const qrBoxY = dataCardY - 18 - qrBoxH;

    drawRoundedRect(page, 26, qrBoxY, width - 52, qrBoxH, 12, {
        color: C_WHITE,
        borderColor: C_DIVIDER,
        borderWidth: 1
    });

    page.drawImage(qrImage, {
        x: 42,
        y: qrBoxY + 13,
        width: 160,
        height: 160
    });

    page.drawLine({
        start: { x: 216, y: qrBoxY + 18 },
        end: { x: 216, y: qrBoxY + qrBoxH - 18 },
        color: C_DIVIDER,
        thickness: 0.9
    });

    const qrTextX = 232;
    page.drawCircle({ x: qrTextX + 9, y: qrBoxY + 158, size: 9, borderColor: C_NAVY_DEEP, borderWidth: 1.2 });
    page.drawLine({ start: { x: qrTextX + 5.5, y: qrBoxY + 158 }, end: { x: qrTextX + 8.2, y: qrBoxY + 155.3 }, color: C_NAVY_DEEP, thickness: 1.3 });
    page.drawLine({ start: { x: qrTextX + 8.2, y: qrBoxY + 155.3 }, end: { x: qrTextX + 12.8, y: qrBoxY + 160.5 }, color: C_NAVY_DEEP, thickness: 1.3 });

    page.drawText('Control y Fiscalización en Vía Pública', {
        x: qrTextX + 25,
        y: qrBoxY + 153,
        size: 12.2,
        font: fontBold,
        color: C_NAVY_DEEP
    });

    page.drawText('Este documento contiene un código QR firmado con tecnología', {
        x: qrTextX,
        y: qrBoxY + 132,
        size: 8.6,
        font: fontRegular,
        color: C_DARK
    });
    page.drawText('criptográfica HMAC-SHA256 para validación por inspectores.', {
        x: qrTextX,
        y: qrBoxY + 119,
        size: 8.6,
        font: fontRegular,
        color: C_DARK
    });

    const reglasQr = [
        'Exhiba esta ficha en un lugar visible de su casillero.',
        'DNI intransferible (Prohibido traspaso o subarriendo).',
        'Respete el pasaje peatonal libre de 3.00 m (Defensa Civil).'
    ];
    reglasQr.forEach((texto, idx) => {
        const yItem = qrBoxY + 95 - idx * 17;
        page.drawCircle({ x: qrTextX + 6, y: yItem + 3, size: 5.5, color: C_GREEN_CHECK });
        page.drawLine({ start: { x: qrTextX + 3.5, y: yItem + 3 }, end: { x: qrTextX + 5.5, y: yItem + 1 }, color: C_WHITE, thickness: 1.2 });
        page.drawLine({ start: { x: qrTextX + 5.5, y: yItem + 1 }, end: { x: qrTextX + 8.8, y: yItem + 5 }, color: C_WHITE, thickness: 1.2 });
        page.drawText(texto, {
            x: qrTextX + 18,
            y: yItem,
            size: 8.4,
            font: fontRegular,
            color: C_GRAY
        });
    });

    const firmaCorta = payloadFirmado.firma_digital
        ? `${payloadFirmado.firma_digital.substring(0, 18)}...${payloadFirmado.firma_digital.slice(-8)}`
        : '';
    drawRoundedRect(page, qrTextX, qrBoxY + 18, width - 26 - 16 - qrTextX, 26, 7, {
        color: C_PILL_CREAM,
        borderColor: C_CREAM_BORDER,
        borderWidth: 0.7
    });
    page.drawText(`Firma digital:  ${firmaCorta}`, {
        x: qrTextX + 12,
        y: qrBoxY + 27,
        size: 8.6,
        font: fontBold,
        color: rgb(180 / 255, 83 / 255, 9 / 255)
    });

    // =========================================================================
    // 6. MARCA DE AGUA DE AYACUCHO + FIRMAS INSTITUCIONALES
    // =========================================================================
    const wmBuf = cargarAssetPng(WATERMARK_PATH);
    if (wmBuf) {
        const wmImg = await pdfDoc.embedPng(wmBuf);
        const wmW = width;
        const wmH = Math.min(125, (wmImg.height / wmImg.width) * wmW);
        page.drawImage(wmImg, {
            x: 0,
            y: 34,
            width: wmW,
            height: wmH
        });
    }

    const sellosY = qrBoxY - 62;
    page.drawLine({ start: { x: 52, y: sellosY }, end: { x: 256, y: sellosY }, color: C_NAVY_DEEP, thickness: 1 });
    page.drawText('SUBGERENCIA DE COMERCIO Y MERCADOS', {
        x: 68,
        y: sellosY - 15,
        size: 8.4,
        font: fontBold,
        color: C_DARK
    });
    page.drawText('V° B°. Administración Ferial', {
        x: 108,
        y: sellosY - 28,
        size: 7.8,
        font: fontRegular,
        color: C_SUBTITLE
    });

    page.drawLine({ start: { x: 339, y: sellosY }, end: { x: 543, y: sellosY }, color: C_NAVY_DEEP, thickness: 1 });
    page.drawText('SUBGERENCIA DE FISCALIZACIÓN', {
        x: 372,
        y: sellosY - 15,
        size: 8.4,
        font: fontBold,
        color: C_DARK
    });
    page.drawText('Control y Seguridad Ciudadana', {
        x: 386,
        y: sellosY - 28,
        size: 7.8,
        font: fontRegular,
        color: C_SUBTITLE
    });

    // =========================================================================
    // 7. PIE DE PÁGINA DIAGONAL AZUL MARINO + NARANJA
    // =========================================================================
    const footerH = 34;
    page.drawRectangle({ x: 0, y: 0, width, height: footerH, color: C_NAVY_DEEP });
    const orangeDiag = `M 340 0 L ${width} 0 L ${width} ${footerH} L 308 ${footerH} Z`;
    page.drawSvgPath(orangeDiag, { x: 0, y: footerH, color: C_ORANGE_BRIGHT });

    page.drawText('FeriaSegura Ayacucho - Huamanga  |  © 2026', {
        x: 26,
        y: 12,
        size: 8.8,
        font: fontRegular,
        color: C_WHITE
    });

    const fechaEmision = new Date().toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' });
    page.drawText(`Emisión: ${fechaEmision}   |   ID: FSAH-${datos.id_reserva || '01'}`, {
        x: 372,
        y: 12,
        size: 8.8,
        font: fontBold,
        color: C_WHITE
    });

    const pdfBytes = await pdfDoc.save();
    return Buffer.from(pdfBytes);
}

module.exports = {
    firmarPayloadQR,
    verificarFirmaQR,
    validarEstadoEmision,
    generarBufferQR,
    generarCredencialPDF,
    MENSAJE_PAGO_REQUERIDO
};
