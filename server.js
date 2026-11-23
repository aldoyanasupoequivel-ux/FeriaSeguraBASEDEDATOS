// ============================================================================
// SERVIDOR PRINCIPAL: FERIASEGURA AYACUCHO HUAMANGA (FSAH)
// Módulo: Seguridad, Autenticación Unificada y Matriz ACL (FSAH-4)
// Autor: Aldo Marcos Yanasupo Esquivel (Product Owner / Dev 1)
// ============================================================================

const express = require('express');
const cors = require('cors');
const path = require('path');
const authService = require('./src/services/authService');
const aclService = require('./src/services/aclService');
const reservaService = require('./src/services/reservaService');
const catastroService = require('./src/services/catastroService');
const auditoriaService = require('./src/services/auditoriaService');
const controlElectricoService = require('./src/services/controlElectricoService');
const comerciantesRouter = require('./src/routes/comerciantes');
const { db, inicializarMatrizACL } = require('./src/db');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares globales
app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/imagenes', express.static(path.join(__dirname, 'imagenes')));

// ----------------------------------------------------------------------------
// MIDDLEWARE DE AUTORIZACIÓN DINÁMICA ACL
// Verifica que la solicitud contenga un token y que el rol tenga el permiso activo
// ----------------------------------------------------------------------------
function requerirPermiso(clavePermiso) {
    return (req, res, next) => {
        const authHeader = req.headers['authorization'];
        if (!authHeader) {
            return res.status(401).json({
                error: 'No autorizado',
                mensaje: 'Debe iniciar sesión para acceder a este recurso.'
            });
        }

        try {
            const token = authHeader.replace('Bearer ', '');
            const payload = JSON.parse(Buffer.from(token, 'base64').toString('utf8'));

            // Verificar si el token sigue vigente
            if (payload.exp && Date.now() > payload.exp) {
                return res.status(401).json({ error: 'Sesión expirada', mensaje: 'Su sesión ha vencido. Vuelva a ingresar.' });
            }

            // Consultar la Matriz ACL en tiempo real (Base de Datos)
            const tienePermiso = aclService.verificarPermiso(payload.id_rol, clavePermiso);

            if (!tienePermiso) {
                // Registrar intento en auditoría
                db.auditoria_seguridad.push({
                    id_auditoria: db.auditoria_seguridad.length + 1,
                    usuario_responsable: payload.identificador,
                    accion: 'ACCESO_DENEGADO_ACL',
                    detalle: `El usuario intentó ejecutar '${clavePermiso}' pero el permiso está REVOCADO en la Matriz ACL.`,
                    ip_origen: req.ip || '127.0.0.1',
                    fecha_hora: new Date()
                });

                return res.status(403).json({
                    error: 'Acceso Denegado (403 Forbidden)',
                    mensaje: `Su rol no cuenta con el permiso activo '${clavePermiso}' en la Matriz ACL. Consulte al Superadministrador.`,
                    permiso_requerido: clavePermiso,
                    id_rol: payload.id_rol
                });
            }

            req.usuario = payload;
            next();
        } catch (err) {
            return res.status(401).json({ error: 'Token inválido', mensaje: 'El token de autenticación no es válido.' });
        }
    };
}

// ============================================================================
// RUTAS DE LA API (ENDPOINTS)
// ============================================================================

// Rutas de Empadronamiento Digital de Comerciantes (FSAH-6 / FSAH-15)
app.use('/api/comerciantes', comerciantesRouter);

// 1. Login Unificado (DNI o Código Institucional)
app.post('/api/auth/login', async (req, res) => {
    try {
        const { identificador, password } = req.body;
        const resultado = await authService.login(identificador, password);
        return res.json({
            ok: true,
            mensaje: 'Inicio de sesión exitoso.',
            data: resultado
        });
    } catch (err) {
        return res.status(400).json({
            ok: false,
            error: err.message
        });
    }
});

