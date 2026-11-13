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
const seccionRegistro = document.getElementById('seccion-registro');

const formAutenticacion = document.getElementById('form-autenticacion');
const inputIdentificador = document.getElementById('input-identificador');
const inputPassword = document.getElementById('input-password');
const errorLoginMsg = document.getElementById('error-login-msg');
const btnEntrar = document.getElementById('btn-entrar');
const identificadorBadge = document.getElementById('identificador-badge');
const inputIdentificadorHint = document.getElementById('input-identificador-hint');

// Referencias del Formulario de Empadronamiento (FSAH-15)
const btnIrARegistro = document.getElementById('btn-ir-a-registro');
const btnVolverLogin = document.getElementById('btn-volver-login');
const formRegistro = document.getElementById('form-registro-comerciante');
const regDni = document.getElementById('reg-dni');
const regDniBadge = document.getElementById('reg-dni-badge');
const regDniHint = document.getElementById('reg-dni-hint');
const btnVerificarDni = document.getElementById('btn-verificar-dni');
const regAlertaDniDuplicado = document.getElementById('reg-alerta-dni-duplicado');
const regAlertaDniTexto = document.getElementById('reg-alerta-dni-texto');
const regExitoBox = document.getElementById('reg-exito-box');
const regExitoMensaje = document.getElementById('reg-exito-mensaje');
const resumenDni = document.getElementById('resumen-dni');
const resumenNombre = document.getElementById('resumen-nombre');
const resumenGiro = document.getElementById('resumen-giro');
const resumenSisfoh = document.getElementById('resumen-sisfoh');
const btnExitoLogin = document.getElementById('btn-exito-login');
const regErrorGeneral = document.getElementById('reg-error-general');
const btnSubmitRegistro = document.getElementById('btn-submit-registro');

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

// Referencias DOM - Historia FSAH-5 (Catastro Municipal - Edson Huaman)
const boxCatastroAdmin = document.getElementById('box-catastro-admin');
const btnMostrarFormPuestosMasivos = document.getElementById('btn-mostrar-form-puestos-masivos');
const btnMostrarFormSector = document.getElementById('btn-mostrar-form-sector');
const btnRecargarCatastro = document.getElementById('btn-recargar-catastro');
const boxFormPuestosMasivos = document.getElementById('box-form-puestos-masivos');
const formGenerarPuestosMasivos = document.getElementById('form-generar-puestos-masivos');
const btnCancelarGeneracion = document.getElementById('btn-cancelar-generacion');
const genSector = document.getElementById('gen-sector');
const genPrefijo = document.getElementById('gen-prefijo');
const genCantidad = document.getElementById('gen-cantidad');
const boxFormSector = document.getElementById('box-form-sector');
const formCrearSector = document.getElementById('form-crear-sector');
const btnCancelarSector = document.getElementById('btn-cancelar-sector');
const secNombre = document.getElementById('sec-nombre');
const secVia = document.getElementById('sec-via');
const secGiro = document.getElementById('sec-giro');
const secPotencia = document.getElementById('sec-potencia');
const boxBloqueoSeguridad = document.getElementById('box-bloqueo-seguridad');
const formBloquearPuesto = document.getElementById('form-bloquear-puesto');
const bloqueoPuestoId = document.getElementById('bloqueo-puesto-id');
const bloqueoPuestoCodigo = document.getElementById('bloqueo-puesto-codigo');
const bloqueoMotivo = document.getElementById('bloqueo-motivo');
const btnCancelarBloqueo = document.getElementById('btn-cancelar-bloqueo');
const filtroCatastroSector = document.getElementById('filtro-catastro-sector');
const contenedorGrillaCatastroAdmin = document.getElementById('contenedor-grilla-catastro-admin');
const metricaTotalPuestos = document.getElementById('metrica-total-puestos');
const metricaDisponibles = document.getElementById('metrica-disponibles');
const metricaReservados = document.getElementById('metrica-reservados');
const metricaAutorizados = document.getElementById('metrica-autorizados');
const metricaBloqueados = document.getElementById('metrica-bloqueados');

