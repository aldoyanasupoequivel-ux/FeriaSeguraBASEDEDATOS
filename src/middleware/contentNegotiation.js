function escapeXml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toXml(data, nodeName = 'item') {
  if (data === null || data === undefined) {
    return `<${nodeName} />`;
  }
  if (Array.isArray(data)) {
    return data.map((item) => toXml(item, nodeName)).join('');
  }
  if (typeof data === 'object') {
    const inner = Object.entries(data)
      .map(([k, v]) => {
        if (Array.isArray(v)) {
          return `<${k}>${toXml(v, 'registro')}</${k}>`;
        }
        return toXml(v, k);
      })
      .join('');
    return `<${nodeName}>${inner}</${nodeName}>`;
  }
  return `<${nodeName}>${escapeXml(data)}</${nodeName}>`;
}

function wantsXml(req) {
  const queryFormat = (req.query.formato || req.query.format || '').toLowerCase();
  if (queryFormat === 'xml') return true;
  if (queryFormat === 'json') return false;
  const accept = (req.headers.accept || '').toLowerCase();
  return accept.includes('application/xml') || accept.includes('text/xml');
}

function sendFormatted(req, res, payload, rootName = 'respuesta', statusCode = 200) {
  if (wantsXml(req)) {
    const xmlBody = `<?xml version="1.0" encoding="UTF-8"?>${toXml(payload, rootName)}`;
    return res.status(statusCode).type('application/xml; charset=utf-8').send(xmlBody);
  }
  return res.status(statusCode).json(payload);
}

module.exports = {
  wantsXml,
  sendFormatted,
  toXml
};
