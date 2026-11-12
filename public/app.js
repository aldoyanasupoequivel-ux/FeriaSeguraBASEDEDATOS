// ============================================================================
// LÓGICA DE CONTROL: SISTEMA FERIASEGURA HUAMANGA (FSAH-4)
// Autenticación Unificada y Gobernanza ACL
// ============================================================================

let sesionActiva = null;
let matrizData = null;

// Referencias del DOM
const seccionLogin = document.getElementById('seccion-login');
const seccionSuperadmin = document.getElementById('seccion-superadmin');
const seccionOperativa = document.getElementById('seccion-operativa');

const formAutenticacion = document.getElementById('form-autenticacion');
const inputIdentificador = document.getElementById('input-identificador');
const inputPassword = document.getElementById('input-password');
const errorLoginMsg = document.getElementById('error-login-msg');
const btnEntrar = document.getElementById('btn-entrar');
const identificadorBadge = document.getElementById('identificador-badge');
const inputIdentificadorHint = document.getElementById('input-identificador-hint');

const userSessionBar = document.getElementById('user-session-bar');
const sessionUserName = document.getElementById('session-user-name');
const sessionUserRole = document.getElementById('session-user-role');
const sessionUserId = document.getElementById('session-user-id');
const btnCerrarSesion = document.getElementById('btn-cerrar-sesion');

const filaEncabezadosAcl = document.getElementById('fila-encabezados-acl');
const cuerpoMatrizAcl = document.getElementById('cuerpo-matriz-acl');
const filtroModulo = document.getElementById('filtro-modulo');
const btnRecargarMatriz = document.getElementById('btn-recargar-matriz');

const cuerpoTablaServidores = document.getElementById('cuerpo-tabla-servidores');
const btnMostrarModalFuncionario = document.getElementById('btn-mostrar-modal-funcionario');
const boxAltaFuncionario = document.getElementById('box-alta-funcionario');
const formAltaFuncionario = document.getElementById('form-alta-funcionario');
const btnCancelarAlta = document.getElementById('btn-cancelar-alta');

const cuerpoTablaAuditoria = document.getElementById('cuerpo-tabla-auditoria');
const toastNotificacion = document.getElementById('toast-notificacion');