// Referencias DOM - Historia FSAH-7 (Reserva Concurrente)
const boxReservaComerciante = document.getElementById('box-reserva-comerciante');
const alertaConcurrencia = document.getElementById('alerta-concurrencia');
const alertaAntiacaparamiento = document.getElementById('alerta-antiacaparamiento');
const bannerExitoReserva = document.getElementById('banner-exito-reserva');
const fechaVencimientoTexto = document.getElementById('fecha-vencimiento-texto');
const contador24hReloj = document.getElementById('contador-24h-reloj');
const selectPuestosFeria = document.getElementById('select-puestos-feria');
const btnConfirmarReserva = document.getElementById('btn-confirmar-reserva');
const contenedorGrillaPuestos = document.getElementById('contenedor-grilla-puestos');

let intervalReloj24h = null;
let puestoSeleccionadoId = null;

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

    // 8. Navegacion y Control del Formulario de Empadronamiento (FSAH-15)
    if (btnIrARegistro) {
        btnIrARegistro.addEventListener('click', () => {
            window.location.hash = 'registro';
            seccionLogin.classList.add('hidden');
            seccionRegistro.classList.remove('hidden');
            regAlertaDniDuplicado.classList.add('hidden');
            regExitoBox.classList.add('hidden');
            regErrorGeneral.classList.add('hidden');
            formRegistro.reset();
            regDniBadge.classList.add('hidden');
            regDniHint.innerText = 'Ingrese exactamente los 8 dígitos numéricos de su DNI.';
            regDniHint.style.color = '';
            regDni.focus();
        });
    }

    if (btnVolverLogin) {
        btnVolverLogin.addEventListener('click', () => {
            window.location.hash = 'login';
            seccionRegistro.classList.add('hidden');
            seccionLogin.classList.remove('hidden');
            errorLoginMsg.classList.add('hidden');
        });
    }

    if (btnExitoLogin) {
        btnExitoLogin.addEventListener('click', () => {
            window.location.hash = 'login';
            seccionRegistro.classList.add('hidden');
            seccionLogin.classList.remove('hidden');
            errorLoginMsg.classList.add('hidden');
            inputPassword.value = '';
            inputPassword.focus();
        });
    }

    // Soporte para enlace directo y navegacion por hash (#registro o #login)
    if (window.location.hash === '#registro' && btnIrARegistro) {
        btnIrARegistro.click();
    }
    window.addEventListener('hashchange', () => {
        if (window.location.hash === '#registro' && btnIrARegistro) {
            btnIrARegistro.click();
        } else if (window.location.hash === '#login' && btnVolverLogin) {
            btnVolverLogin.click();
        }
    });

    // Formateo y validacion de DNI en tiempo real
    if (regDni) {
        regDni.addEventListener('input', () => {
            let val = regDni.value.replace(/[^0-9]/g, '');
            if (val.length > 8) val = val.slice(0, 8);
            regDni.value = val;

            regAlertaDniDuplicado.classList.add('hidden');
            regErrorGeneral.classList.add('hidden');

            if (val.length === 8) {
                regDniBadge.className = 'badge-formato badge-dni-ok';
                regDniBadge.innerText = '8 dígitos';
                regDniBadge.classList.remove('hidden');
                regDniHint.innerText = 'Presione "Verificar" o complete el formulario para validar disponibilidad.';
                regDniHint.style.color = '';
            } else if (val.length > 0) {
                regDniBadge.className = 'badge-formato badge-dni-incompleto';
                regDniBadge.innerText = `${val.length}/8 dígitos`;
                regDniBadge.classList.remove('hidden');
                regDniHint.innerText = 'El DNI debe contener exactamente 8 dígitos numéricos.';
                regDniHint.style.color = '';
            } else {
                regDniBadge.classList.add('hidden');
                regDniHint.innerText = 'Ingrese exactamente los 8 dígitos numéricos de su DNI.';
                regDniHint.style.color = '';
            }
        });

        regDni.addEventListener('blur', () => {
            if (regDni.value.length === 8) {
                verificarDisponibilidadDni(regDni.value);
            }
        });
    }

    if (btnVerificarDni) {
        btnVerificarDni.addEventListener('click', () => {
            if (!regDni.value || regDni.value.length !== 8) {
                regDniHint.innerText = 'Ingrese un DNI de 8 dígitos para verificar.';
                regDniHint.style.color = '#B91C1C';
                regDni.focus();
                return;
            }
            verificarDisponibilidadDni(regDni.value);
        });
    }

    // Envio y Persistencia del Registro de Comerciantes
    if (formRegistro) {
        formRegistro.addEventListener('submit', async (e) => {
            e.preventDefault();
            regErrorGeneral.classList.add('hidden');
            regAlertaDniDuplicado.classList.add('hidden');

            const dni = regDni.value.trim();
            const nombres = document.getElementById('reg-nombres').value.trim();
            const apellidos = document.getElementById('reg-apellidos').value.trim();
            const telefono = document.getElementById('reg-telefono').value.trim();
            const direccion = document.getElementById('reg-direccion').value.trim();
            const giro_comercial = document.getElementById('reg-giro').value;
            const password = document.getElementById('reg-password').value;
            const password_confirm = document.getElementById('reg-password-confirm').value;

            // Validaciones previas en cliente
            if (dni.length !== 8 || !/^\d{8}$/.test(dni)) {
                regErrorGeneral.innerText = 'El DNI debe contener exactamente 8 dígitos numéricos.';
                regErrorGeneral.classList.remove('hidden');
                regDni.focus();
                return;
            }

            if (!nombres || !apellidos || !telefono || !direccion || !giro_comercial) {
                regErrorGeneral.innerText = 'Todos los campos marcados con asterisco (*) son obligatorios.';
                regErrorGeneral.classList.remove('hidden');
                return;
            }

            if (password.length < 15) {
                regErrorGeneral.innerText = 'La contraseña debe contener al menos 15 caracteres según la política municipal de seguridad.';
                regErrorGeneral.classList.remove('hidden');
                document.getElementById('reg-password').focus();
                return;
            }

            if (password !== password_confirm) {
                regErrorGeneral.innerText = 'Las contraseñas ingresadas no coinciden.';
                regErrorGeneral.classList.remove('hidden');
                document.getElementById('reg-password-confirm').focus();
                return;
            }

            btnSubmitRegistro.disabled = true;
            btnSubmitRegistro.innerText = 'Registrando en PostgreSQL...';

            try {
                const res = await fetch('/api/comerciantes/registro', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        dni,
                        nombres,
                        apellidos,
                        telefono,
                        direccion,
                        giro_comercial,
                        password
                    })
                });

                const data = await res.json();

                if (res.status === 201 && data.ok) {
                    formRegistro.reset();
                    regDniBadge.classList.add('hidden');
                    regAlertaDniDuplicado.classList.add('hidden');

                    resumenDni.innerText = data.data.dni;
                    resumenNombre.innerText = `${data.data.nombres} ${data.data.apellidos}`;
                    resumenGiro.innerText = data.data.giro_comercial;
                    resumenSisfoh.innerText = data.data.condicion_sisfoh || 'NO_EVALUADO';

                    regExitoBox.classList.remove('hidden');
                    mostrarNotificacion('Comerciante empadronado exitosamente.');

                    // Preconfigurar en el login
                    inputIdentificador.value = data.data.dni;
                    inputIdentificador.dispatchEvent(new Event('input'));
                } else if (res.status === 409) {
                    regAlertaDniDuplicado.classList.remove('hidden');
                    regAlertaDniTexto.innerText = data.error || 'El DNI ingresado ya cuenta con un registro activo en el sistema';
                    regAlertaDniDuplicado.scrollIntoView({ behavior: 'smooth', block: 'center' });
                } else {
                    regErrorGeneral.innerText = data.error || (data.detalles ? data.detalles.join(' ') : 'Error al registrar.');
                    regErrorGeneral.classList.remove('hidden');
                }
            } catch (err) {
                regErrorGeneral.innerText = 'Error de conexión con el servidor. Verifique si el servicio está activo.';
                regErrorGeneral.classList.remove('hidden');
            } finally {
                btnSubmitRegistro.disabled = false;
                btnSubmitRegistro.innerText = 'Completar Empadronamiento';
            }
        });
    }
});

