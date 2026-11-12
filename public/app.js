// ============================================================================
// LÓGICA FRONTEND: FERIASEGURA HUAMANGA (FSAH-4)
// Autenticación Unificada, Matriz Dinámica ACL y Simulador en Tiempo Real
// ============================================================================

let currentUser = null;
let currentToken = null;
let currentMatriz = null;

// Elementos del DOM
const viewLogin = document.getElementById('view-login');
const viewSuperadmin = document.getElementById('view-superadmin');
const viewRolEspecifico = document.getElementById('view-rol-especifico');

const formLogin = document.getElementById('form-login');
const inputIdentificador = document.getElementById('identificador');
const inputPassword = document.getElementById('password');
const alertLoginError = document.getElementById('login-error');

const userBadge = document.getElementById('user-badge');
const userName = document.getElementById('user-name');
const userRole = document.getElementById('user-role');
const userIdCode = document.getElementById('user-id-code');
const btnLogout = document.getElementById('btn-logout');

const tableAclHeader = document.getElementById('header-row-acl');
const tableAclBody = document.getElementById('body-matriz-acl');
const selectModuloFilter = document.getElementById('select-modulo-filter');
const btnRefreshAcl = document.getElementById('btn-refresh-acl');

const simRol = document.getElementById('sim-rol');
const simPermiso = document.getElementById('sim-permiso');
const btnProbarPermiso = document.getElementById('btn-probar-permiso');
const simResultado = document.getElementById('sim-resultado');

const formNuevoFuncionario = document.getElementById('form-nuevo-funcionario');
const funcionarioSuccess = document.getElementById('funcionario-success');
const bodyAuditoria = document.getElementById('body-auditoria');

const toast = document.getElementById('toast');

// ============================================================================
// INICIALIZACIÓN Y EVENTOS
// ============================================================================
document.addEventListener('DOMContentLoaded', () => {
    // 1. Restaurar sesión si existe
    const savedSession = localStorage.getItem('fsah_session');
    if (savedSession) {
        try {
            const data = JSON.parse(savedSession);
            establecerSesion(data.usuario, data.token, data.permisos);
        } catch (e) {
            localStorage.removeItem('fsah_session');
        }
    }

    // 2. Evento Login
    formLogin.addEventListener('submit', async (e) => {
        e.preventDefault();
        await ejecutarLogin(inputIdentificador.value, inputPassword.value);
    });

    // 3. Botones de Demostración Rápida (1 clic para el docente)
    document.querySelectorAll('.btn-demo').forEach(btn => {
        btn.addEventListener('click', () => {
            inputIdentificador.value = btn.dataset.id;
            inputPassword.value = btn.dataset.pass;
            ejecutarLogin(btn.dataset.id, btn.dataset.pass);
        });
    });

    // 4. Logout
    btnLogout.addEventListener('click', cerrarSesion);

    // 5. Tabs de navegación del Superadmin
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active', 'hidden'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));

            btn.classList.add('active');
            const targetId = btn.dataset.tab;
            const targetContent = document.getElementById(targetId);
            if (targetContent) {
                targetContent.classList.remove('hidden');
                targetContent.classList.add('active');
            }

            if (targetId === 'tab-auditoria') {
                cargarAuditoria();
            }
        });
    });

    // 6. Filtro por módulo en la Matriz
    selectModuloFilter.addEventListener('change', () => {
        if (currentMatriz) {
            renderizarMatriz(currentMatriz, selectModuloFilter.value);
        }
    });

    // 7. Botón refrescar matriz
    btnRefreshAcl.addEventListener('click', async () => {
        await cargarMatrizACL();
        mostrarToast('Matriz ACL actualizada desde el servidor.');
    });

    // 8. Simulador de permisos
    btnProbarPermiso.addEventListener('click', probarPermisoEnVivo);

    // 9. Registro de nuevo funcionario
    formNuevoFuncionario.addEventListener('submit', registrarFuncionario);
});

// ============================================================================
// FUNCIONES DE AUTENTICACIÓN
// ============================================================================
async function ejecutarLogin(identificador, password) {
    alertLoginError.classList.add('hidden');
    const btnSubmit = document.getElementById('btn-submit-login');
    btnSubmit.disabled = true;
    btnSubmit.innerText = 'Verificando credenciales...';

    try {
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identificador, password })
        });

        const data = await response.json();

        if (!response.ok || !data.ok) {
            throw new Error(data.error || 'Error al iniciar sesión.');
        }

        // Guardar sesión
        localStorage.setItem('fsah_session', JSON.stringify(data.data));
        establecerSesion(data.data.usuario, data.data.token, data.data.permisos);
        mostrarToast(`¡Bienvenido, ${data.data.usuario.nombres}! Acceso autorizado.`);
    } catch (err) {
        alertLoginError.innerText = err.message;
        alertLoginError.classList.remove('hidden');
    } finally {
        btnSubmit.disabled = false;
        btnSubmit.innerText = 'Iniciar Sesión';
    }
}

