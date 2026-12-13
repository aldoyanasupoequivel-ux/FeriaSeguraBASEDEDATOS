require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const apiV1Routes = require('./routes/apiV1Routes');
const frontendCompatRoutes = require('./routes/frontendCompatRoutes');
const { sendFormatted } = require('./middleware/contentNegotiation');
const { closePool } = require('./config/sqlServerPool');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Capa de Presentación estática
app.use(express.static(path.join(__dirname, '..', 'public')));

// Capa de Integración API REST v1 (JSON / XML - Especialización Grupo 10)
app.use('/api/v1', apiV1Routes);

// Adaptador de rutas del frontend web (public/) conectado a SQL Server
app.use('/api', frontendCompatRoutes);

// Manejo centralizado de errores (incluye errores personalizados THROW de SQL Server)
app.use((err, req, res, _next) => {
  const status = err.status || (err.number >= 50000 ? 409 : 500);
  const payload = {
    error: true,
    codigo_sql: err.number || null,
    mensaje: err.message || 'Error interno en el servidor de aplicación.'
  };
  return sendFormatted(req, res, payload, 'error_api', status);
});

if (require.main === module) {
  const server = app.listen(PORT, () => {
    process.stdout.write(`FeriaSegura API Multinivel (SQL Server) escuchando en http://localhost:${PORT}\n`);
  });

  process.on('SIGINT', async () => {
    await closePool();
    server.close(() => process.exit(0));
  });
}

module.exports = app;