async function verificarDisponibilidadDni(dni) {
    try {
        regDniHint.innerText = 'Consultando registro municipal...';
        regDniHint.style.color = 'var(--muni-secondary)';
        const res = await fetch(`/api/comerciantes/validar-dni/${dni}`);
        const data = await res.json();

        if (res.status === 200 && data.disponible) {
            regAlertaDniDuplicado.classList.add('hidden');
            regDniHint.innerText = 'DNI disponible para empadronamiento.';
            regDniHint.style.color = '#15803D';
            mostrarNotificacion('DNI disponible para registro.');
        } else {
            regAlertaDniDuplicado.classList.remove('hidden');
            regAlertaDniTexto.innerText = data.error || 'El DNI ingresado ya cuenta con un registro activo en el sistema';
            regDniHint.innerText = data.error || 'DNI no disponible.';
            regDniHint.style.color = '#B91C1C';
        }
    } catch (err) {
        regDniHint.innerText = 'No se pudo conectar con el servicio de validación.';
        regDniHint.style.color = '#B91C1C';
    }
}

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

    if (intervalReloj24h) clearInterval(intervalReloj24h);
    if (boxReservaComerciante) boxReservaComerciante.classList.add('hidden');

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
        if (boxReservaComerciante) boxReservaComerciante.classList.add('hidden');
        inicializarModuloCatastro();
    } else if (usuario.rol === 'COMERCIANTE') {
        sprintInfo.innerHTML = `Perfil ciudadano enlazado con las Historias <strong>FSAH-6 (Empadronamiento - Jhover Vasquez)</strong> y <strong>FSAH-7 (Reserva Concurrente - Erik Ayala)</strong>.`;
        if (boxCatastroAdmin) boxCatastroAdmin.classList.add('hidden');
        inicializarModuloReservas();
    } else if (usuario.rol === 'FISCALIZADOR') {
        sprintInfo.innerHTML = `Perfil enlazado con el módulo de inspección móvil y actas de infracción en vía pública.`;
        if (boxReservaComerciante) boxReservaComerciante.classList.add('hidden');
        if (boxCatastroAdmin) boxCatastroAdmin.classList.add('hidden');
    }
}

