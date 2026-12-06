// ============================================================================
// CONEXION A BASE DE DATOS POSTGRESQL (POOL DE CONEXIONES)
// Historia: FSAH-6 (HU-03) | Subtarea: FSAH-15
// Modulo: Empadronamiento Digital Ciudadano
// ============================================================================

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

// Carga nativa de variables de entorno (Node.js v20.6.0+) con fallback robusto
// Evita dependencias externas innecesarias como dotenv
function cargarVariablesEntorno() {
    // Buscar .env tanto en cwd como relativo al archivo actual
    const posiblesRutas = [
        path.resolve(process.cwd(), '.env'),
        path.resolve(__dirname, '../../.env')
    ];

    for (const envPath of posiblesRutas) {
        if (fs.existsSync(envPath)) {
            if (typeof process.loadEnvFile === 'function') {
                try {
                    process.loadEnvFile(envPath);
                } catch {
                    // Fallback a lectura manual si falla la carga nativa en entorno Jest
                }
            }

            // Fallback manual sin dependencias para entornos de prueba
            if (!process.env.PGPASSWORD) {
                try {
                    const contenido = fs.readFileSync(envPath, 'utf8');
                    const lineas = contenido.split('\n');
                    for (const linea of lineas) {
                        const limpia = linea.trim();
                        if (limpia && !limpia.startsWith('#')) {
                            const separador = limpia.indexOf('=');
                            if (separador > 0) {
                                const clave = limpia.slice(0, separador).trim();
                                const valor = limpia.slice(separador + 1).trim();
                                if (!process.env[clave]) {
                                    process.env[clave] = valor;
                                }
                            }
                        }
                    }
                } catch {
                    // Si no se puede leer, se continua con el entorno del sistema
                }
            }
            break;
        }
    }
}

cargarVariablesEntorno();

// Configuracion segura del pool desde variables de entorno (soporta DATABASE_URL en Render/Cloud)
const poolConfig = process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: (process.env.PGSSLMODE === 'require' || process.env.NODE_ENV === 'production')
            ? { rejectUnauthorized: false }
            : undefined,
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 8000
    }
    : {
        host: process.env.PGHOST || '127.0.0.1',
        port: parseInt(process.env.PGPORT, 10) || 5432,
        database: process.env.PGDATABASE || 'feriasegura_test',
        user: process.env.PGUSER || 'postgres',
        password: String(process.env.PGPASSWORD || ''),
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000
    };

// Instancia singleton del pool de conexiones (inicialización perezosa para aislar pruebas unitarias)
let pool = null;
let closingPromise = null;

/**
 * Obtiene (o inicializa si no existe) la instancia singleton del pool PostgreSQL.
 * Rechaza nuevas operaciones mientras el pool está en proceso de cierre.
 *
 * @returns {import('pg').Pool} Pool de conexiones
 */
function getPool() {
    if (closingPromise) {
        throw new Error('El pool de conexiones PostgreSQL se encuentra en proceso de cierre.');
    }
    if (!pool) {
        pool = new Pool(poolConfig);
        pool.on('error', (err) => {
            // Registro de errores inesperados de conexion sin exponer credenciales
            console.error('[ERROR] Error inesperado en el cliente inactivo del pool PostgreSQL:', err.message);
        });
    }
    return pool;
}

/**
 * Ejecuta una consulta parametrizada a traves del pool.
 *
 * @param {string} text - Sentencia SQL parametrizada ($1, $2, ...)
 * @param {Array<any>} [params] - Valores correspondientes a los parametros
 * @returns {Promise<import('pg').QueryResult>} Resultado de la consulta
 */
async function query(text, params) {
    const start = Date.now();
    try {
        const res = await getPool().query(text, params);
        return res;
    } catch (err) {
        // Envolver el error manteniendo detalles SQLSTATE sin revelar contraseñas
        err.duration = Date.now() - start;
        throw err;
    }
}

/**
 * Adquiere un cliente dedicado del pool para operaciones transaccionales (BEGIN / COMMIT / ROLLBACK).
 * El llamador es responsable de invocar client.release() en un bloque finally.
 *
 * @returns {Promise<import('pg').PoolClient>} Cliente de conexion PostgreSQL
 */
async function getClient() {
    return await getPool().connect();
}

/**
 * Cierra todas las conexiones del pool de forma ordenada.
 * Utilizado al finalizar la ejecucion de la suite de pruebas automatizadas.
 *
 * @returns {Promise<void>}
 */
async function closePool() {
    if (closingPromise) {
        await closingPromise;
        return;
    }
    if (pool && !pool.ending) {
        const poolActual = pool;
        closingPromise = (async () => {
            try {
                await poolActual.end();
            } finally {
                if (pool === poolActual) {
                    pool = null;
                }
                closingPromise = null;
            }
        })();
        await closingPromise;
    }
}

module.exports = {
    query,
    getClient,
    getPool,
    closePool
};