function establecerSesion(usuario, token, permisos) {
    currentUser = usuario;
    currentToken = token;

    // Actualizar encabezado
    userName.innerText = usuario.nombre_completo;
    userRole.innerText = usuario.rol;
    userRole.className = `badge-role rol-${usuario.rol}`;
    userIdCode.innerText = usuario.identificador;
    userBadge.classList.remove('hidden');

    // Ocultar login
    viewLogin.classList.add('hidden');

    if (usuario.rol === 'SUPERADMIN') {
        viewSuperadmin.classList.remove('hidden');
        viewRolEspecifico.classList.add('hidden');
        cargarMatrizACL();
    } else {
        viewSuperadmin.classList.add('hidden');
        viewRolEspecifico.classList.remove('hidden');
        renderizarVistaRol(usuario, permisos);
    }
}

function cerrarSesion() {
    currentUser = null;
    currentToken = null;
    currentMatriz = null;
    localStorage.removeItem('fsah_session');

    userBadge.classList.add('hidden');
    viewSuperadmin.classList.add('hidden');
    viewRolEspecifico.classList.add('hidden');
    viewLogin.classList.remove('hidden');
    formLogin.reset();
    alertLoginError.classList.add('hidden');
    mostrarToast('Sesión cerrada correctamente.');
}

// ============================================================================
// FUNCIONES DE LA MATRIZ ACL (SUPERADMIN)
// ============================================================================
async function cargarMatrizACL() {
    try {
        const response = await fetch('/api/acl/matriz', {
            headers: { 'Authorization': `Bearer ${currentToken}` }
        });

        const resData = await response.json();
        if (!response.ok || !resData.ok) {
            throw new Error(resData.error || 'Error al cargar la Matriz ACL.');
        }

        currentMatriz = resData.data;

        // Poblar selector de módulos para filtrar
        poblarSelectorModulos(currentMatriz.modulos);
        // Poblar selector del simulador
        poblarSelectorSimulador(currentMatriz.permisos);
        // Renderizar la tabla interactiva
        renderizarMatriz(currentMatriz, selectModuloFilter.value);
    } catch (err) {
        mostrarToast(`Error: ${err.message}`, true);
    }
}

function poblarSelectorModulos(modulos) {
    selectModuloFilter.innerHTML = '<option value="TODOS">Todos los Módulos</option>';
    Object.keys(modulos).forEach(mod => {
        const opt = document.createElement('option');
        opt.value = mod;
        opt.innerText = `Módulo: ${mod}`;
        selectModuloFilter.appendChild(opt);
    });
}

function poblarSelectorSimulador(permisos) {
    simPermiso.innerHTML = '';
    permisos.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.clave_permiso;
        opt.innerText = `[${p.modulo}] ${p.nombre} (${p.clave_permiso})`;
        simPermiso.appendChild(opt);
    });
}