// ============================================================================
// HISTORIA FSAH-5: CATASTRO DE VÍAS, SECTORES Y PUESTOS (Edson Huaman)
// ============================================================================
let puestosCatastroCache = [];

async function inicializarModuloCatastro() {
    if (!boxCatastroAdmin) return;
    boxCatastroAdmin.classList.remove('hidden');

    // Botones de formularios
    if (btnMostrarFormPuestosMasivos) {
        btnMostrarFormPuestosMasivos.onclick = () => {
            boxFormPuestosMasivos.classList.toggle('hidden');
            boxFormSector.classList.add('hidden');
            boxBloqueoSeguridad.classList.add('hidden');
        };
    }

    if (btnCancelarGeneracion) {
        btnCancelarGeneracion.onclick = () => boxFormPuestosMasivos.classList.add('hidden');
    }

    if (btnMostrarFormSector) {
        btnMostrarFormSector.onclick = () => {
            boxFormSector.classList.toggle('hidden');
            boxFormPuestosMasivos.classList.add('hidden');
            boxBloqueoSeguridad.classList.add('hidden');
        };
    }

    if (btnCancelarSector) {
        btnCancelarSector.onclick = () => boxFormSector.classList.add('hidden');
    }

    if (btnCancelarBloqueo) {
        btnCancelarBloqueo.onclick = () => boxBloqueoSeguridad.classList.add('hidden');
    }

    if (btnRecargarCatastro) {
        btnRecargarCatastro.onclick = () => cargarCatastroCompleto();
    }

    if (filtroCatastroSector) {
        filtroCatastroSector.onchange = () => renderizarPlanoCatastro();
    }

    // Envío del formulario de Generación Masiva (Criterio 1 y 2)
    if (formGenerarPuestosMasivos) {
        formGenerarPuestosMasivos.onsubmit = async (e) => {
            e.preventDefault();
            try {
                const id_sector = genSector.value;
                const prefijo = genPrefijo.value.trim();
                const cantidad = parseInt(genCantidad.value, 10);

                const res = await fetch('/api/catastro/puestos/generar-masivo', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${sesionActiva.token}`
                    },
                    body: JSON.stringify({ id_sector, prefijo, cantidad, ancho_m: 2.00, largo_m: 2.00 })
                });

                const json = await res.json();
                if (!res.ok || !json.ok) {
                    throw new Error(json.error || 'Error al generar puestos.');
                }

                mostrarNotificacion(`✅ ${json.mensaje}`);
                boxFormPuestosMasivos.classList.add('hidden');
                formGenerarPuestosMasivos.reset();
                genCantidad.value = 40;
                genPrefijo.value = 'MC-ART';
                await cargarCatastroCompleto();
            } catch (err) {
                mostrarNotificacion(err.message, true);
            }
        };
    }

    // Envío del formulario de Delimitación de Sector
    if (formCrearSector) {
        formCrearSector.onsubmit = async (e) => {
            e.preventDefault();
            try {
                const nombre_sector = secNombre.value.trim();
                const id_via = secVia.value;
                const giro_comercial = secGiro.value;
                const limite_potencia_kw = parseFloat(secPotencia.value);

                const res = await fetch('/api/catastro/sectores', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${sesionActiva.token}`
                    },
                    body: JSON.stringify({
                        id_feria: 1,
                        id_via,
                        nombre_sector,
                        giro_comercial,
                        limite_potencia_kw
                    })
                });

                const json = await res.json();
                if (!res.ok || !json.ok) {
                    throw new Error(json.error || 'Error al crear sector.');
                }

                mostrarNotificacion(`✅ ${json.mensaje}`);
                boxFormSector.classList.add('hidden');
                formCrearSector.reset();
                secPotencia.value = '15.00';
                await cargarSectoresYVias();
            } catch (err) {
                mostrarNotificacion(err.message, true);
            }
        };
    }

    // Envío del formulario de Bloqueo por Seguridad (Criterio 3)
    if (formBloquearPuesto) {
        formBloquearPuesto.onsubmit = async (e) => {
            e.preventDefault();
            const idPuesto = bloqueoPuestoId.value;
            const motivo = bloqueoMotivo.value.trim();

            try {
                const res = await fetch(`/api/catastro/puestos/${idPuesto}/bloquear`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${sesionActiva.token}`
                    },
                    body: JSON.stringify({ motivo })
                });

                const json = await res.json();
                if (!res.ok || !json.ok) {
                    throw new Error(json.error || 'Error al bloquear puesto.');
                }

                mostrarNotificacion(`⛔ ${json.mensaje}`);
                boxBloqueoSeguridad.classList.add('hidden');
                formBloquearPuesto.reset();
                await cargarCatastroCompleto();
            } catch (err) {
                mostrarNotificacion(err.message, true);
            }
        };
    }

    await cargarSectoresYVias();
    await cargarCatastroCompleto();
}

async function cargarSectoresYVias() {
    try {
        const [resSec, resVias] = await Promise.all([
            fetch('/api/catastro/sectores'),
            fetch('/api/catastro/vias')
        ]);

        const jsonSec = await resSec.json();
        const jsonVias = await resVias.json();

        // 1. Llenar combo de sectores para generación
        if (genSector && jsonSec.ok && jsonSec.data) {
            genSector.innerHTML = '';
            jsonSec.data.forEach(s => {
                const opt = document.createElement('option');
                opt.value = s.id_sector;
                opt.innerText = `${s.nombre_sector} (${s.giro_comercial}) - Tope: ${s.limite_potencia_kw} kW`;
                genSector.appendChild(opt);
            });
        }

        // 2. Llenar filtro de sectores del plano
        if (filtroCatastroSector && jsonSec.ok && jsonSec.data) {
            filtroCatastroSector.innerHTML = '<option value="TODOS">Todos los Sectores</option>';
            jsonSec.data.forEach(s => {
                const opt = document.createElement('option');
                opt.value = s.id_sector;
                opt.innerText = s.nombre_sector;
                filtroCatastroSector.appendChild(opt);
            });
        }

        // 3. Llenar combo de vías
        if (secVia && jsonVias.ok && jsonVias.data) {
            secVia.innerHTML = '';
            jsonVias.data.forEach(v => {
                const opt = document.createElement('option');
                opt.value = v.id_via;
                opt.innerText = `${v.nombre_via} (${v.tipo_via}) - Evacuación: ${v.ancho_evacuacion_libre_m} m`;
                secVia.appendChild(opt);
            });
        }
    } catch (err) {
        console.error('Error cargando sectores y vías:', err);
    }
}

async function cargarCatastroCompleto() {
    try {
        const res = await fetch('/api/catastro/puestos');
        const json = await res.json();
        if (!json.ok || !json.data) return;

        puestosCatastroCache = json.data;
        actualizarMetricasCatastro(puestosCatastroCache);
        renderizarPlanoCatastro();
    } catch (err) {
        console.error('Error cargando catastro:', err);
    }
}

function actualizarMetricasCatastro(puestos) {
    const total = puestos.length;
    const disponibles = puestos.filter(p => p.estado === 'DISPONIBLE').length;
    const reservados = puestos.filter(p => p.estado === 'RESERVADO').length;
    const autorizados = puestos.filter(p => p.estado === 'AUTORIZADO').length;
    const bloqueados = puestos.filter(p => p.estado === 'BLOQUEADO').length;

    if (metricaTotalPuestos) metricaTotalPuestos.innerText = total;
    if (metricaDisponibles) metricaDisponibles.innerText = disponibles;
    if (metricaReservados) metricaReservados.innerText = reservados;
    if (metricaAutorizados) metricaAutorizados.innerText = autorizados;
    if (metricaBloqueados) metricaBloqueados.innerText = bloqueados;
}

function renderizarPlanoCatastro() {
    if (!contenedorGrillaCatastroAdmin) return;
    contenedorGrillaCatastroAdmin.innerHTML = '';

    const sectorSeleccionado = filtroCatastroSector ? filtroCatastroSector.value : 'TODOS';
    let filtrados = puestosCatastroCache;

    if (sectorSeleccionado !== 'TODOS') {
        filtrados = filtrados.filter(p => p.id_sector === parseInt(sectorSeleccionado, 10));
    }

    if (filtrados.length === 0) {
        contenedorGrillaCatastroAdmin.innerHTML = '<p style="color:var(--muni-gray); font-size:0.85rem; grid-column:1/-1;">No hay puestos registrados en este sector.</p>';
        return;
    }

    filtrados.forEach(p => {
        const card = document.createElement('div');
        let estadoClase = 'badge-disponible';
        let cardClase = '';

        if (p.estado === 'RESERVADO') {
            estadoClase = 'badge-reservado';
            cardClase = 'puesto-reservado';
        } else if (p.estado === 'AUTORIZADO') {
            estadoClase = 'badge-autorizado';
            cardClase = 'puesto-autorizado';
        } else if (p.estado === 'BLOQUEADO') {
            estadoClase = 'badge-bloqueado';
            cardClase = 'puesto-bloqueado';
        }

        card.className = `puesto-card ${cardClase}`;
        card.innerHTML = `
            <div class="puesto-card-header">${p.codigo_puesto}</div>
            <div class="puesto-card-dim">${p.ancho_m} m × ${p.largo_m} m (${p.area_m2} m²)</div>
            <span class="puesto-badge-estado ${estadoClase}">${p.estado}</span>
            ${p.motivo_bloqueo ? `<small style="display:block;margin-top:6px;color:#475569;font-size:0.7rem;line-height:1.2;">⚠️ ${p.motivo_bloqueo}</small>` : ''}
            <div style="margin-top:8px;">
                ${p.estado === 'DISPONIBLE' ? `
                    <button type="button" class="btn-catastro-puesto-block" onclick="abrirModalBloqueo(${p.id_puesto}, '${p.codigo_puesto}')">
                        ⛔ Bloquear Seguridad
                    </button>
                ` : p.estado === 'BLOQUEADO' ? `
                    <button type="button" class="btn-catastro-puesto-unblock" onclick="desbloquearPuestoAdmin(${p.id_puesto})">
                        ✓ Desbloquear
                    </button>
                ` : ''}
            </div>
        `;
        contenedorGrillaCatastroAdmin.appendChild(card);
    });
}

window.abrirModalBloqueo = function(idPuesto, codigoPuesto) {
    if (!boxBloqueoSeguridad) return;
    bloqueoPuestoId.value = idPuesto;
    bloqueoPuestoCodigo.value = codigoPuesto;
    bloqueoMotivo.value = 'Hidrante de bomberos CENEPRED (Toma N° 2)';
    boxBloqueoSeguridad.classList.remove('hidden');
    boxFormPuestosMasivos.classList.add('hidden');
    boxFormSector.classList.add('hidden');
    boxBloqueoSeguridad.scrollIntoView({ behavior: 'smooth' });
};

window.desbloquearPuestoAdmin = async function(idPuesto) {
    if (!confirm('¿Confirma que desea desbloquear este puesto y dejarlo disponible?')) return;
    try {
        const res = await fetch(`/api/catastro/puestos/${idPuesto}/desbloquear`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${sesionActiva.token}`
            }
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
            throw new Error(json.error || 'Error al desbloquear puesto.');
        }
        mostrarNotificacion(`✓ ${json.mensaje}`);
        await cargarCatastroCompleto();
    } catch (err) {
        mostrarNotificacion(err.message, true);
    }
};
async function inicializarModuloReservas() {
    if (!boxReservaComerciante) return;
    boxReservaComerciante.classList.remove('hidden');

    // Ocultar alertas previas
    alertaConcurrencia.classList.add('hidden');
    alertaAntiacaparamiento.classList.add('hidden');
    bannerExitoReserva.classList.add('hidden');

    await cargarPuestosFeria();

    // Event listener en el selector de puestos
    selectPuestosFeria.onchange = (e) => {
        puestoSeleccionadoId = e.target.value ? parseInt(e.target.value, 10) : null;
        resaltarTarjetaPuesto(puestoSeleccionadoId);
    };

    // Event listener en el botón formal de confirmación
    btnConfirmarReserva.onclick = confirmarReservaPuesto;
}

