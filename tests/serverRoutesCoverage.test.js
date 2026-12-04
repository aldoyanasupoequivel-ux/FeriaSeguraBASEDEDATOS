// ============================================================================
// PRUEBAS UNITARIAS/HTTP DE COBERTURA INTEGRAL DE RUTAS (PATCH-008)
// ============================================================================

const app = require('../server');
const { db, reiniciarCatastro } = require('../src/db');
const authService = require('../src/services/authService');
const auditoriaService = require('../src/services/auditoriaService');
const catastroService = require('../src/services/catastroService');
const { closePool } = require('../src/db/connection');

jest.mock('../src/db/connection', () => {
    const actual = jest.requireActual('../src/db/connection');
    return {
        ...actual,
        query: jest.fn().mockRejectedValue(new Error('Mock PG offline')),
        closePool: jest.fn().mockResolvedValue()
    };
});

describe('PATCH-008: Cobertura integral de endpoints de server.js y routes/comerciantes.js', () => {
    let server;
    let baseUrl;
    let tokSuper;
    let tokAdmin;
    let tokFisc;
    let tokCom;
    const png1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    beforeAll(async () => {
        reiniciarCatastro();
        await new Promise((resolve) => {
            server = app.listen(0, () => {
                baseUrl = `http://127.0.0.1:${server.address().port}`;
                resolve();
            });
        });

        tokSuper = authService.generarToken({ id_usuario: 1, identificador: 'superadmin', id_rol: 1 });
        tokAdmin = authService.generarToken({ id_usuario: 2, identificador: 'ADM-2026-01', id_rol: 2 });
        tokFisc = authService.generarToken({ id_usuario: 3, identificador: 'FIS-2026-05', id_rol: 3 });
        tokCom = authService.generarToken({ id_usuario: 4, identificador: '45871234', id_rol: 4, id_comerciante: 1 });
    });

    afterAll(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        await catastroService.esperarSincronizacionesPendientes();
        await auditoriaService.esperarSincronizacionesPendientes();
        await closePool();
    });

    test('Salud, ACL, Usuarios/Funcionarios, Auditoría y Dashboard Superadmin', async () => {
        const resSalud = await fetch(`${baseUrl}/api/salud`);
        expect(resSalud.status).toBe(200);

        const resToggle = await fetch(`${baseUrl}/api/acl/toggle`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokSuper}` },
            body: JSON.stringify({ id_rol: 3, id_permiso: 13 })
        });
        expect(resToggle.status).toBe(200);
        // Restaurar
        await fetch(`${baseUrl}/api/acl/toggle`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokSuper}` },
            body: JSON.stringify({ id_rol: 3, id_permiso: 13 })
        });

        const resFunc = await fetch(`${baseUrl}/api/usuarios/funcionarios`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokSuper}` },
            body: JSON.stringify({
                nombres: 'Rosa',
                apellidos: 'Mendez',
                id_rol: 3,
                area_municipal: 'Serenazgo',
                cargo: 'Inspector'
            })
        });
        expect(resFunc.status).toBe(201);

        const resAud = await fetch(`${baseUrl}/api/auditoria?modulo=TODOS`, {
            headers: { Authorization: `Bearer ${tokSuper}` }
        });
        expect(resAud.status).toBe(200);

        const resMet = await fetch(`${baseUrl}/api/superadmin/dashboard-metricas`, {
            headers: { Authorization: `Bearer ${tokSuper}` }
        });
        expect(resMet.status).toBe(200);

        const resUsers = await fetch(`${baseUrl}/api/superadmin/usuarios`, {
            headers: { Authorization: `Bearer ${tokSuper}` }
        });
        expect(resUsers.status).toBe(200);

        const resEditUser = await fetch(`${baseUrl}/api/superadmin/usuarios/4`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokSuper}` },
            body: JSON.stringify({ activo: true, nombres: 'Juan Carlos' })
        });
        expect([200, 403]).toContain(resEditUser.status);
    });

    test('Catastro CRUD completo HTTP: ferias, vías, sectores, puestos, plano y liberación', async () => {
        const resFeria = await fetch(`${baseUrl}/api/catastro/ferias`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokAdmin}` },
            body: JSON.stringify({
                nombre: 'Feria Cobertura HTTP',
                ordenanza_municipal: 'OM-HTTP-01',
                fecha_inicio: '2026-12-01',
                fecha_fin: '2026-12-10'
            })
        });
        expect(resFeria.status).toBe(201);
        const feriaData = await resFeria.json();
        const idFeria = feriaData.data.id_feria;

        expect((await fetch(`${baseUrl}/api/catastro/ferias/${idFeria}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokAdmin}` },
            body: JSON.stringify({ nombre: 'Feria Cobertura HTTP Edit' })
        })).status).toBe(200);

        expect((await fetch(`${baseUrl}/api/catastro/ferias`)).status).toBe(200);
        expect((await fetch(`${baseUrl}/api/catastro/ferias/${idFeria}`)).status).toBe(200);

        const resVia = await fetch(`${baseUrl}/api/catastro/vias`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokAdmin}` },
            body: JSON.stringify({ nombre_via: 'Jr. 28 de Julio', ancho_total_m: 10, ancho_evacuacion_libre_m: 3.5 })
        });
        expect(resVia.status).toBe(201);
        const viaData = await resVia.json();
        expect((await fetch(`${baseUrl}/api/catastro/vias`)).status).toBe(200);

        const resSec = await fetch(`${baseUrl}/api/catastro/sectores`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokAdmin}` },
            body: JSON.stringify({
                id_feria: idFeria,
                id_via: viaData.data.id_via,
                nombre_sector: 'Sector HTTP',
                giro_comercial: 'GASTRONOMIA',
                limite_potencia_kw: 15
            })
        });
        expect(resSec.status).toBe(201);
        const secData = await resSec.json();
        expect((await fetch(`${baseUrl}/api/catastro/sectores`)).status).toBe(200);

        expect((await fetch(`${baseUrl}/api/catastro/puestos/generar-masivo`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokAdmin}` },
            body: JSON.stringify({ id_sector: secData.data.id_sector, prefijo: 'HTP', cantidad: 2 })
        })).status).toBe(201);

        const resPuesto = await fetch(`${baseUrl}/api/catastro/puestos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokAdmin}` },
            body: JSON.stringify({ id_sector: secData.data.id_sector, codigo_puesto: 'HTP-IND-1', precio_tupa: 45 })
        });
        expect(resPuesto.status).toBe(201);
        const puestoData = await resPuesto.json();
        const idPuesto = puestoData.data.id_puesto;

        expect((await fetch(`${baseUrl}/api/catastro/puestos`)).status).toBe(200);
        expect((await fetch(`${baseUrl}/api/catastro/puestos/${idPuesto}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokAdmin}` },
            body: JSON.stringify({ descripcion: 'Editado' })
        })).status).toBe(200);
        expect((await fetch(`${baseUrl}/api/catastro/puestos/${idPuesto}/bloquear`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokAdmin}` },
            body: JSON.stringify({ motivo: 'Defensa Civil' })
        })).status).toBe(200);
        expect((await fetch(`${baseUrl}/api/catastro/puestos/${idPuesto}/desbloquear`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${tokAdmin}` }
        })).status).toBe(200);
        expect((await fetch(`${baseUrl}/api/catastro/puestos/${idPuesto}/reserva`, {
            headers: { Authorization: `Bearer ${tokAdmin}` }
        })).status).toBe(200);
        expect((await fetch(`${baseUrl}/api/catastro/ferias/${idFeria}/plano`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokAdmin}` },
            body: JSON.stringify({ lineas: [], puestos: [] })
        })).status).toBe(200);
        expect((await fetch(`${baseUrl}/api/catastro/puestos/${idPuesto}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${tokAdmin}` }
        })).status).toBe(200);
        expect((await fetch(`${baseUrl}/api/catastro/ferias/${idFeria}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${tokAdmin}` }
        })).status).toBe(200);
    });

    test('Reservas, Electricidad, Pagos, Infracciones, Reportes y Comerciantes', async () => {
        reiniciarCatastro();
        const sectorId = (db.sectores && db.sectores[0] && db.sectores[0].id_sector) || 1;
        expect((await fetch(`${baseUrl}/api/puestos`)).status).toBe(200);
        expect((await fetch(`${baseUrl}/api/electricidad/catalogo`)).status).toBe(200);
        expect((await fetch(`${baseUrl}/api/electricidad/sector/${sectorId}`)).status).toBe(200);
        expect((await fetch(`${baseUrl}/api/infracciones/catalogo`)).status).toBe(200);

        const puestoDisp = db.puestos.find(p => p.estado === 'DISPONIBLE');
        const resRes = await fetch(`${baseUrl}/api/reservas`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokCom}` },
            body: JSON.stringify({ id_puesto: puestoDisp.id_puesto })
        });
        expect(resRes.status).toBe(201);
        const resBody = await resRes.json();

        const miResJson = await (await fetch(`${baseUrl}/api/reservas/mi-reserva`, {
            headers: { Authorization: `Bearer ${tokCom}` }
        })).json();
        const idReservaActiva = resBody.id_reserva || (miResJson.data && miResJson.data.id_reserva);

        // Voucher + consulta + conciliación
        const resVoucher = await fetch(`${baseUrl}/api/pagos/voucher`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokCom}` },
            body: JSON.stringify({
                id_reserva: idReservaActiva,
                numero_recibo: 'REC-COV-100',
                voucher_foto_url: png1x1
            })
        });
        expect(resVoucher.status).toBe(201);
        const voucherData = await resVoucher.json();

        expect((await fetch(`${baseUrl}/api/pagos/reserva/${idReservaActiva}`, {
            headers: { Authorization: `Bearer ${tokCom}` }
        })).status).toBe(200);
        expect((await fetch(`${baseUrl}/api/pagos/pendientes`, {
            headers: { Authorization: `Bearer ${tokAdmin}` }
        })).status).toBe(200);
        expect((await fetch(`${baseUrl}/api/pagos/${voucherData.pago.id_pago}/conciliar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokAdmin}` },
            body: JSON.stringify({ accion: 'APROBAR' })
        })).status).toBe(200);

        // Infracciones
        expect((await fetch(`${baseUrl}/api/infracciones/actas`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokFisc}` },
            body: JSON.stringify({
                id_puesto: puestoDisp.id_puesto,
                tipo_infraccion: 'OTROS',
                observacion: 'Observacion de prueba cobertura HTTP',
                foto_evidencia_url: png1x1
            })
        })).status).toBe(201);

        expect((await fetch(`${baseUrl}/api/infracciones/mis-actas`, {
            headers: { Authorization: `Bearer ${tokFisc}` }
        })).status).toBe(200);
        expect((await fetch(`${baseUrl}/api/infracciones/puesto/${puestoDisp.id_puesto}`, {
            headers: { Authorization: `Bearer ${tokFisc}` }
        })).status).toBe(200);
        expect((await fetch(`${baseUrl}/api/infracciones/comerciante/1`, {
            headers: { Authorization: `Bearer ${tokFisc}` }
        })).status).toBe(200);
        const resMisInf = await fetch(`${baseUrl}/api/infracciones/mis-infracciones`, {
            headers: { Authorization: `Bearer ${tokCom}` }
        });
        expect(resMisInf.status).toBe(200);
        const misInfJson = await resMisInf.json();
        expect(Array.isArray(misInfJson.data)).toBe(true);
        expect(misInfJson.data.length).toBeGreaterThanOrEqual(1);
        expect(misInfJson.data[0].observacion).toContain('Observacion de prueba cobertura HTTP');
        expect((await fetch(`${baseUrl}/api/infracciones/todas`, {
            headers: { Authorization: `Bearer ${tokFisc}` }
        })).status).toBe(200);

        // Reportes
        expect((await fetch(`${baseUrl}/api/reportes/filtros`, {
            headers: { Authorization: `Bearer ${tokAdmin}` }
        })).status).toBe(200);
        expect((await fetch(`${baseUrl}/api/reportes/consolidado`, {
            headers: { Authorization: `Bearer ${tokAdmin}` }
        })).status).toBe(200);

        // Comerciantes router (DNI inválido -> 400, registro inválido -> 400)
        expect((await fetch(`${baseUrl}/api/comerciantes/validar-dni/123`)).status).toBe(400);
        expect((await fetch(`${baseUrl}/api/comerciantes/registro`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dni: '123' })
        })).status).toBe(400);
    });

    test('Ramas negativas y errores HTTP en server.js y comerciantes.js', async () => {
        // ACL toggle sin campos -> 400; funcionario inválido -> 400
        expect((await fetch(`${baseUrl}/api/acl/toggle`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokSuper}` },
            body: JSON.stringify({})
        })).status).toBe(400);

        expect((await fetch(`${baseUrl}/api/usuarios/funcionarios`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokSuper}` },
            body: JSON.stringify({ id_rol: 4 })
        })).status).toBe(400);

        // Cancelar mi-reserva
        expect((await fetch(`${baseUrl}/api/reservas/mi-reserva`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${tokCom}` }
        })).status).toBe(400);

        // Catastro errores 400/404
        expect((await fetch(`${baseUrl}/api/catastro/ferias/999999`)).status).toBe(404);
        expect((await fetch(`${baseUrl}/api/catastro/ferias/999999`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokAdmin}` },
            body: JSON.stringify({ nombre: 'X' })
        })).status).toBe(400);
        expect((await fetch(`${baseUrl}/api/catastro/ferias/999999`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${tokAdmin}` }
        })).status).toBe(400);
        expect((await fetch(`${baseUrl}/api/catastro/vias`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokAdmin}` },
            body: JSON.stringify({ nombre_via: '' })
        })).status).toBe(400);
        expect((await fetch(`${baseUrl}/api/catastro/sectores`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokAdmin}` },
            body: JSON.stringify({})
        })).status).toBe(400);
        expect((await fetch(`${baseUrl}/api/catastro/puestos/generar-masivo`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokAdmin}` },
            body: JSON.stringify({})
        })).status).toBe(400);
        expect((await fetch(`${baseUrl}/api/catastro/puestos/999999/bloquear`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokAdmin}` },
            body: JSON.stringify({ motivo: 'X' })
        })).status).toBe(400);
        expect((await fetch(`${baseUrl}/api/catastro/puestos/999999/desbloquear`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${tokAdmin}` }
        })).status).toBe(400);
        expect((await fetch(`${baseUrl}/api/catastro/puestos/999999/liberar`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${tokAdmin}` }
        })).status).toBe(404);

        // Electricidad sector inexistente -> 404
        expect((await fetch(`${baseUrl}/api/electricidad/sector/999999`)).status).toBe(404);

        // Pagos reserva inexistente -> 404; conciliar inexistente -> 404
        expect((await fetch(`${baseUrl}/api/pagos/reserva/999999`, {
            headers: { Authorization: `Bearer ${tokAdmin}` }
        })).status).toBe(404);
        expect((await fetch(`${baseUrl}/api/pagos/999999/conciliar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokAdmin}` },
            body: JSON.stringify({ accion: 'APROBAR' })
        })).status).toBe(404);

        // Infracciones tipificación inválida -> 422; comerciante inexistente -> 404
        expect((await fetch(`${baseUrl}/api/infracciones/actas`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokFisc}` },
            body: JSON.stringify({ id_puesto: 1, tipo_infraccion: 'NO_EXISTE', observacion: 'Detalle largo' })
        })).status).toBe(422);
        expect((await fetch(`${baseUrl}/api/infracciones/comerciante/999999`, {
            headers: { Authorization: `Bearer ${tokFisc}` }
        })).status).toBe(404);

        // Comerciantes validar DNI válido (mock PG offline -> 500 o 200)
        const resValDni = await fetch(`${baseUrl}/api/comerciantes/validar-dni/45871234`);
        expect([200, 500]).toContain(resValDni.status);
    });
});
