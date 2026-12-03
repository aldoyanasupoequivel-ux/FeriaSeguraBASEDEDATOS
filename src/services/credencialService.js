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
let logoFeriaSeguraCache = null;

function obtenerBufferLogoFeriaSegura() {
    if (logoFeriaSeguraCache !== null) return logoFeriaSeguraCache;
    try {
        if (fs.existsSync(LOGO_FERIASEGURA_PATH)) {
            logoFeriaSeguraCache = fs.readFileSync(LOGO_FERIASEGURA_PATH);
        } else {
            logoFeriaSeguraCache = false;
        }
    } catch {
        logoFeriaSeguraCache = false;
    }
    return logoFeriaSeguraCache;
}

const QR_SECRET_KEY = process.env.QR_HMAC_SECRET || 'MPH_HUAMANGA_FERIA_SEGURA_2026_SECRET_KEY';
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
    const firmaDigital = crypto.createHmac('sha256', QR_SECRET_KEY).update(dataString).digest('hex');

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
    const firmaEsperada = crypto.createHmac('sha256', QR_SECRET_KEY).update(dataString).digest('hex');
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

    // Marco exterior de alta seguridad en oro heráldico Antique Gold
    page.drawRectangle({
        x: 25,
        y: 25,
        width: width - 50,
        height: height - 50,
        borderColor: C_GOLD,
        borderWidth: 2
    });

    // Marco interior fino en Deep Teal
    page.drawRectangle({
        x: 29,
        y: 29,
        width: width - 58,
        height: height - 58,
        borderColor: C_TEAL,
        borderWidth: 0.75
    });

    // Encabezado Institucional Sólido (Azul Marino Huamanga #0B315E)
    const headerHeight = 84;
    const headerY = height - 30 - headerHeight;
    page.drawRectangle({
        x: 30,
        y: headerY,
        width: width - 60,
        height: headerHeight,
        color: C_TEAL
    });

    // Logo Oficial FeriaSegura arriba a la derecha en la franja azul
    const logoBuffer = obtenerBufferLogoFeriaSegura();
    if (logoBuffer) {
        const logoImg = await pdfDoc.embedPng(logoBuffer);
        const maxLogoH = 62;
        const maxLogoW = 104;
        const scale = Math.min(maxLogoW / logoImg.width, maxLogoH / logoImg.height);
        const logoW = logoImg.width * scale;
        const logoH = logoImg.height * scale;
        page.drawImage(logoImg, {
            x: width - 30 - 12 - logoW,
            y: headerY + (headerHeight - logoH) / 2,
            width: logoW,
            height: logoH
        });
    }

    // Textos del Encabezado
    page.drawText('MUNICIPALIDAD PROVINCIAL DE HUAMANGA', {
        x: 35,
        y: headerY + 62,
        size: 10,
        font: fontBold,
        color: C_WHITE
    });

    page.drawText('SUBGERENCIA DE COMERCIO Y MERCADOS • SUBGERENCIA DE FISCALIZACIÓN', {
        x: 35,
        y: headerY + 48,
        size: 8,
        font: fontRegular,
        color: rgb(217 / 255, 212 / 255, 199 / 255)
    });

    page.drawText('FICHA MUNICIPAL DE AUTORIZACIÓN TEMPORAL DE PUESTO', {
        x: 35,
        y: headerY + 30,
        size: 13,
        font: fontBold,
        color: C_GOLD
    });

    page.drawText('CONFORME A LA LEY ORGÁNICA DE MUNICIPALIDADES N° 27972 Y NORMAS DE SEGURIDAD CENEPRED', {
        x: 35,
        y: headerY + 14,
        size: 7.5,
        font: fontRegular,
        color: C_WHITE
    });

    // Banner Central del Código de Puesto
    const bannerHeight = 60;
    const bannerY = headerY - 14 - bannerHeight;
    page.drawRectangle({
        x: 45,
        y: bannerY,
        width: width - 90,
        height: bannerHeight,
        color: C_IVORY,
        borderColor: C_GOLD,
        borderWidth: 1
    });

    page.drawText('CODIGO OFICIAL DEL PUESTO REGULADO (2.00 m x 2.00 m)', {
        x: 55,
        y: bannerY + 44,
        size: 8.5,
        font: fontBold,
        color: C_GRAY
    });

    page.drawText(String(datos.codigo_puesto || 'P-01'), {
        x: 55,
        y: bannerY + 22,
        size: 20,
        font: fontBold,
        color: C_TEAL
    });

    page.drawText('[VALIDADO] ESTADO: AUTORIZADO (TASA TUPA CANCELADA Y VERIFICADA)', {
        x: 55,
        y: bannerY + 8,
        size: 8,
        font: fontBold,
        color: C_GREEN
    });

    // Título de Sección de Datos
    let curY = bannerY - 26;
    page.drawText('DATOS DE LA ADJUDICACIÓN TEMPORAL', {
        x: 45,
        y: curY,
        size: 11,
        font: fontBold,
        color: C_TEAL
    });

    curY -= 6;
    page.drawLine({
        start: { x: 45, y: curY },
        end: { x: width - 45, y: curY },
        color: C_GOLD,
        thickness: 1
    });

    // Función auxiliar para renderizar campos
    function drawField(label, value, x, y) {
        page.drawText(label.toUpperCase(), {
            x,
            y,
            size: 7.5,
            font: fontBold,
            color: C_GRAY
        });
        page.drawText(String(value || '-'), {
            x,
            y: y - 12,
            size: 9.5,
            font: fontRegular,
            color: C_DARK
        });
    }

    const col1X = 45;
    const col2X = 310;
    curY -= 20;

    drawField('Titular Adjudicatario:', datos.titular, col1X, curY);
    drawField('Documento de Identidad (DNI):', datos.dni, col2X, curY);

    curY -= 32;
    drawField('Feria Municipal:', datos.feria, col1X, curY);
    drawField('Ordenanza Municipal:', datos.ordenanza, col2X, curY);

    curY -= 32;
    drawField('Giro Comercial Autorizado:', datos.giro_comercial || 'GENERAL', col1X, curY);
    drawField('Ubicación de Vía / Calle:', datos.ubicacion_calle || 'Vía Pública Autorizada', col2X, curY);

    curY -= 32;
    drawField('Vigencia de la Autorización:', `${datos.fecha_inicio || '-'} al ${datos.fecha_fin || '-'}`, col1X, curY);
    drawField('Dimensión Reglamentaria:', '2.00 m x 2.00 m (Área: 4.00 m2)', col2X, curY);

    curY -= 32;
    drawField('Corredor de Evacuación:', 'Mínimo 3.00 m libre (Norma CENEPRED)', col1X, curY);
    drawField('Nro. Recibo / Operación TUPA:', datos.nro_operacion_tupa || 'OP-2026-TUPA', col2X, curY);

    // Bloque del Código QR Criptográfico y Fiscalización
    const qrBoxHeight = 185;
    const qrBoxY = curY - 30 - qrBoxHeight;

    page.drawRectangle({
        x: 45,
        y: qrBoxY,
        width: width - 90,
        height: qrBoxHeight,
        color: C_WHITE,
        borderColor: C_BORDER,
        borderWidth: 1
    });

    // Dibujar el código QR generado
    page.drawImage(qrImage, {
        x: 55,
        y: qrBoxY + 12,
        width: 160,
        height: 160
    });

    // Texto explicativo del QR
    const qrTextX = 230;
    page.drawText('CONTROL Y FISCALIZACIÓN EN VÍA PÚBLICA', {
        x: qrTextX,
        y: qrBoxY + 160,
        size: 10,
        font: fontBold,
        color: C_TEAL
    });

    page.drawText('Este documento contiene un código QR firmado con tecnología', {
        x: qrTextX,
        y: qrBoxY + 144,
        size: 8.2,
        font: fontRegular,
        color: C_DARK
    });
    page.drawText('criptográfica HMAC-SHA256 para validación por inspectores.', {
        x: qrTextX,
        y: qrBoxY + 132,
        size: 8.2,
        font: fontRegular,
        color: C_DARK
    });

    page.drawText('1. Exhiba esta ficha en un lugar visible de su casillero.', {
        x: qrTextX,
        y: qrBoxY + 104,
        size: 8,
        font: fontRegular,
        color: C_GRAY
    });
    page.drawText('2. DNI intransferible (Prohibido traspaso o subarriendo).', {
        x: qrTextX,
        y: qrBoxY + 88,
        size: 8,
        font: fontRegular,
        color: C_GRAY
    });
    page.drawText('3. Respete el pasaje peatonal libre de 3.00 m (Defensa Civil).', {
        x: qrTextX,
        y: qrBoxY + 72,
        size: 8,
        font: fontRegular,
        color: C_GRAY
    });

    const firmaCorta = payloadFirmado.firma_digital ? payloadFirmado.firma_digital.substring(0, 36) : '';
    page.drawText(`FIRMA DIGITAL: ${firmaCorta}...`, {
        x: qrTextX,
        y: qrBoxY + 36,
        size: 7.5,
        font: fontBold,
        color: C_GOLD
    });

    // Firmas y Sellos Institucionales
    const sellosY = qrBoxY - 50;

    // Sello 1: Comercio y Mercados
    page.drawLine({
        start: { x: 75, y: sellosY },
        end: { x: 235, y: sellosY },
        color: C_GRAY,
        thickness: 1
    });
    page.drawText('SUBGERENCIA DE COMERCIO Y MERCADOS', {
        x: 75,
        y: sellosY - 14,
        size: 7.5,
        font: fontBold,
        color: C_DARK
    });
    page.drawText('Vo. Bo. Administración Ferial', {
        x: 105,
        y: sellosY - 26,
        size: 7,
        font: fontRegular,
        color: C_GRAY
    });

    // Sello 2: Fiscalización
    page.drawLine({
        start: { x: 335, y: sellosY },
        end: { x: 495, y: sellosY },
        color: C_GRAY,
        thickness: 1
    });
    page.drawText('SUBGERENCIA DE FISCALIZACIÓN', {
        x: 350,
        y: sellosY - 14,
        size: 7.5,
        font: fontBold,
        color: C_DARK
    });
    page.drawText('Control y Seguridad Ciudadana', {
        x: 355,
        y: sellosY - 26,
        size: 7,
        font: fontRegular,
        color: C_GRAY
    });

    // Pie de página oficial
    page.drawText(`FeriaSegura Ayacucho Huamanga (C) 2026 - Emisión: ${new Date().toLocaleDateString('es-PE')} - ID: FSAH-${datos.id_reserva || '01'}`, {
        x: 45,
        y: 35,
        size: 7,
        font: fontRegular,
        color: C_GRAY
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