async function cargarPuestosFeria() {
    try {
        const res = await fetch('/api/puestos');
        const json = await res.json();
        if (!json.ok || !json.data) return;

        const puestos = json.data;

        // 1. Poblar el selector desplegable
        selectPuestosFeria.innerHTML = '<option value="">-- Seleccionar Puesto --</option>';
        puestos.forEach(p => {
            const opt = document.createElement('option');
            opt.value = p.id_puesto;
            opt.disabled = p.estado !== 'DISPONIBLE';
            opt.innerText = `${p.codigo_puesto} (2.00m x 2.00m) - [${p.estado}]`;
            selectPuestosFeria.appendChild(opt);
        });

        // 2. Renderizar grilla interactiva de puestos
        contenedorGrillaPuestos.innerHTML = '';
        puestos.forEach(p => {
            const card = document.createElement('div');
            let estadoClase = 'badge-disponible';
            let cardClase = '';

            if (p.estado === 'RESERVADO') {
                estadoClase = 'badge-reservado';
                cardClase = 'puesto-reservado';
            } else if (p.estado === 'BLOQUEADO') {
                estadoClase = 'badge-bloqueado';
                cardClase = 'puesto-bloqueado';
            }

            card.className = `puesto-card ${cardClase}`;
            card.dataset.idPuesto = p.id_puesto;

            card.innerHTML = `
                <div class="puesto-card-header">${p.codigo_puesto}</div>
                <div class="puesto-card-dim">${p.ancho_m} m × ${p.largo_m} m (${p.area_m2} m²)</div>
                <span class="puesto-badge-estado ${estadoClase}">${p.estado}</span>
                ${p.motivo_bloqueo ? `<small style="display:block;margin-top:4px;color:#B91C1C;font-size:0.68rem;">${p.motivo_bloqueo}</small>` : ''}
            `;

            if (p.estado === 'DISPONIBLE') {
                card.onclick = () => {
                    puestoSeleccionadoId = p.id_puesto;
                    selectPuestosFeria.value = p.id_puesto;
                    resaltarTarjetaPuesto(p.id_puesto);
                };
            }

            contenedorGrillaPuestos.appendChild(card);
        });

        if (puestoSeleccionadoId) {
            resaltarTarjetaPuesto(puestoSeleccionadoId);
        }
    } catch (err) {
        console.error('Error al cargar catálogo de puestos:', err);
    }
}