function renderizarMatriz(matrizData, filtroModulo = 'TODOS') {
    // Filtrar columnas de permisos
    let permisosFiltrados = matrizData.permisos;
    if (filtroModulo !== 'TODOS') {
        permisosFiltrados = permisosFiltrados.filter(p => p.modulo === filtroModulo);
    }

    // 1. Renderizar encabezados de columna
    tableAclHeader.innerHTML = '<th class="col-rol-fixed">Rol del Sistema</th>';
    permisosFiltrados.forEach(p => {
        const th = document.createElement('th');
        th.title = `${p.nombre}: ${p.descripcion}`;
        th.innerHTML = `<div>${p.nombre}</div><small style="font-size:0.65rem; color:#8E8E93;">${p.clave_permiso}</small>`;
        tableAclHeader.appendChild(th);
    });

    // 2. Renderizar filas por cada rol
    tableAclBody.innerHTML = '';
    matrizData.filas.forEach(fila => {
        const tr = document.createElement('tr');

        // Celda del Rol
        const tdRol = document.createElement('td');
        tdRol.className = 'col-rol-fixed';
        tdRol.innerHTML = `
            <div class="rol-badge-row rol-${fila.nombre_rol}">
                <span>${obtenerIconoRol(fila.nombre_rol)}</span>
                <strong>${fila.nombre_rol}</strong>
            </div>
            <div style="font-size:0.7rem; color:#8E8E93; margin-top:4px;">${fila.descripcion}</div>
        `;
        tr.appendChild(tdRol);

        // Celdas con Switches para cada permiso
        permisosFiltrados.forEach(p => {
            const td = document.createElement('td');
            const celdaInfo = fila.permisos[p.clave_permiso] || { id_permiso: p.id_permiso, estado: false };

            const isSuperadminRoot = (fila.id_rol === 1 && p.id_permiso === 1);

            td.innerHTML = `
                <label class="switch" title="${isSuperadminRoot ? 'Este permiso maestro no se puede deshabilitar' : 'Clic para activar/desactivar'}">
                    <input 
                        type="checkbox" 
                        class="toggle-acl" 
                        data-rol="${fila.id_rol}" 
                        data-permiso="${p.id_permiso}" 
                        data-rolnombre="${fila.nombre_rol}"
                        data-permnombre="${p.clave_permiso}"
                        ${celdaInfo.estado ? 'checked' : ''}
                        ${isSuperadminRoot ? 'disabled' : ''}
                    >
                    <span class="slider"></span>
                </label>
            `;
            tr.appendChild(td);
        });

        tableAclBody.appendChild(tr);
    });

    // Agregar eventos a los switches
    document.querySelectorAll('.toggle-acl').forEach(chk => {
        chk.addEventListener('change', async (e) => {
            const idRol = chk.dataset.rol;
            const idPermiso = chk.dataset.permiso;
            const rolNombre = chk.dataset.rolnombre;
            const permNombre = chk.dataset.permnombre;

            try {
                const response = await fetch('/api/acl/toggle', {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${currentToken}`
                    },
                    body: JSON.stringify({ id_rol: idRol, id_permiso: idPermiso })
                });

                const resData = await response.json();
                if (!response.ok || !resData.ok) {
                    // Revertir switch si falló
                    chk.checked = !chk.checked;
                    throw new Error(resData.error || 'No se pudo alternar el permiso.');
                }

                const nuevoEstado = resData.data.nuevo_estado;
                mostrarToast(`Permiso '${permNombre}' ${nuevoEstado ? 'ACTIVADO 🟢' : 'REVOCADO 🔴'} para '${rolNombre}'.`);
            } catch (err) {
                mostrarToast(`Error: ${err.message}`, true);
            }
        });
    });
}

function obtenerIconoRol(rol) {
    switch (rol) {
        case 'SUPERADMIN': return '👑';
        case 'ADMIN_MUNICIPAL': return '🏛️';
        case 'FISCALIZADOR': return '👮';
        case 'COMERCIANTE': return '🛒';
        default: return '👤';
    }
}

// ============================================================================
// SIMULADOR EN VIVO (DEMO AL DOCENTE)
// ============================================================================
async function probarPermisoEnVivo() {
    const idRol = simRol.value;
    const clavePermiso = simPermiso.value;

    try {
        const response = await fetch('/api/acl/probar-permiso', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id_rol: idRol, clave_permiso: clavePermiso })
        });

        const resData = await response.json();
        simResultado.classList.remove('hidden', 'permitido', 'denegado');

        const badge = simResultado.querySelector('.sim-status-badge');
        const details = simResultado.querySelector('.sim-details');

        if (resData.autorizado) {
            simResultado.classList.add('permitido');
            badge.innerText = '✅ ACCESO AUTORIZADO (HTTP 200 OK)';
            details.innerText = resData.mensaje;
        } else {
            simResultado.classList.add('denegado');
            badge.innerText = '🚫 ACCESO DENEGADO (HTTP 403 FORBIDDEN)';
            details.innerText = resData.mensaje;
        }
    } catch (err) {
        mostrarToast(`Error en simulador: ${err.message}`, true);
    }
}

// ============================================================================
// ALTA DE FUNCIONARIOS
// ============================================================================
async function registrarFuncionario(e) {
    e.preventDefault();
    funcionarioSuccess.classList.add('hidden');

    const nombres = document.getElementById('func-nombres').value;
    const apellidos = document.getElementById('func-apellidos').value;
    const idRol = document.getElementById('func-rol').value;
    const area = document.getElementById('func-area').value;
    const cargo = document.getElementById('func-cargo').value;
    const password = document.getElementById('func-pass').value;

    try {
        const response = await fetch('/api/usuarios/funcionarios', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${currentToken}`
            },
            body: JSON.stringify({
                nombres,
                apellidos,
                id_rol: idRol,
                area_municipal: area,
                cargo,
                password
            })
        });

        const resData = await response.json();
        if (!response.ok || !resData.ok) {
            throw new Error(resData.error || 'Error al crear funcionario.');
        }

        funcionarioSuccess.innerHTML = `
            <strong>¡Funcionario Registrado Exitosamente!</strong><br>
            • Código Institucional generado: <strong>${resData.data.codigo_institucional}</strong><br>
            • Nombre: ${resData.data.nombres} ${resData.data.apellidos}<br>
            • Rol: ${resData.data.rol} | Cargo: ${resData.data.cargo}<br>
            <em>El funcionario ya puede ingresar en el Login usando su código <strong>${resData.data.codigo_institucional}</strong>.</em>
        `;
        funcionarioSuccess.classList.remove('hidden');
        formNuevoFuncionario.reset();
        document.getElementById('func-pass').value = 'Muni2026#';
        mostrarToast(`Funcionario ${resData.data.codigo_institucional} creado.`);
    } catch (err) {
        mostrarToast(`Error: ${err.message}`, true);
    }
}

// ============================================================================
// AUDITORÍA
// ============================================================================
async function cargarAuditoria() {
    try {
        const response = await fetch('/api/auditoria', {
            headers: { 'Authorization': `Bearer ${currentToken}` }
        });

        const resData = await response.json();
        if (!response.ok || !resData.ok) return;

        bodyAuditoria.innerHTML = '';
        resData.data.forEach(item => {
            const tr = document.createElement('tr');
            const fechaStr = new Date(item.fecha_hora).toLocaleTimeString('es-PE', {
                hour: '2-digit', minute: '2-digit', second: '2-digit'
            });

            tr.innerHTML = `
                <td><strong>#${item.id_auditoria}</strong></td>
                <td><small>${fechaStr}</small></td>
                <td><code>${item.usuario_responsable}</code></td>
                <td><span class="badge-code">${item.accion}</span></td>
                <td>${item.detalle}</td>
                <td><small>${item.ip_origen}</small></td>
            `;
            bodyAuditoria.appendChild(tr);
        });
    } catch (err) {
        console.error('Error cargando auditoría:', err);
    }
}

// ============================================================================
// VISTA DE OTROS ROLES (DEMOSTRACIÓN DE PERMISOS EFECTIVOS)
// ============================================================================
function renderizarVistaRol(usuario, permisos) {
    const icon = document.getElementById('role-view-icon');
    const title = document.getElementById('role-view-title');
    const desc = document.getElementById('role-view-desc');
    const permContainer = document.getElementById('user-effective-permissions');
    const sprintLink = document.getElementById('role-sprint-link');

    icon.innerText = obtenerIconoRol(usuario.rol);
    title.innerText = `Bienvenido, ${usuario.nombre_completo}`;

    if (usuario.funcionario) {
        desc.innerText = `Código: ${usuario.funcionario.codigo_institucional} | Área: ${usuario.funcionario.area_municipal} (${usuario.funcionario.cargo})`;
    } else {
        desc.innerText = `Identificador: ${usuario.identificador} (${usuario.tipo_identificador})`;
    }

    // Renderizar badges de permisos
    permContainer.innerHTML = '';
    if (permisos && permisos.length > 0) {
        permisos.forEach(p => {
            const span = document.createElement('span');
            span.className = 'badge-perm';
            span.innerText = `✓ ${p}`;
            permContainer.appendChild(span);
        });
    } else {
        permContainer.innerHTML = '<em style="color:#8E8E93;">No cuentas con permisos activos en este momento.</em>';
    }

    // Texto de vinculación al Sprint
    if (usuario.rol === 'ADMIN_MUNICIPAL') {
        sprintLink.innerHTML = `Como <strong>Admin Municipal</strong>, tienes activo el módulo de <strong>Catastro de Vías y Puestos 2x2m (FSAH-5 - Edson)</strong>.`;
    } else if (usuario.rol === 'FISCALIZADOR') {
        sprintLink.innerHTML = `Como <strong>Fiscalizador</strong>, tu perfil se enlaza con el módulo de <strong>Lector QR Móvil y Actas de Infracción (Sprint 2)</strong>.`;
    } else if (usuario.rol === 'COMERCIANTE') {
        sprintLink.innerHTML = `Como <strong>Comerciante</strong> (DNI: ${usuario.identificador}), estás habilitado para los módulos de <strong>Empadronamiento (FSAH-6 - Jhover)</strong> y <strong>Reserva de Puesto (FSAH-7 - Erik)</strong>.`;
    }
}

// ============================================================================
// UTILIDADES: TOAST
// ============================================================================
let toastTimer = null;
function mostrarToast(mensaje, esError = false) {
    if (toastTimer) clearTimeout(toastTimer);
    toast.innerText = mensaje;
    toast.style.backgroundColor = esError ? '#FF3B30' : '#1C1C1E';
    toast.classList.remove('hidden');

    toastTimer = setTimeout(() => {
        toast.classList.add('hidden');
    }, 3500);
}