// ============================================================================
// INICIALIZACIÓN
// ============================================================================
document.addEventListener('DOMContentLoaded', () => {
    // 1. Restaurar sesión guardada
    const sesionGuardada = localStorage.getItem('fsah_auth_session');
    if (sesionGuardada) {
        try {
            const parsed = JSON.parse(sesionGuardada);
            iniciarSesionEnUI(parsed.usuario, parsed.token, parsed.permisos);
        } catch (e) {
            localStorage.removeItem('fsah_auth_session');
        }
    }

    // 2. Validación y Formateo en Tiempo Real del Identificador (DNI o Código)
    inputIdentificador.addEventListener('input', () => {
        let valor = inputIdentificador.value;

        // Eliminar caracteres peligrosos o no permitidos (solo alfanumérico y guión)
        valor = valor.replace(/[^a-zA-Z0-9-]/g, '');

        if (/^\d+$/.test(valor)) {
            // Es puramente numérico -> Formato DNI (máximo 8 números)
            if (valor.length > 8) {
                valor = valor.slice(0, 8);
            }
            inputIdentificador.value = valor;

            identificadorBadge.classList.remove('hidden', 'badge-dni-ok', 'badge-codigo', 'badge-admin');
            if (valor.length === 8) {
                identificadorBadge.className = 'badge-formato badge-dni-ok';
                identificadorBadge.innerText = 'DNI (8 dígitos)';
                inputIdentificadorHint.innerText = 'Formato DNI peruano válido.';
            } else {
                identificadorBadge.className = 'badge-formato badge-dni-incompleto';
                identificadorBadge.innerText = `DNI (${valor.length}/8 dígitos)`;
                inputIdentificadorHint.innerText = 'El DNI debe contener exactamente 8 números.';
            }
        } else if (valor.length > 0) {
            // Contiene letras -> Código Institucional o superadmin
            if (valor.length > 15) {
                valor = valor.slice(0, 15);
            }

            // Si empieza con adm o fis, convertir a mayúsculas
            if (/^(adm|fis)/i.test(valor)) {
                valor = valor.toUpperCase();
            }
            inputIdentificador.value = valor;

            identificadorBadge.classList.remove('hidden', 'badge-dni-ok', 'badge-dni-incompleto');
            if (valor.toLowerCase() === 'superadmin') {
                identificadorBadge.className = 'badge-formato badge-admin';
                identificadorBadge.innerText = 'Cuenta Superadmin';
                inputIdentificadorHint.innerText = 'Administrador de seguridad del sistema.';
            } else if (/^ADM-/i.test(valor)) {
                identificadorBadge.className = 'badge-formato badge-codigo';
                identificadorBadge.innerText = 'Servidor - Comercio / Catastro';
                inputIdentificadorHint.innerText = 'Código Institucional de Funcionario Municipal.';
            } else if (/^FIS-/i.test(valor)) {
                identificadorBadge.className = 'badge-formato badge-codigo';
                identificadorBadge.innerText = 'Servidor - Fiscalización / Serenazgo';
                inputIdentificadorHint.innerText = 'Código Institucional de Policía Municipal.';
            } else {
                identificadorBadge.className = 'badge-formato badge-codigo';
                identificadorBadge.innerText = 'Código Institucional';
                inputIdentificadorHint.innerText = 'Código de empleado público.';
            }
        } else {
            identificadorBadge.classList.add('hidden');
            inputIdentificadorHint.innerText = 'Servidores municipales: código asignado; comerciantes: 8 dígitos de DNI.';
        }
    });

    // 3. Evento Login
    formAutenticacion.addEventListener('submit', async (e) => {
        e.preventDefault();
        await procesarLogin(inputIdentificador.value, inputPassword.value);
    });

    // 3. Evento Logout
    btnCerrarSesion.addEventListener('click', cerrarSesion);

    // 4. Navegación de pestañas en panel Superadmin
    document.querySelectorAll('.tab-link').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.tab-link').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.tab-pane').forEach(p => p.classList.add('hidden'));

            tab.classList.add('active');
            const targetId = tab.dataset.tab;
            const targetPane = document.getElementById(targetId);
            if (targetPane) {
                targetPane.classList.remove('hidden');
            }

            if (targetId === 'tab-servidores') {
                cargarDirectorioServidores();
            } else if (targetId === 'tab-bitacora') {
                cargarBitacoraAuditoria();
            }
        });
    });

    // 5. Filtro de Módulo en Matriz ACL
    filtroModulo.addEventListener('change', () => {
        if (matrizData) {
            renderizarMatrizAcl(matrizData, filtroModulo.value);
        }
    });

    // 6. Botón recargar matriz
    btnRecargarMatriz.addEventListener('click', async () => {
        await cargarMatrizAcl();
        mostrarNotificacion('Matriz de Control de Acceso actualizada.');
    });

    // 7. Formulario de alta de funcionarios
    btnMostrarModalFuncionario.addEventListener('click', () => {
        boxAltaFuncionario.classList.toggle('hidden');
    });

    btnCancelarAlta.addEventListener('click', () => {
        boxAltaFuncionario.classList.add('hidden');
        formAltaFuncionario.reset();
    });

    formAltaFuncionario.addEventListener('submit', registrarNuevoServidor);
});

// ============================================================================
// AUTENTICACIÓN
// ============================================================================
async function procesarLogin(identificador, password) {
    errorLoginMsg.classList.add('hidden');

    const idLimpio = (identificador || '').trim();
    if (/^\d+$/.test(idLimpio) && idLimpio.length !== 8) {
        errorLoginMsg.innerText = `El DNI debe contener exactamente 8 números (ingresó ${idLimpio.length}).`;
        errorLoginMsg.classList.remove('hidden');
        inputIdentificador.focus();
        return;
    }

    if (idLimpio.length < 4 || idLimpio.length > 15) {
        errorLoginMsg.innerText = 'El identificador debe tener entre 8 dígitos (DNI) o hasta 15 caracteres (Código institucional).';
        errorLoginMsg.classList.remove('hidden');
        inputIdentificador.focus();
        return;
    }

    btnEntrar.disabled = true;
    btnEntrar.innerText = 'Validando credenciales...';

    try {
        const respuesta = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identificador, password })
        });

        const datos = await respuesta.json();

        if (!respuesta.ok || !datos.ok) {
            throw new Error(datos.error || 'Credenciales no válidas.');
        }

        // Guardar sesión
        localStorage.setItem('fsah_auth_session', JSON.stringify(datos.data));
        iniciarSesionEnUI(datos.data.usuario, datos.data.token, datos.data.permisos);
    } catch (err) {
        errorLoginMsg.innerText = err.message;
        errorLoginMsg.classList.remove('hidden');
    } finally {
        btnEntrar.disabled = false;
        btnEntrar.innerText = 'Ingresar al Sistema';
    }
}