function resaltarTarjetaPuesto(idPuesto) {
    const cards = contenedorGrillaPuestos.querySelectorAll('.puesto-card');
    cards.forEach(c => {
        if (parseInt(c.dataset.idPuesto, 10) === idPuesto) {
            c.classList.add('selected');
        } else {
            c.classList.remove('selected');
        }
    });
}

async function confirmarReservaPuesto() {
    if (!puestoSeleccionadoId) {
        mostrarNotificacion('Por favor, seleccione un puesto disponible antes de confirmar.', true);
        return;
    }

    // Ocultar alertas previas antes de enviar
    alertaConcurrencia.classList.add('hidden');
    alertaAntiacaparamiento.classList.add('hidden');

    btnConfirmarReserva.disabled = true;
    btnConfirmarReserva.innerText = 'Procesando Transacción Segura...';

    try {
        const res = await fetch('/api/reservas', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${sesionActiva.token}`
            },
            body: JSON.stringify({
                id_puesto: puestoSeleccionadoId
            })
        });

        const data = await res.json();

        if (res.status === 201) {
            // Éxito: Ocultar alertas y desplegar banner institucional verde con temporizador
            alertaConcurrencia.classList.add('hidden');
            alertaAntiacaparamiento.classList.add('hidden');

            const fechaFin = new Date(data.fecha_vencimiento_24h || (Date.now() + 24 * 60 * 60 * 1000));
            fechaVencimientoTexto.innerText = fechaFin.toLocaleString('es-PE', {
                dateStyle: 'short',
                timeStyle: 'medium'
            });

            bannerExitoReserva.classList.remove('hidden');
            iniciarTemporizador24h(fechaFin);

            mostrarNotificacion('✅ Reserva confirmada exitosamente por 24 horas.');
            await cargarPuestosFeria();
        } else if (res.status === 409) {
            // Conflicto de Concurrencia (Notificación roja destacada)
            bannerExitoReserva.classList.add('hidden');
            alertaAntiacaparamiento.classList.add('hidden');
            alertaConcurrencia.classList.remove('hidden');

            mostrarNotificacion('⚠️ Conflicto de Concurrencia: Puesto tomado por otro comerciante.', true);
            await cargarPuestosFeria();
        } else if (res.status === 400 && data.codigo === 'LIMITE_PUESTO_EXCEDIDO') {
            // Regla Anti-Acaparamiento (Notificación de advertencia)
            bannerExitoReserva.classList.add('hidden');
            alertaConcurrencia.classList.add('hidden');
            alertaAntiacaparamiento.classList.remove('hidden');

            mostrarNotificacion('⛔ Regla Anti-Acaparamiento: Límite de 1 puesto por ciudadano.', true);
        } else {
            mostrarNotificacion(data.error || 'Ocurrió un error al procesar la reserva.', true);
        }
    } catch (err) {
        mostrarNotificacion(`Error de conexión: ${err.message}`, true);
    } finally {
        btnConfirmarReserva.disabled = false;
        btnConfirmarReserva.innerText = 'Confirmar Reserva de Puesto';
    }
}

function iniciarTemporizador24h(fechaFin) {
    if (intervalReloj24h) clearInterval(intervalReloj24h);

    const actualizarReloj = () => {
        const ahora = Date.now();
        const diff = fechaFin.getTime() - ahora;

        if (diff <= 0) {
            contador24hReloj.innerText = '00:00:00 (PLAZO EXPIRADO)';
            clearInterval(intervalReloj24h);
            return;
        }

        const horas = Math.floor(diff / (1000 * 60 * 60));
        const minutos = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const segundos = Math.floor((diff % (1000 * 60)) / 1000);

        const pad = (n) => String(n).padStart(2, '0');
        contador24hReloj.innerText = `${pad(horas)}:${pad(minutos)}:${pad(segundos)}`;
    };

    actualizarReloj();
    intervalReloj24h = setInterval(actualizarReloj, 1000);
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
