require('dotenv').config();
const sql = require('mssql');

function parseServerConfig(rawServer) {
  const serverStr = (rawServer || 'localhost').trim();
  const parts = serverStr.split('\\');
  if (parts.length === 2) {
    return { server: parts[0], instanceName: parts[1] };
  }
  return { server: serverStr, instanceName: undefined };
}

const { server, instanceName } = parseServerConfig(process.env.DB_SERVER);
const port = process.env.DB_PORT ? parseInt(process.env.DB_PORT, 10) : undefined;

const baseConfig = {
  server,
  ...(port ? { port } : {}),
  database: process.env.DB_DATABASE || 'FeriaSeguraDB',
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  options: {
    ...(!port && instanceName ? { instanceName } : {}),
    encrypt: process.env.DB_ENCRYPT !== 'false',
    trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE !== 'false',
    enableArithAbort: true
  },
  pool: {
    max: 10,
    min: 0,
    idleTimeoutMillis: 30000
  }
};

let poolPromise = null;

async function getPool() {
  if (!poolPromise) {
    const pool = new sql.ConnectionPool(baseConfig);
    poolPromise = pool.connect().catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

async function closePool() {
  if (poolPromise) {
    const pool = await poolPromise;
    await pool.close();
    poolPromise = null;
  }
}

module.exports = {
  sql,
  getPool,
  closePool
};