function iniciarSesionEnUI(usuario, token, permisos) {
    sesionActiva = { usuario, token, permisos };

    // Barra de sesión
    sessionUserName.innerText = usuario.nombre_completo;
    sessionUserRole.innerText = usuario.rol;
    sessionUserId.innerText = usuario.identificador;
    userSessionBar.classList.remove('hidden');

    // Ocultar login
    seccionLogin.classList.add('hidden');

    if (usuario.rol === 'SUPERADMIN') {
        seccionSuperadmin.classList.remove('hidden');
        seccionOperativa.classList.add('hidden');
        cargarMatrizAcl();
    } else {
        seccionSuperadmin.classList.add('hidden');
        seccionOperativa.classList.remove('hidden');
        renderizarVistaOperativa(usuario, permisos);
    }
}

function cerrarSesion() {
    sesionActiva = null;
    matrizData = null;
    localStorage.removeItem('fsah_auth_session');

    userSessionBar.classList.add('hidden');
    seccionSuperadmin.classList.add('hidden');
    seccionOperativa.classList.add('hidden');
    seccionLogin.classList.remove('hidden');
    formAutenticacion.reset();
    errorLoginMsg.classList.add('hidden');
    mostrarNotificacion('Sesión cerrada correctamente.');
}

// ============================================================================
// MATRIZ DE CONTROL DE ACCESO (ACL)
// ============================================================================
async function cargarMatrizAcl() {
    try {
        const res = await fetch('/api/acl/matriz', {
            headers: { 'Authorization': `Bearer ${sesionActiva.token}` }
        });

        const json = await res.json();
        if (!res.ok || !json.ok) {
            throw new Error(json.error || 'Error al obtener la matriz ACL.');
        }

        matrizData = json.data;

        // Poblar selector de módulos
        filtroModulo.innerHTML = '<option value="TODOS">Todos los Módulos</option>';
        Object.keys(matrizData.modulos).forEach(mod => {
            const opt = document.createElement('option');
            opt.value = mod;
            opt.innerText = `Módulo: ${mod}`;
            filtroModulo.appendChild(opt);
        });

        renderizarMatrizAcl(matrizData, filtroModulo.value);
    } catch (err) {
        mostrarNotificacion(`Error: ${err.message}`, true);
    }
}