// 2. Obtener la Matriz Dinámica ACL completa (Filas: Roles / Columnas: Permisos)
app.get('/api/acl/matriz', requerirPermiso('ACL_GESTIONAR_MATRIZ'), (req, res) => {
    try {
        const matriz = aclService.obtenerMatriz();
        return res.json({ ok: true, data: matriz });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 3. Toggle de Permiso (El switch del Superadmin)
app.put('/api/acl/toggle', requerirPermiso('ACL_GESTIONAR_MATRIZ'), (req, res) => {
    try {
        const { id_rol, id_permiso } = req.body;
        if (!id_rol || !id_permiso) {
            return res.status(400).json({ ok: false, error: 'Se requiere id_rol e id_permiso.' });
        }

        const usuarioResponsable = req.usuario ? req.usuario.identificador : 'superadmin';
        const actualizado = aclService.togglePermiso(id_rol, id_permiso, usuarioResponsable);

        return res.json({
            ok: true,
            mensaje: `Permiso actualizado a ${actualizado.nuevo_estado ? 'ACTIVO' : 'REVOCADO'} en tiempo real.`,
            data: actualizado
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// 4. Simulador interactivo: Probar si un rol puede ejecutar una acción según la ACL
app.post('/api/acl/probar-permiso', (req, res) => {
    try {
        const { id_rol, clave_permiso } = req.body;
        const autorizado = aclService.verificarPermiso(id_rol, clave_permiso);
        const rolObj = db.roles.find(r => r.id_rol === parseInt(id_rol, 10));

        return res.json({
            ok: true,
            autorizado,
            mensaje: autorizado
                ? `HTTP 200 OK: El rol ${rolObj ? rolObj.nombre_rol : id_rol} TIENE PERMITIDO ejecutar '${clave_permiso}'.`
                : `HTTP 403 FORBIDDEN: El rol ${rolObj ? rolObj.nombre_rol : id_rol} TIENE DENEGADO ejecutar '${clave_permiso}' en la Matriz ACL.`
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// 5. Alta de Funcionario Municipal con generación de Código Institucional
app.post('/api/usuarios/funcionarios', requerirPermiso('USUARIOS_CREAR_FUNCIONARIO'), (req, res) => {
    try {
        const nuevoFuncionario = aclService.crearFuncionario({
            ...req.body,
            creado_por: req.usuario ? req.usuario.identificador : 'superadmin'
        });

        return res.status(201).json({
            ok: true,
            mensaje: `Funcionario creado exitosamente con Código Institucional ${nuevoFuncionario.codigo_institucional}.`,
            data: nuevoFuncionario
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// 6. Consultar Bitácora de Auditoría de Seguridad (Filtros, Búsqueda y Paginación AdminLTE)
app.get('/api/auditoria', requerirPermiso('AUDITORIA_CONSULTAR'), (req, res) => {
    try {
        const { modulo, busqueda, limite } = req.query;
        const bitacora = auditoriaService.listarAuditoria({ modulo, busqueda, limite });
        return res.json({ ok: true, data: bitacora, total: bitacora.length });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 6.b Métricas Consolidadas para el Dashboard Superadmin (Estilo AdminLTE 4)
app.get('/api/superadmin/dashboard-metricas', requerirPermiso('AUDITORIA_CONSULTAR'), (req, res) => {
    try {
        const totalUsuarios = (db.usuarios || []).length;
        const totalFuncionarios = (db.funcionarios_perfil || []).length;
        const totalComerciantes = (db.comerciantes || []).length;
        const totalFerias = (db.ferias || []).length;
        const totalPuestos = (db.puestos || []).length;
        const puestosDisponibles = (db.puestos || []).filter(p => p.estado === 'DISPONIBLE').length;
        const puestosReservados = (db.puestos || []).filter(p => p.estado === 'RESERVADO').length;
        const puestosBloqueados = (db.puestos || []).filter(p => p.estado === 'BLOQUEADO').length;
        const totalPermisosActivos = (db.matriz_acl_rol || []).filter(m => m.estado_switch === true).length;
        const totalEventosAuditoria = (db.auditoria_seguridad || []).length;
        const eventosRecientes = (db.auditoria_seguridad || []).slice(-6).reverse();

        return res.json({
            ok: true,
            data: {
                usuarios: {
                    total: totalUsuarios,
                    funcionarios: totalFuncionarios,
                    comerciantes: totalComerciantes
                },
                catastro: {
                    ferias: totalFerias,
                    puestosTotal: totalPuestos,
                    disponibles: puestosDisponibles,
                    reservados: puestosReservados,
                    bloqueados: puestosBloqueados
                },
                seguridad: {
                    permisosActivos: totalPermisosActivos,
                    totalEventosAuditoria: totalEventosAuditoria
                },
                eventosRecientes
            }
        });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 7. Endpoint informativo de salud del sistema
app.get('/api/salud', (req, res) => {
    return res.json({
        estado: 'ACTIVO',
        proyecto: 'FeriaSegura Ayacucho Huamanga (FSAH)',
        historia: 'FSAH-4',
        arquitectura: 'Node.js + Express + ACL Relacional Dinámica',
        timestamp: new Date()
    });
});

// 8. HISTORIA FSAH-7: RESERVAS CONCURRENTES Y ANTI-ACAPARAMIENTO (Erik Ayala)
// Ruta protegida por la Matriz Dinámica ACL (Clave: PUESTO_POSTULAR)
app.post('/api/reservas', requerirPermiso('PUESTO_POSTULAR'), async (req, res) => {
    try {
        let { id_puesto, id_comerciante, artefactos } = req.body;

        // Si no se envía id_comerciante, asociarlo al usuario autenticado
        if (!id_comerciante && req.usuario) {
            if (req.usuario.id_comerciante) {
                id_comerciante = req.usuario.id_comerciante;
            } else {
                const com = (db.comerciantes || []).find(c => c.id_usuario === req.usuario.id_usuario);
                if (com) {
                    id_comerciante = com.id_comerciante;
                } else if (req.usuario.id_rol === 4) {
                    id_comerciante = 1;
                }
            }
        }

        const resultado = await reservaService.reservarPuesto(id_puesto, id_comerciante);

        // Si el comerciante declaró artefactos eléctricos al postular (HU-05 / FSAH-8)
        if (artefactos && Array.isArray(artefactos) && artefactos.length > 0) {
            try {
                const miRes = await reservaService.obtenerMiReserva(id_comerciante);
                if (miRes) {
                    const declaracionElec = controlElectricoService.declararCargaElectrica(miRes.id_reserva, artefactos);
                    resultado.carga_electrica = declaracionElec;
                }
            } catch (errElec) {
                // Si la carga eléctrica sobrepasa los 15 kW según Defensa Civil, cancelar la reserva atómicamente
                await reservaService.cancelarReserva(id_comerciante);
                throw errElec;
            }
        }

        return res.status(201).json(resultado);
    } catch (error) {
        // Si viola la capacidad eléctrica máxima de Defensa Civil (Criterio 2 HU-05)
        if (error.codigo === 'SOBRECARGA_ELECTRICA_DEFENSA_CIVIL') {
            return res.status(422).json({
                ok: false,
                error: error.message,
                codigo: error.codigo,
                limite_kw: error.limite_kw,
                actual_sector_kw: error.actual_sector_kw,
                solicitada_kw: error.solicitada_kw,
                excedente_kw: error.excedente_kw
            });
        }
        // Si el puesto ya fue tomado concurrentemente milisegundos antes
        if (error.message.includes('acaba de ser tomado')) {
            return res.status(409).json({ error: error.message, codigo: 'CONFLICTO_CONCURRENCIA' });
        }
        // Si viola la regla anti-acaparamiento (1 puesto por DNI)
        if (error.message.includes('Límite alcanzado')) {
            return res.status(400).json({ error: error.message, codigo: 'LIMITE_PUESTO_EXCEDIDO' });
        }
        return res.status(500).json({ error: error.message });
    }
});

// 8.b Consultar si el comerciante actual tiene una reserva activa
app.get('/api/reservas/mi-reserva', requerirPermiso('PUESTO_POSTULAR'), async (req, res) => {
    try {
        let id_comerciante = 1;
        if (req.usuario) {
            if (req.usuario.id_comerciante) {
                id_comerciante = req.usuario.id_comerciante;
            } else {
                const com = (db.comerciantes || []).find(c => c.id_usuario === req.usuario.id_usuario);
                if (com) id_comerciante = com.id_comerciante;
            }
        }
        const reserva = await reservaService.obtenerMiReserva(id_comerciante);
        if (reserva) {
            const artefactos = (db.reserva_artefactos || []).filter(ra => ra.id_reserva === reserva.id_reserva);
            reserva.artefactos = artefactos.map(ra => {
                const cat = (db.artefactos_catalogo || []).find(a => a.id_artefacto === ra.id_artefacto);
                return {
                    ...ra,
                    nombre_equipo: cat ? cat.nombre_equipo : 'Artefacto Eléctrico',
                    potencia_nominal_w: cat ? cat.potencia_nominal_w : 0
                };
            });
            reserva.total_potencia_w = reserva.total_potencia_w || 0;
            reserva.total_potencia_kw = Number((reserva.total_potencia_w / 1000).toFixed(2));
        }
        return res.json({ ok: true, data: reserva });
    } catch (error) {
        return res.status(500).json({ ok: false, error: error.message });
    }
});

// 8.c Cancelar / liberar reserva activa para permitir postular a otro puesto
app.delete('/api/reservas/mi-reserva', requerirPermiso('PUESTO_POSTULAR'), async (req, res) => {
    try {
        let id_comerciante = 1;
        if (req.usuario) {
            if (req.usuario.id_comerciante) {
                id_comerciante = req.usuario.id_comerciante;
            } else {
                const com = (db.comerciantes || []).find(c => c.id_usuario === req.usuario.id_usuario);
                if (com) id_comerciante = com.id_comerciante;
            }
        }
        const resultado = await reservaService.cancelarReserva(id_comerciante);
        return res.json(resultado);
    } catch (error) {
        return res.status(400).json({ ok: false, error: error.message });
    }
});

// Endpoint de consulta de puestos para el selector y grilla del comerciante
app.get('/api/puestos', (req, res) => {
    try {
        return res.json({ ok: true, data: db.puestos || [] });
    } catch (error) {
        return res.status(500).json({ ok: false, error: error.message });
    }
});

// ============================================================================
// HISTORIA HU-05 / FSAH-8: CONTROL DE SOBRECARGA ELÉCTRICA (Erik Ayala)
// Tope estricto de 15.00 kW por sector según normas de Defensa Civil / CENEPRED
// ============================================================================

// 8.d Catálogo oficial de artefactos eléctricos permitidos
app.get('/api/electricidad/catalogo', (req, res) => {
    try {
        const catalogo = controlElectricoService.listarCatalogoArtefactos();
        return res.json({ ok: true, data: catalogo });
    } catch (error) {
        return res.status(500).json({ ok: false, error: error.message });
    }
});

// 8.e Métricas de carga eléctrica acumulada por sector
app.get('/api/electricidad/sector/:id_sector', (req, res) => {
    try {
        const carga = controlElectricoService.obtenerCargaSector(req.params.id_sector);
        return res.json({ ok: true, data: carga });
    } catch (error) {
        return res.status(404).json({ ok: false, error: error.message });
    }
});

// 8.f Declarar artefactos eléctricos con validación de 15 kW (Criterios 1 y 2 de HU-05)
app.post('/api/electricidad/declarar', requerirPermiso('CARGA_ELECTRICA_DECLARAR'), (req, res) => {
    try {
        let { id_reserva, artefactos } = req.body;

        // Si no se envía id_reserva, buscar la reserva activa del comerciante autenticado
        if (!id_reserva && req.usuario) {
            let idComerciante = req.usuario.id_comerciante;
            if (!idComerciante) {
                const com = (db.comerciantes || []).find(c => c.id_usuario === req.usuario.id_usuario);
                if (com) idComerciante = com.id_comerciante;
            }
            if (idComerciante) {
                const resActiva = (db.reservas || []).find(r => 
                    r.id_comerciante === idComerciante && 
                    ['PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA'].includes(r.estado_reserva)
                );
                if (resActiva) id_reserva = resActiva.id_reserva;
            }
        }

        if (!id_reserva) {
            return res.status(400).json({ 
                ok: false, 
                error: 'No se especificó la reserva y el usuario no cuenta con una reserva activa.' 
            });
        }

        const resultado = controlElectricoService.declararCargaElectrica(id_reserva, artefactos || []);
        return res.json({
            ok: true,
            mensaje: resultado.mensaje,
            data: resultado
        });
    } catch (error) {
        if (error.codigo === 'SOBRECARGA_ELECTRICA_DEFENSA_CIVIL') {
            return res.status(422).json({
                ok: false,
                error: error.message,
                codigo: error.codigo,
                limite_kw: error.limite_kw,
                actual_sector_kw: error.actual_sector_kw,
                solicitada_kw: error.solicitada_kw,
                excedente_kw: error.excedente_kw
            });
        }
        return res.status(400).json({ ok: false, error: error.message });
    }
});

// ============================================================================
// HISTORIA FSAH-5: CATASTRO DE VÍAS, SECTORES Y PUESTOS (Edson Huaman)
// Delimitación reglamentaria de vías, ferias, sectores y puestos 2.00 x 2.00 m
// ============================================================================

// 9. Crear feria municipal autorizada por ordenanza
app.post('/api/catastro/ferias', requerirPermiso('FERIAS_CONFIGURAR'), (req, res) => {
    try {
        const nuevaFeria = catastroService.crearFeria(req.body);
        return res.status(201).json({
            ok: true,
            mensaje: `Feria '${nuevaFeria.nombre}' registrada formalmente bajo ${nuevaFeria.ordenanza_municipal}.`,
            data: nuevaFeria
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

app.put('/api/catastro/ferias/:id', requerirPermiso('FERIAS_CONFIGURAR'), (req, res) => {
    try {
        const feriaActualizada = catastroService.actualizarFeria(req.params.id, req.body);
        return res.json({
            ok: true,
            mensaje: `Feria '${feriaActualizada.nombre}' actualizada exitosamente.`,
            data: feriaActualizada
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

app.delete('/api/catastro/ferias/:id', requerirPermiso('FERIAS_CONFIGURAR'), (req, res) => {
    try {
        const resultado = catastroService.eliminarFeria(req.params.id);
        return res.json({
            ok: true,
            mensaje: resultado.mensaje
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

app.post('/api/catastro/ferias/:id/plano', requerirPermiso('FERIAS_CONFIGURAR'), (req, res) => {
    try {
        const usuario = req.usuario ? req.usuario.identificador : 'ADMIN_MUNICIPAL';
        const resultado = catastroService.guardarPlanoFeria(req.params.id, req.body, usuario);
        return res.json({
            ok: true,
            mensaje: resultado.mensaje,
            data: resultado
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

app.get('/api/catastro/ferias', (req, res) => {
    try {
        const soloPublicadas = req.query.solo_publicadas === 'true' || (req.usuario && req.usuario.id_rol === 4);
        return res.json({ ok: true, data: catastroService.listarFerias(soloPublicadas) });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 9.b Obtener datos y plano detallado de una feria individual
app.get('/api/catastro/ferias/:id', (req, res) => {
    try {
        const feria = catastroService.obtenerFeria(req.params.id);
        if (!feria) {
            return res.status(404).json({ ok: false, error: `Feria con ID ${req.params.id} no encontrada.` });
        }
        return res.json({ ok: true, data: feria });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 10. Delimitar vía pública con corredor de evacuación CENEPRED (mínimo 3.00 m)
app.post('/api/catastro/vias', requerirPermiso('FERIAS_CONFIGURAR'), (req, res) => {
    try {
        const nuevaVia = catastroService.crearVia(req.body);
        return res.status(201).json({
            ok: true,
            mensaje: `Vía '${nuevaVia.nombre_via}' delimitada con corredor libre de ${nuevaVia.ancho_evacuacion_libre_m} m.`,
            data: nuevaVia
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

app.get('/api/catastro/vias', (req, res) => {
    try {
        return res.json({ ok: true, data: catastroService.listarVias() });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 11. Delimitar sector comercial con tope eléctrico de 15 kW (Defensa Civil)
app.post('/api/catastro/sectores', requerirPermiso('FERIAS_CONFIGURAR'), (req, res) => {
    try {
        const nuevoSector = catastroService.crearSector(req.body);
        return res.status(201).json({
            ok: true,
            mensaje: `Sector '${nuevoSector.nombre_sector}' zonificado con límite de ${nuevoSector.limite_potencia_kw} kW.`,
            data: nuevoSector
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

app.get('/api/catastro/sectores', (req, res) => {
    try {
        const idFeria = req.query.id_feria;
        return res.json({ ok: true, data: catastroService.listarSectores(idFeria) });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 12. Generación masiva de puestos reglamentarios de 2.00 m x 2.00 m (4.00 m²)
app.post('/api/catastro/puestos/generar-masivo', requerirPermiso('PUESTOS_GENERAR_MASIVO'), (req, res) => {
    try {
        const resultado = catastroService.generarPuestosMasivos(req.body);
        return res.status(201).json({
            ok: true,
            mensaje: `Se generaron exitosamente ${resultado.total_generados} puestos reglamentarios (2x2 m) en el sector '${resultado.sector}'.`,
            data: resultado
        });
    } catch (err) {
        // Si hay conflicto de código duplicado
        if (err.message.includes('ya se encuentra registrado')) {
            return res.status(409).json({ ok: false, error: err.message, codigo: 'CODIGO_PUESTO_DUPLICADO' });
        }
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// 13. Bloqueo de puestos por seguridad (hidrantes / rampas CENEPRED)
app.put('/api/catastro/puestos/:id/bloquear', requerirPermiso('PUESTOS_BLOQUEAR'), (req, res) => {
    try {
        const idPuesto = req.params.id;
        const { motivo } = req.body;
        const usuario = req.usuario ? req.usuario.identificador : 'ADMIN_MUNICIPAL';
        const puestoActualizado = catastroService.bloquearPuesto(idPuesto, motivo, usuario);

        return res.json({
            ok: true,
            mensaje: `Puesto '${puestoActualizado.codigo_puesto}' BLOQUEADO exitosamente por seguridad: ${puestoActualizado.motivo_bloqueo}.`,
            data: puestoActualizado
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// 14. Desbloqueo de puesto
app.put('/api/catastro/puestos/:id/desbloquear', requerirPermiso('PUESTOS_BLOQUEAR'), (req, res) => {
    try {
        const idPuesto = req.params.id;
        const usuario = req.usuario ? req.usuario.identificador : 'ADMIN_MUNICIPAL';
        const puestoActualizado = catastroService.desbloquearPuesto(idPuesto, usuario);

        return res.json({
            ok: true,
            mensaje: `Puesto '${puestoActualizado.codigo_puesto}' desbloqueado y disponible.`,
            data: puestoActualizado
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// 14.b Crear puesto individual en coordenadas específicas
app.post('/api/catastro/puestos', requerirPermiso('PUESTOS_GENERAR_MASIVO'), (req, res) => {
    try {
        const usuario = req.usuario ? req.usuario.identificador : 'ADMIN_MUNICIPAL';
        const puesto = catastroService.crearPuesto(req.body, usuario);
        return res.status(201).json({
            ok: true,
            mensaje: `Puesto '${puesto.codigo_puesto}' registrado en el catastro.`,
            data: puesto
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// 15. Listado de puestos catastrados
app.get('/api/catastro/puestos', (req, res) => {
    try {
        const idSector = req.query.id_sector;
        return res.json({ ok: true, data: catastroService.listarPuestos(idSector) });
    } catch (err) {
        return res.status(500).json({ ok: false, error: err.message });
    }
});

// 16. Actualizar datos de puesto (precio TUPA, descripción, coordenadas)
app.put('/api/catastro/puestos/:id', requerirPermiso('PUESTOS_GENERAR_MASIVO'), async (req, res) => {
    try {
        const idPuesto = req.params.id;
        const usuario = req.usuario ? req.usuario.identificador : 'ADMIN_MUNICIPAL';
        const puestoActualizado = await catastroService.actualizarPuesto(idPuesto, req.body, usuario);
        return res.json({
            ok: true,
            mensaje: `Puesto '${puestoActualizado.codigo_puesto}' actualizado con tarifa S/ ${puestoActualizado.precio_tupa}.`,
            data: puestoActualizado
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// 17. Eliminar puesto catastral (si no está reservado/autorizado)
app.delete('/api/catastro/puestos/:id', requerirPermiso('PUESTOS_GENERAR_MASIVO'), async (req, res) => {
    try {
        const idPuesto = req.params.id;
        const usuario = req.usuario ? req.usuario.identificador : 'ADMIN_MUNICIPAL';
        const resultado = await catastroService.eliminarPuesto(idPuesto, usuario);
        return res.json({
            ok: true,
            mensaje: resultado.mensaje
        });
    } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
    }
});

// Iniciar servidor solo si es ejecutado directamente (permite importarlo en pruebas Jest)
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`================================================================`);
        console.log(`SISTEMA FERIASEGURA AYACUCHO HUAMANGA (FSAH)`);
        console.log(`Módulo de Seguridad y Matriz ACL activo en el puerto ${PORT}`);
        console.log(`URL Local: http://localhost:${PORT}`);
        console.log(`================================================================`);
    });
}

module.exports = app;