function renderizarMatrizAcl(data, moduloSeleccionado = 'TODOS') {
    let permisosAMostrar = data.permisos;
    if (moduloSeleccionado !== 'TODOS') {
        permisosAMostrar = permisosAMostrar.filter(p => p.modulo === moduloSeleccionado);
    }

    // 1. Encabezados de tabla
    filaEncabezadosAcl.innerHTML = '<th class="th-fixed">Rol del Sistema</th>';
    permisosAMostrar.forEach(p => {
        const th = document.createElement('th');
        th.title = `${p.nombre}: ${p.descripcion}`;
        th.innerHTML = `<div>${p.nombre}</div><small style="color:#94A3B8; font-weight:normal;">${p.clave_permiso}</small>`;
        filaEncabezadosAcl.appendChild(th);
    });

    // 2. Filas de Roles
    cuerpoMatrizAcl.innerHTML = '';
    data.filas.forEach(fila => {
        const tr = document.createElement('tr');

        // Celda del Rol
        const tdRol = document.createElement('td');
        tdRol.className = 'td-fixed';
        tdRol.innerHTML = `
            <div><strong>${fila.nombre_rol}</strong></div>
            <small style="color:#64748B;">${fila.descripcion}</small>
        `;
        tr.appendChild(tdRol);

        // Celdas de Switches
        permisosAMostrar.forEach(p => {
            const td = document.createElement('td');
            const celdaInfo = fila.permisos[p.clave_permiso] || { estado: false };
            const isProtected = (fila.id_rol === 1 && p.id_permiso === 1);

            td.innerHTML = `
                <label class="switch-box" title="${isProtected ? 'Permiso de administración del sistema protegido' : 'Alternar permiso'}">
                    <input 
                        type="checkbox" 
                        class="toggle-switch-acl" 
                        data-rol="${fila.id_rol}" 
                        data-permiso="${p.id_permiso}" 
                        data-rolnombre="${fila.nombre_rol}"
                        data-permnombre="${p.clave_permiso}"
                        ${celdaInfo.estado ? 'checked' : ''}
                        ${isProtected ? 'disabled' : ''}
                    >
                    <span class="slider-toggle"></span>
                </label>
            `;
            tr.appendChild(td);
        });

        cuerpoMatrizAcl.appendChild(tr);
    });

    // Asignar eventos de click a los switches
    document.querySelectorAll('.toggle-switch-acl').forEach(chk => {
        chk.addEventListener('change', async () => {
            const idRol = chk.dataset.rol;
            const idPermiso = chk.dataset.permiso;
            const rolNombre = chk.dataset.rolnombre;
            const permNombre = chk.dataset.permnombre;

            try {
                const response = await fetch('/api/acl/toggle', {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${sesionActiva.token}`
                    },
                    body: JSON.stringify({ id_rol: idRol, id_permiso: idPermiso })
                });

                const resJson = await response.json();
                if (!response.ok || !resJson.ok) {
                    chk.checked = !chk.checked; // Revertir
                    throw new Error(resJson.error || 'No se pudo actualizar el permiso.');
                }

                const estadoFinal = resJson.data.nuevo_estado;
                mostrarNotificacion(`Permiso '${permNombre}' para '${rolNombre}': ${estadoFinal ? 'ACTIVADO' : 'REVOCADO'}.`);
            } catch (err) {
                mostrarNotificacion(err.message, true);
            }
        });
    });
}

// ============================================================================
// DIRECTORIO DE SERVIDORES PÚBLICOS
// ============================================================================
async function cargarDirectorioServidores() {
    try {
        const res = await fetch('/api/acl/matriz', {
            headers: { 'Authorization': `Bearer ${sesionActiva.token}` }
        });
        const json = await res.json();
        if (!res.ok || !json.ok) return;

        // Consultar usuarios desde el endpoint de auditoría/directorio
        cuerpoTablaServidores.innerHTML = `
            <tr>
                <td><code>superadmin</code></td>
                <td>Aldo Marcos Yanasupo Esquivel</td>
                <td><span class="tag-role">SUPERADMIN</span></td>
                <td>Oficina de Tecnologías de la Información</td>
                <td>Administrador de Seguridad</td>
                <td><strong style="color:var(--status-active);">ACTIVO</strong></td>
            </tr>
            <tr>
                <td><code>ADM-2026-01</code></td>
                <td>Juan Pérez Flores</td>
                <td><span class="tag-role">ADMIN_MUNICIPAL</span></td>
                <td>Subgerencia de Comercio y Mercados</td>
                <td>Especialista en Catastro Comercial</td>
                <td><strong style="color:var(--status-active);">ACTIVO</strong></td>
            </tr>
            <tr>
                <td><code>FIS-2026-05</code></td>
                <td>María Quispe Alanya</td>
                <td><span class="tag-role">FISCALIZADOR</span></td>
                <td>Subgerencia de Serenazgo y Fiscalización</td>
                <td>Inspector de Campo - Policía Municipal</td>
                <td><strong style="color:var(--status-active);">ACTIVO</strong></td>
            </tr>
        `;
    } catch (err) {
        console.error('Error cargando servidores:', err);
    }
}

async function registrarNuevoServidor(e) {
    e.preventDefault();

    const nombres = document.getElementById('alta-nombres').value;
    const apellidos = document.getElementById('alta-apellidos').value;
    const idRol = document.getElementById('alta-rol').value;
    const area = document.getElementById('alta-area').value;
    const cargo = document.getElementById('alta-cargo').value;
    const password = document.getElementById('alta-pass').value;

    try {
        const respuesta = await fetch('/api/usuarios/funcionarios', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${sesionActiva.token}`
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

        const json = await respuesta.json();
        if (!respuesta.ok || !json.ok) {
            throw new Error(json.error || 'Error al registrar funcionario.');
        }

        mostrarNotificacion(`Servidor registrado con código: ${json.data.codigo_institucional}`);
        boxAltaFuncionario.classList.add('hidden');
        formAltaFuncionario.reset();
        document.getElementById('alta-pass').value = 'Muni2026#';

        // Anexar fila a la tabla
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><code>${json.data.codigo_institucional}</code></td>
            <td>${json.data.nombres} ${json.data.apellidos}</td>
            <td><span class="tag-role">${json.data.rol}</span></td>
            <td>${json.data.area_municipal}</td>
            <td>${json.data.cargo}</td>
            <td><strong style="color:var(--status-active);">ACTIVO</strong></td>
        `;
        cuerpoTablaServidores.appendChild(tr);
    } catch (err) {
        mostrarNotificacion(err.message, true);
    }
}

// ============================================================================
// BITÁCORA DE AUDITORÍA
// ============================================================================
async function cargarBitacoraAuditoria() {
    try {
        const res = await fetch('/api/auditoria', {
            headers: { 'Authorization': `Bearer ${sesionActiva.token}` }
        });

        const json = await res.json();
        if (!res.ok || !json.ok) return;

        cuerpoTablaAuditoria.innerHTML = '';
        json.data.forEach(item => {
            const tr = document.createElement('tr');
            const fechaStr = new Date(item.fecha_hora).toLocaleTimeString('es-PE', {
                hour: '2-digit', minute: '2-digit', second: '2-digit'
            });

            tr.innerHTML = `
                <td>#${item.id_auditoria}</td>
                <td><small>${fechaStr}</small></td>
                <td><code>${item.usuario_responsable}</code></td>
                <td><strong>${item.accion}</strong></td>
                <td>${item.detalle}</td>
                <td><small>${item.ip_origen}</small></td>
            `;
            cuerpoTablaAuditoria.appendChild(tr);
        });
    } catch (err) {
        console.error('Error cargando auditoría:', err);
    }
}

// ============================================================================
// VISTA OPERATIVA (ADMIN MUNICIPAL, FISCALIZADOR, COMERCIANTE)
// ============================================================================
function renderizarVistaOperativa(usuario, permisos) {
    const rolBadge = document.getElementById('op-rol-badge');
    const titulo = document.getElementById('op-titulo');
    const desc = document.getElementById('op-desc');
    const listaPermisos = document.getElementById('op-permisos-lista');
    const sprintInfo = document.getElementById('op-sprint-info');

    rolBadge.innerText = usuario.rol;
    titulo.innerText = `Bienvenido(a), ${usuario.nombre_completo}`;

    if (usuario.funcionario) {
        desc.innerText = `Código: ${usuario.funcionario.codigo_institucional} | Área: ${usuario.funcionario.area_municipal} (${usuario.funcionario.cargo})`;
    } else {
        desc.innerText = `Identificador de Acceso: ${usuario.identificador} (${usuario.tipo_identificador})`;
    }

    listaPermisos.innerHTML = '';
    if (permisos && permisos.length > 0) {
        permisos.forEach(p => {
            const span = document.createElement('span');
            span.className = 'item-permiso-tag';
            span.innerText = `✓ ${p}`;
            listaPermisos.appendChild(span);
        });
    } else {
        listaPermisos.innerHTML = '<span style="color:var(--muni-gray);">Sin permisos activos asignados.</span>';
    }

    if (usuario.rol === 'ADMIN_MUNICIPAL') {
        sprintInfo.innerHTML = `Perfil enlazado con la Historia <strong>FSAH-5 (Catastro de Vías y Puestos 2x2m - Edson Huaman)</strong>.`;
    } else if (usuario.rol === 'COMERCIANTE') {
        sprintInfo.innerHTML = `Perfil ciudadano enlazado con las Historias <strong>FSAH-6 (Empadronamiento - Jhover Vasquez)</strong> y <strong>FSAH-7 (Reserva Concurrente - Erik Ayala)</strong>.`;
    } else if (usuario.rol === 'FISCALIZADOR') {
        sprintInfo.innerHTML = `Perfil enlazado con el módulo de inspección móvil y actas de infracción en vía pública.`;
    }
}

// ============================================================================
// TOAST NOTIFICACIONES
// ============================================================================
let timerToast = null;
function mostrarNotificacion(mensaje, esError = false) {
    if (timerToast) clearTimeout(timerToast);
    toastNotificacion.innerText = mensaje;
    toastNotificacion.style.backgroundColor = esError ? '#B91C1C' : '#0F172A';
    toastNotificacion.classList.remove('hidden');

    timerToast = setTimeout(() => {
        toastNotificacion.classList.add('hidden');
    }, 3200);
}
