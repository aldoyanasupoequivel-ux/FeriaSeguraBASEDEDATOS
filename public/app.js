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

    // 3. Evento Logout (con confirmación para cualquier usuario)
    btnCerrarSesion.addEventListener('click', confirmarCerrarSesion);

    // 4. Navegación de pestañas en panel Superadmin (AdminLTE 4)
    window.cambiarTabSuperadmin = function (targetId) {
        document.querySelectorAll('.lte-nav-link').forEach(t => {
            if (t.dataset.tab === targetId) t.classList.add('active');
            else t.classList.remove('active');
        });
        document.querySelectorAll('#seccion-superadmin .tab-pane').forEach(p => p.classList.add('hidden'));

        const targetPane = document.getElementById(targetId);
        if (targetPane) {
            targetPane.classList.remove('hidden');
        }

        // Si había un módulo operativo embebido, ocultarlo limpiamente sin perder el sidebar
        const embedPane = document.getElementById('tab-operativo-embed');
        if (embedPane && targetId !== 'tab-operativo-embed') {
            embedPane.classList.add('hidden');
            if (seccionOperativa) seccionOperativa.classList.add('hidden');
            document.body.classList.remove('role-fiscalizador-mode');
            if (typeof cerrarDrawerFiscalizador === 'function') cerrarDrawerFiscalizador();
            if (intervalReloj24h) clearInterval(intervalReloj24h);
            detenerEscanerFiscalizacion();
            ocultarResultadosFiscalizacion();
        }

        const breadcrumbTxt = document.getElementById('lte-breadcrumb-active');
        if (breadcrumbTxt) {
            if (targetId === 'tab-dashboard-kpi') breadcrumbTxt.innerText = 'Dashboard Ejecutivo';
            else if (targetId === 'tab-matriz-acl') breadcrumbTxt.innerText = 'Matriz de Acceso (ACL)';
            else if (targetId === 'tab-servidores') breadcrumbTxt.innerText = 'Directorio de Usuarios y Servidores';
            else if (targetId === 'tab-bitacora') breadcrumbTxt.innerText = 'Bitácora de Auditoría';
        }

        if (targetId === 'tab-dashboard-kpi') {
            cargarDashboardMetricasSuperadmin();
        } else if (targetId === 'tab-matriz-acl') {
            cargarMatrizAcl();
        } else if (targetId === 'tab-servidores') {
            cargarDirectorioServidores();
        } else if (targetId === 'tab-bitacora') {
            cargarBitacoraAuditoria();
        }
    };

    document.querySelectorAll('.lte-nav-link[data-tab]').forEach(tab => {
        tab.addEventListener('click', () => window.cambiarTabSuperadmin(tab.dataset.tab));
    });

    document.querySelectorAll('.tab-link').forEach(tab => {
        tab.addEventListener('click', () => window.cambiarTabSuperadmin(tab.dataset.tab));
    });

    document.querySelectorAll('[data-nav]').forEach(btn => {
        btn.addEventListener('click', () => window.cambiarTabSuperadmin(btn.dataset.nav));
    });

    // Conmutación de Módulos Operativos para SUPERADMIN (Acceso Total a Catastro, Reservas y Fiscalización)
    window.volverAPanelSuperadmin = function () {
        if (!sesionActiva || !sesionActiva.usuario || sesionActiva.usuario.rol !== 'SUPERADMIN') return;
        const mainContainer = document.getElementById('main-app-container');
        const headerGob = document.querySelector('.header-gob');
        const barraSa = document.getElementById('superadmin-barra-operativa');

        document.body.classList.remove('role-fiscalizador-mode');
        if (typeof cerrarDrawerFiscalizador === 'function') cerrarDrawerFiscalizador();
        if (intervalReloj24h) clearInterval(intervalReloj24h);
        detenerEscanerFiscalizacion();
        ocultarResultadosFiscalizacion();

        if (barraSa) barraSa.classList.add('hidden');
        seccionOperativa.classList.add('hidden');
        seccionSuperadmin.classList.remove('hidden');
        if (mainContainer) mainContainer.classList.add('full-bleed-mode');
        if (headerGob) headerGob.classList.add('header-full-bleed');

        window.cambiarTabSuperadmin('tab-dashboard-kpi');
    };

    window.abrirModuloOperativoSuperadmin = function (modulo) {
        if (!sesionActiva || !sesionActiva.usuario || sesionActiva.usuario.rol !== 'SUPERADMIN') return;
        const mainContainer = document.getElementById('main-app-container');
        const headerGob = document.querySelector('.header-gob');
        const barraSa = document.getElementById('superadmin-barra-operativa');
        const boxFiscOp = document.getElementById('box-fiscalizacion-movil');
        const embedPane = document.getElementById('tab-operativo-embed');
        const breadcrumbTxt = document.getElementById('lte-breadcrumb-active');

        // Cerrar drawer móvil si estaba abierto, manteniendo el panel Superadmin y su sidebar visibles
        seccionSuperadmin.classList.remove('lte-mobile-drawer-open');
        const backdrop = document.getElementById('lte-sidebar-backdrop');
        if (backdrop) backdrop.classList.add('hidden');

        seccionSuperadmin.classList.remove('hidden');
        if (mainContainer) mainContainer.classList.add('full-bleed-mode');
        if (headerGob) headerGob.classList.add('header-full-bleed');
        if (barraSa) barraSa.classList.add('hidden');

        // Marcar el módulo activo en la barra lateral izquierda
        document.querySelectorAll('.lte-nav-link').forEach(link => {
            link.classList.toggle('active', link.dataset.opModulo === modulo);
        });

        // Ocultar las pestañas de gobernanza y mostrar el contenedor embebido
        document.querySelectorAll('#seccion-superadmin .tab-pane').forEach(p => p.classList.add('hidden'));
        if (embedPane) {
            if (seccionOperativa && seccionOperativa.parentElement !== embedPane) {
                embedPane.appendChild(seccionOperativa);
            }
            embedPane.classList.remove('hidden');
        }
        if (seccionOperativa) seccionOperativa.classList.remove('hidden');

        if (breadcrumbTxt) {
            const nombresModulo = {
                CATASTRO: 'Catastro y Caja TUPA',
                RESERVAS: 'Reservas y Ficha QR',
                FISCALIZACION: 'Fiscalización y Actas',
                REPORTES: 'Reporte Consolidado'
            };
            breadcrumbTxt.innerText = nombresModulo[modulo] || 'Módulo Operativo';
        }

        // Aislar contenedores antes de activar el módulo elegido
        document.body.classList.remove('role-fiscalizador-mode');
        if (typeof cerrarDrawerFiscalizador === 'function') cerrarDrawerFiscalizador();
        if (intervalReloj24h) clearInterval(intervalReloj24h);
        if (boxCatastroAdmin) boxCatastroAdmin.classList.add('hidden');
        if (boxReservaComerciante) boxReservaComerciante.classList.add('hidden');
        if (boxFiscOp) boxFiscOp.classList.add('hidden');
        ocultarResultadosFiscalizacion();
        detenerEscanerFiscalizacion();

        if (modulo === 'CATASTRO' || modulo === 'REPORTES') {
            inicializarModuloCatastro(modulo === 'REPORTES' ? 'reportes' : 'ferias').then(() => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
            return;
        } else if (modulo === 'RESERVAS') {
            inicializarModuloReservas();
        } else if (modulo === 'FISCALIZACION') {
            if (boxFiscOp) boxFiscOp.classList.remove('hidden');
            inicializarModuloFiscalizacion(sesionActiva.usuario);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    document.querySelectorAll('.btn-sa-modulo-op').forEach(btn => {
        btn.addEventListener('click', () => {
            if (btn.dataset.opModulo) {
                window.abrirModuloOperativoSuperadmin(btn.dataset.opModulo);
            }
        });
    });

    const btnSaVolverGob = document.getElementById('btn-sa-volver-gobernanza');
    if (btnSaVolverGob) {
        btnSaVolverGob.addEventListener('click', () => window.volverAPanelSuperadmin());
    }

    // Colapsar / Expandir Sidebar AdminLTE (Desktop: mini-sidebar | Móvil: slide-over drawer)
    const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
    const sidebarBackdrop = document.getElementById('lte-sidebar-backdrop');
    const btnCerrarSidebarMovil = document.getElementById('btn-cerrar-sidebar-movil');

    function cerrarDrawerMovil() {
        seccionSuperadmin.classList.remove('lte-mobile-drawer-open');
        if (sidebarBackdrop) sidebarBackdrop.classList.add('hidden');
    }

    if (btnToggleSidebar) {
        btnToggleSidebar.addEventListener('click', () => {
            if (window.innerWidth <= 960) {
                const estaAbierto = seccionSuperadmin.classList.toggle('lte-mobile-drawer-open');
                if (sidebarBackdrop) sidebarBackdrop.classList.toggle('hidden', !estaAbierto);
            } else {
                seccionSuperadmin.classList.toggle('lte-sidebar-collapsed');
            }
        });
    }

    if (sidebarBackdrop) sidebarBackdrop.addEventListener('click', cerrarDrawerMovil);
    if (btnCerrarSidebarMovil) btnCerrarSidebarMovil.addEventListener('click', cerrarDrawerMovil);

    document.querySelectorAll('.lte-nav-link').forEach(link => {
        link.addEventListener('click', () => {
            if (window.innerWidth <= 960) cerrarDrawerMovil();
        });
    });

    // Modal Marco Legal (Términos y Condiciones Ley N° 27972)
    const modalLegal = document.getElementById('modal-terminos-legales');
    const btnCerrarModalLegal = document.getElementById('btn-cerrar-modal-legal');
    const btnEntendidoLegal = document.getElementById('btn-entendido-legal');

    document.querySelectorAll('.btn-abrir-terminos, .link-terminos-legales').forEach(el => {
        el.addEventListener('click', (e) => {
            e.preventDefault();
            if (modalLegal) modalLegal.classList.remove('hidden');
        });
    });

    if (btnCerrarModalLegal) {
        btnCerrarModalLegal.addEventListener('click', () => {
            if (modalLegal) modalLegal.classList.add('hidden');
        });
    }

    if (btnEntendidoLegal) {
        btnEntendidoLegal.addEventListener('click', () => {
            if (modalLegal) modalLegal.classList.add('hidden');
            const check = document.getElementById('reg-terminos-check');
            if (check) check.checked = true;
        });
    }

    // Controles de Bitácora de Auditoría (Búsqueda y Filtros en Tiempo Real)
    const inputBuscarAuditoria = document.getElementById('input-buscar-auditoria');
    const selectFiltroAuditoriaModulo = document.getElementById('select-filtro-auditoria-modulo');
    const btnRefrescarAuditoria = document.getElementById('btn-refrescar-auditoria');

    let timerBusquedaAuditoria = null;
    if (inputBuscarAuditoria) {
        inputBuscarAuditoria.addEventListener('input', () => {
            clearTimeout(timerBusquedaAuditoria);
            timerBusquedaAuditoria = setTimeout(() => {
                const mod = selectFiltroAuditoriaModulo ? selectFiltroAuditoriaModulo.value : 'TODOS';
                cargarBitacoraAuditoria(mod, inputBuscarAuditoria.value);
            }, 300);
        });
    }

    if (selectFiltroAuditoriaModulo) {
        selectFiltroAuditoriaModulo.addEventListener('change', () => {
            const busq = inputBuscarAuditoria ? inputBuscarAuditoria.value : '';
            cargarBitacoraAuditoria(selectFiltroAuditoriaModulo.value, busq);
        });
    }

    if (btnRefrescarAuditoria) {
        btnRefrescarAuditoria.addEventListener('click', () => {
            const mod = selectFiltroAuditoriaModulo ? selectFiltroAuditoriaModulo.value : 'TODOS';
            const busq = inputBuscarAuditoria ? inputBuscarAuditoria.value : '';
            cargarBitacoraAuditoria(mod, busq);
            mostrarNotificacion('Bitácora de auditoría actualizada.');
        });
    }

    // 5. Filtro de Módulo en Matriz ACL
    filtroModulo.addEventListener('change', () => {
        if (matrizData) {
            renderizarMatrizAcl(matrizData, filtroModulo.value);
        }
    });

    // 6. Botón sincronizar panel completo
    btnRecargarMatriz.addEventListener('click', async () => {
        await Promise.all([
            cargarDashboardMetricasSuperadmin(),
            cargarMatrizAcl(),
            cargarBitacoraAuditoria()
        ]);
        mostrarNotificacion('Datos del panel sincronizados correctamente.');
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
    const btnToggleLoginPass = document.getElementById('btn-toggle-login-pass');
    const iconEyeOpen = document.getElementById('icon-eye-open');
    const iconEyeClosed = document.getElementById('icon-eye-closed');

    if (btnToggleLoginPass && inputPassword) {
        btnToggleLoginPass.addEventListener('click', () => {
            const mostrar = inputPassword.type === 'password';
            inputPassword.type = mostrar ? 'text' : 'password';
            if (iconEyeOpen) iconEyeOpen.classList.toggle('hidden', mostrar);
            if (iconEyeClosed) iconEyeClosed.classList.toggle('hidden', !mostrar);
            inputPassword.focus();
        });
    }

    document.querySelectorAll('.fs-feature-card').forEach(card => {
        card.addEventListener('click', () => {
            const action = card.dataset.featureAction;
            if (action === 'registro' && btnIrARegistro) {
                btnIrARegistro.click();
            } else if (action === 'login' && inputIdentificador) {
                inputIdentificador.focus();
                mostrarNotificacion('Ingrese su DNI o Código Institucional para acceder a este servicio.');
            }
        });
    });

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

    // Solo letras y capitalización automática (Title Case) en Nombres y Apellidos de Empadronamiento
    const regNombresInput = document.getElementById('reg-nombres');
    const regApellidosInput = document.getElementById('reg-apellidos');

    function formatearNombrePropio(texto) {
        return texto
            .replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s]/g, '')
            .replace(/\s{2,}/g, ' ')
            .replace(/^\s+/, '')
            .replace(/(^|\s)([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)/g, (_, sep, palabra) => {
                return sep + palabra.charAt(0).toUpperCase() + palabra.slice(1).toLowerCase();
            });
    }

    [regNombresInput, regApellidosInput].forEach(input => {
        if (!input) return;
        input.addEventListener('input', () => {
            const pos = input.selectionStart;
            const limpio = formatearNombrePropio(input.value);
            if (input.value !== limpio) {
                input.value = limpio;
                if (typeof pos === 'number') {
                    const nuevaPos = Math.min(pos, limpio.length);
                    input.setSelectionRange(nuevaPos, nuevaPos);
                }
            }
            if (regErrorGeneral) regErrorGeneral.classList.add('hidden');
        });
        input.addEventListener('blur', () => {
            input.value = formatearNombrePropio(input.value).trim();
        });
    });

    const regTelefono = document.getElementById('reg-telefono');
    const regTelefonoHint = document.getElementById('reg-telefono-hint');
    if (regTelefono) {
        regTelefono.addEventListener('input', () => {
            const val = regTelefono.value.replace(/\D/g, '').slice(0, 9);
            regTelefono.value = val;
            if (regErrorGeneral) regErrorGeneral.classList.add('hidden');
            if (!regTelefonoHint) return;

            if (val.length === 0) {
                regTelefonoHint.innerText = 'Debe contener exactamente 9 dígitos y empezar con 9 (Perú).';
                regTelefonoHint.style.color = '';
            } else if (!val.startsWith('9')) {
                regTelefonoHint.innerText = 'El número de celular debe empezar con el dígito 9 (Perú).';
                regTelefonoHint.style.color = '#B91C1C';
            } else if (val.length < 9) {
                regTelefonoHint.innerText = `Faltan ${9 - val.length} dígito(s) (${val.length}/9).`;
                regTelefonoHint.style.color = '';
            } else {
                regTelefonoHint.innerText = 'Número de celular válido (9 dígitos).';
                regTelefonoHint.style.color = '#15803D';
            }
        });
    }

    // Mostrar / ocultar y comparación en vivo de contraseñas en Empadronamiento
    const regPasswordInput = document.getElementById('reg-password');
    const regPasswordConfirmInput = document.getElementById('reg-password-confirm');
    const regPasswordMatchHint = document.getElementById('reg-password-match-hint');

    document.querySelectorAll('.reg-eye-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const targetId = btn.dataset.togglePass;
            const input = targetId ? document.getElementById(targetId) : null;
            if (!input) return;
            const mostrar = input.type === 'password';
            input.type = mostrar ? 'text' : 'password';
            const iconOpen = btn.querySelector('.icon-eye-open');
            const iconClosed = btn.querySelector('.icon-eye-closed');
            if (iconOpen) iconOpen.classList.toggle('hidden', mostrar);
            if (iconClosed) iconClosed.classList.toggle('hidden', !mostrar);
        });
    });

    function actualizarComparacionPasswordRegistro() {
        if (!regPasswordInput || !regPasswordConfirmInput || !regPasswordMatchHint) return;
        const p1 = regPasswordInput.value;
        const p2 = regPasswordConfirmInput.value;

        if (!p2) {
            regPasswordMatchHint.classList.add('hidden');
            regPasswordMatchHint.innerText = '';
            regPasswordConfirmInput.style.borderColor = '';
            return;
        }

        regPasswordMatchHint.classList.remove('hidden');
        if (p1 === p2) {
            regPasswordMatchHint.innerText = 'Las contraseñas coinciden.';
            regPasswordMatchHint.style.color = '#15803D';
            regPasswordConfirmInput.style.borderColor = '#15803D';
        } else {
            regPasswordMatchHint.innerText = 'Las contraseñas no coinciden.';
            regPasswordMatchHint.style.color = '#B91C1C';
            regPasswordConfirmInput.style.borderColor = '#B91C1C';
        }
    }

    if (regPasswordInput && regPasswordConfirmInput) {
        regPasswordInput.addEventListener('input', actualizarComparacionPasswordRegistro);
        regPasswordConfirmInput.addEventListener('input', actualizarComparacionPasswordRegistro);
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

            const regexNombrePropio = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+(?:\s+[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)*$/;
            if (!regexNombrePropio.test(nombres) || !regexNombrePropio.test(apellidos)) {
                regErrorGeneral.innerText = 'Los nombres y apellidos solo deben contener letras y espacios.';
                regErrorGeneral.classList.remove('hidden');
                return;
            }

            if (!/^9\d{8}$/.test(telefono)) {
                regErrorGeneral.innerText = 'El número de celular debe tener exactamente 9 dígitos y empezar con 9 (Perú).';
                regErrorGeneral.classList.remove('hidden');
                if (regTelefono) regTelefono.focus();
                return;
            }

            if (password.length < 8) {
                regErrorGeneral.innerText = 'La contraseña debe contener al menos 8 caracteres según la política municipal de seguridad.';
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

            // Validación de Marco Legal (Ley N° 27972 y Ley N° 29733)
            const terminosCheck = document.getElementById('reg-terminos-check');
            if (terminosCheck && !terminosCheck.checked) {
                regErrorGeneral.innerText = 'Debe declarar bajo juramento y aceptar los Términos y Condiciones del Uso del Espacio Público Ferial conforme a Ley N° 27972 y Ley N° 29733.';
                regErrorGeneral.classList.remove('hidden');
                terminosCheck.focus();
                return;
            }

            btnSubmitRegistro.disabled = true;
            btnSubmitRegistro.innerText = 'Registrando en PostgreSQL...';

            try {
                const regCaptchaId = document.getElementById('reg-captcha-id')?.value || '';
                const regCaptchaCodigo = (document.getElementById('reg-captcha-input')?.value || '').trim();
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
                        password,
                        captcha_id: regCaptchaId,
                        captcha_codigo: regCaptchaCodigo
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

                    regExitoBox.classList.remove('hidden');
                    mostrarNotificacion('Comerciante empadronado exitosamente.');
                    if (typeof cargarCaptchaUI === 'function') cargarCaptchaUI('reg');

                    // Deslizar suavemente hacia arriba hasta la tarjeta de confirmación (cubre contenedor interno y ventana)
                    requestAnimationFrame(() => {
                        if (seccionRegistro && typeof seccionRegistro.scrollTo === 'function') {
                            seccionRegistro.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                        const regScrollWrap = regExitoBox.closest('.fs-registro-stage, .registro-container, .fs-registro-body');
                        if (regScrollWrap && typeof regScrollWrap.scrollTo === 'function') {
                            regScrollWrap.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                        regExitoBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    });

                    // Preconfigurar en el login
                    inputIdentificador.value = data.data.dni;
                    inputIdentificador.dispatchEvent(new Event('input'));
                } else if (res.status === 409) {
                    regAlertaDniDuplicado.classList.remove('hidden');
                    regAlertaDniTexto.innerText = data.error || 'El DNI ingresado ya cuenta con un registro activo en el sistema';
                    regAlertaDniDuplicado.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    if (typeof cargarCaptchaUI === 'function') cargarCaptchaUI('reg');
                } else {
                    regErrorGeneral.innerText = data.error || (data.detalles ? data.detalles.join(' ') : 'Error al registrar.');
                    regErrorGeneral.classList.remove('hidden');
                    if (typeof cargarCaptchaUI === 'function') cargarCaptchaUI('reg');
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
    const lblBtnEntrar = document.getElementById('btn-entrar-label');
    if (lblBtnEntrar) {
        lblBtnEntrar.innerText = 'Validando credenciales...';
    } else {
        btnEntrar.innerText = 'Validando credenciales...';
    }

    try {
        const loginCaptchaId = document.getElementById('login-captcha-id')?.value || '';
        const loginCaptchaCodigo = (document.getElementById('login-captcha-input')?.value || '').trim();
        const respuesta = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                identificador,
                password,
                captcha_id: loginCaptchaId,
                captcha_codigo: loginCaptchaCodigo
            })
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
        if (typeof cargarCaptchaUI === 'function') cargarCaptchaUI('login');
    } finally {
        btnEntrar.disabled = false;
        if (lblBtnEntrar) {
            lblBtnEntrar.innerText = 'Ingresar al Sistema';
        } else {
            btnEntrar.innerText = 'Ingresar al Sistema';
        }
    }
}

// ============================================================================
// CAPTCHA SVG INSTITUCIONAL (LOGIN Y EMPADRONAMIENTO — AUTO-REFRESCO ANTES DE EXPIRAR)
// ============================================================================
const captchaTimers = { login: null, reg: null };
const captchaTimestamps = { login: 0, reg: 0 };

async function cargarCaptchaUI(prefijo) {
    const img = document.getElementById(`${prefijo}-captcha-img`);
    const hiddenId = document.getElementById(`${prefijo}-captcha-id`);
    const input = document.getElementById(`${prefijo}-captcha-input`);
    if (!img || !hiddenId) return;

    if (captchaTimers[prefijo]) {
        clearTimeout(captchaTimers[prefijo]);
        captchaTimers[prefijo] = null;
    }

    try {
        const res = await fetch('/api/auth/captcha', { cache: 'no-store' });
        const json = await res.json();
        if (res.ok && json.ok && json.data) {
            img.src = json.data.svg_data_uri;
            hiddenId.value = json.data.captcha_id;
            captchaTimestamps[prefijo] = Date.now();
            if (input) input.value = '';

            // Auto-refrescar 10 segundos antes de que expire para que nunca muestre un código vencido
            const ttlSeg = Number(json.data.expira_en_segundos || 180);
            const refreshMs = Math.max(30000, (ttlSeg - 10) * 1000);
            captchaTimers[prefijo] = setTimeout(() => {
                // Solo refrescar si el usuario no está escribiendo activamente o si la pantalla de auth está visible
                const secLogin = document.getElementById('seccion-login');
                const secReg = document.getElementById('seccion-registro');
                const visible = (prefijo === 'login' && secLogin && !secLogin.classList.contains('hidden')) ||
                    (prefijo === 'reg' && secReg && !secReg.classList.contains('hidden'));
                if (visible) {
                    cargarCaptchaUI(prefijo);
                }
            }, refreshMs);
        }
    } catch (err) {
        console.error('Error cargando CAPTCHA:', err);
    }
}

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    const ahora = Date.now();
    if (captchaTimestamps.login && ahora - captchaTimestamps.login > 150000) {
        cargarCaptchaUI('login');
    }
    if (captchaTimestamps.reg && ahora - captchaTimestamps.reg > 150000) {
        cargarCaptchaUI('reg');
    }
});

document.addEventListener('DOMContentLoaded', () => {
    cargarCaptchaUI('login');
    cargarCaptchaUI('reg');

    const btnRefLogin = document.getElementById('btn-refresh-login-captcha');
    if (btnRefLogin) btnRefLogin.addEventListener('click', () => cargarCaptchaUI('login'));

    const btnRefReg = document.getElementById('btn-refresh-reg-captcha');
    if (btnRefReg) btnRefReg.addEventListener('click', () => cargarCaptchaUI('reg'));

    const btnIrReg = document.getElementById('btn-ir-a-registro');
    if (btnIrReg) btnIrReg.addEventListener('click', () => cargarCaptchaUI('reg'));

    const btnVolverLogin = document.getElementById('btn-volver-login');
    if (btnVolverLogin) btnVolverLogin.addEventListener('click', () => cargarCaptchaUI('login'));
});

function iniciarSesionEnUI(usuario, token, permisos) {
    sesionActiva = { usuario, token, permisos };
    document.body.classList.remove('auth-landing-mode');
    document.body.classList.toggle('role-fiscalizador-mode', usuario.rol === 'FISCALIZADOR');

    // Barra de sesión
    sessionUserName.innerText = usuario.nombre_completo;
    sessionUserRole.innerText = usuario.rol;
    sessionUserId.innerText = usuario.identificador;
    userSessionBar.classList.remove('hidden');

    // Ocultar login y registro
    seccionLogin.classList.add('hidden');
    if (seccionRegistro) seccionRegistro.classList.add('hidden');

    const mainContainer = document.getElementById('main-app-container');
    const headerGob = document.querySelector('.header-gob');

    const barraSa = document.getElementById('superadmin-barra-operativa');
    if (barraSa) barraSa.classList.add('hidden');

    if (usuario.rol === 'SUPERADMIN') {
        if (mainContainer) mainContainer.classList.add('full-bleed-mode');
        if (headerGob) headerGob.classList.add('header-full-bleed');
        seccionSuperadmin.classList.remove('hidden');
        seccionOperativa.classList.add('hidden');
        if (window.cambiarTabSuperadmin) {
            window.cambiarTabSuperadmin('tab-dashboard-kpi');
        } else {
            cargarMatrizAcl();
        }
    } else {
        if (mainContainer) mainContainer.classList.remove('full-bleed-mode');
        if (headerGob) headerGob.classList.remove('header-full-bleed');
        if (mainContainer && seccionOperativa && seccionOperativa.parentElement !== mainContainer) {
            mainContainer.appendChild(seccionOperativa);
        }
        seccionSuperadmin.classList.add('hidden');
        seccionOperativa.classList.remove('hidden');
        renderizarVistaOperativa(usuario, permisos);
    }
}

async function confirmarCerrarSesion() {
    const nombre = (sesionActiva && sesionActiva.usuario && sesionActiva.usuario.nombre_completo)
        ? sesionActiva.usuario.nombre_completo
        : 'su cuenta';
    const rol = (sesionActiva && sesionActiva.usuario && sesionActiva.usuario.rol)
        ? ` (${sesionActiva.usuario.rol})`
        : '';

    const confirmado = await solicitarConfirmacionUI({
        titulo: '¿Desea cerrar su sesión?',
        chip: 'SEGURIDAD DE SESIÓN · FERIASEGURA',
        mensaje: `Se cerrará la sesión de ${nombre}${rol} y volverá al portal de acceso institucional.`,
        textoConfirmar: 'Sí, Cerrar Sesión',
        textoCancelar: 'Cancelar',
        variante: 'logout'
    });
    if (confirmado) {
        cerrarSesion();
    }
}

function cerrarSesion() {
    sesionActiva = null;
    matrizData = null;
    localStorage.removeItem('fsah_auth_session');
    document.body.classList.remove('role-fiscalizador-mode');
    if (typeof cerrarDrawerFiscalizador === 'function') cerrarDrawerFiscalizador();

    const mainContainer = document.getElementById('main-app-container');
    const headerGob = document.querySelector('.header-gob');
    if (mainContainer) mainContainer.classList.remove('full-bleed-mode');
    if (headerGob) headerGob.classList.remove('header-full-bleed');

    if (intervalReloj24h) clearInterval(intervalReloj24h);
    if (boxCatastroAdmin) boxCatastroAdmin.classList.add('hidden');
    if (boxReservaComerciante) boxReservaComerciante.classList.add('hidden');
    const boxFiscLogout = document.getElementById('box-fiscalizacion-movil');
    if (boxFiscLogout) boxFiscLogout.classList.add('hidden');
    if (typeof cerrarModalPagoTupa === 'function') cerrarModalPagoTupa();
    if (typeof limpiarFotoVoucher === 'function') limpiarFotoVoucher();
    if (typeof limpiarFormularioActaInfraccion === 'function') limpiarFormularioActaInfraccion();
    const modalVisorAdmin = document.getElementById('modal-visor-voucher-admin');
    if (modalVisorAdmin) modalVisorAdmin.classList.add('hidden');
    const modalObsAdmin = document.getElementById('modal-observar-voucher-admin');
    if (modalObsAdmin) modalObsAdmin.classList.add('hidden');
    const barraSaLogout = document.getElementById('superadmin-barra-operativa');
    if (barraSaLogout) barraSaLogout.classList.add('hidden');
    ultimaObservacionNotificadaId = null;
    reservaActivaComercianteCache = null;
    ocultarResultadosFiscalizacion();
    detenerEscanerFiscalizacion();

    userSessionBar.classList.add('hidden');
    if (mainContainer && seccionOperativa && seccionOperativa.parentElement !== mainContainer) {
        mainContainer.appendChild(seccionOperativa);
    }
    seccionSuperadmin.classList.add('hidden');
    seccionOperativa.classList.add('hidden');
    if (typeof cargarCaptchaUI === 'function') cargarCaptchaUI('login');
    if (seccionRegistro) seccionRegistro.classList.add('hidden');
    document.body.classList.add('auth-landing-mode');
    seccionLogin.classList.remove('hidden');
    formAutenticacion.reset();
    if (inputPassword) inputPassword.type = 'password';
    const iconEyeOpen = document.getElementById('icon-eye-open');
    const iconEyeClosed = document.getElementById('icon-eye-closed');
    if (iconEyeOpen) iconEyeOpen.classList.remove('hidden');
    if (iconEyeClosed) iconEyeClosed.classList.add('hidden');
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
        matrizData.permisos = (matrizData.permisos || []).filter(p => p.clave_permiso !== 'CARGA_ELECTRICA_DECLARAR');

        // Poblar selector de módulos activos en la interfaz
        const modulosActivos = new Set(matrizData.permisos.map(p => p.modulo));
        filtroModulo.innerHTML = '<option value="TODOS">Todos los Módulos</option>';
        Object.keys(matrizData.modulos || {}).forEach(mod => {
            if (!modulosActivos.has(mod)) return;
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
// DIRECTORIO UNIFICADO DE USUARIOS Y SERVIDORES (BÚSQUEDA POR DNI / CÓDIGO / NOMBRE)
// ============================================================================
let cacheUsuariosDirectorioSa = [];
let buscadorUsuariosSaInicializado = false;

function configurarBuscadorDirectorioUsuariosSa() {
    if (buscadorUsuariosSaInicializado) return;
    buscadorUsuariosSaInicializado = true;

    const inputBuscar = document.getElementById('input-buscar-usuarios-sa');
    const selectRol = document.getElementById('select-filtro-rol-usuarios-sa');

    if (inputBuscar) {
        inputBuscar.addEventListener('input', () => renderizarTablaDirectorioUsuariosSa());
    }
    if (selectRol) {
        selectRol.addEventListener('change', () => renderizarTablaDirectorioUsuariosSa());
    }
}

function renderizarTablaDirectorioUsuariosSa() {
    if (!cuerpoTablaServidores) return;

    const inputBuscar = document.getElementById('input-buscar-usuarios-sa');
    const selectRol = document.getElementById('select-filtro-rol-usuarios-sa');
    const lblConteo = document.getElementById('lbl-conteo-usuarios-sa');

    const q = inputBuscar ? inputBuscar.value.trim().toLowerCase() : '';
    const rolFiltro = selectRol ? selectRol.value : 'TODOS';

    let filtrados = cacheUsuariosDirectorioSa;
    if (rolFiltro && rolFiltro !== 'TODOS') {
        filtrados = filtrados.filter(u => u.rol === rolFiltro);
    }
    if (q) {
        filtrados = filtrados.filter(u =>
            String(u.identificador || '').toLowerCase().includes(q) ||
            String(u.nombre_completo || '').toLowerCase().includes(q) ||
            String(u.area_o_giro || '').toLowerCase().includes(q) ||
            String(u.cargo_o_telefono || '').toLowerCase().includes(q) ||
            String(u.rol || '').toLowerCase().includes(q)
        );
    }

    if (lblConteo) {
        lblConteo.innerText = `${filtrados.length} ${filtrados.length === 1 ? 'usuario' : 'usuarios'}`;
    }

    if (filtrados.length === 0) {
        cuerpoTablaServidores.innerHTML = `
            <tr>
                <td colspan="7" style="text-align:center; padding:24px; color:var(--muni-gray);">
                    No se encontraron usuarios que coincidan con "${escaparHtmlSeguro(q || rolFiltro)}".
                </td>
            </tr>
        `;
        return;
    }

    const rolClase = (rol) => {
        if (rol === 'SUPERADMIN') return 'sa-rol-pill sa-rol-superadmin';
        if (rol === 'ADMIN_MUNICIPAL') return 'sa-rol-pill sa-rol-admin';
        if (rol === 'FISCALIZADOR') return 'sa-rol-pill sa-rol-fisc';
        return 'sa-rol-pill sa-rol-com';
    };

    cuerpoTablaServidores.innerHTML = '';
    filtrados.forEach(u => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><code>${escaparHtmlSeguro(u.identificador)}</code></td>
            <td><strong>${escaparHtmlSeguro(u.nombre_completo)}</strong></td>
            <td><span class="${rolClase(u.rol)}">${escaparHtmlSeguro(u.rol)}</span></td>
            <td>${escaparHtmlSeguro(u.area_o_giro)}</td>
            <td>${escaparHtmlSeguro(u.cargo_o_telefono)}</td>
            <td><strong style="color:${u.activo ? '#047857' : '#B91C1C'};">${u.activo ? 'ACTIVO' : 'INACTIVO'}</strong></td>
            <td style="text-align:right;">
                <button type="button" class="btn-sa-editar-usuario" data-uid="${u.id_usuario}" title="Editar datos de acceso, rol o contraseña">
                    <svg class="ui-icon" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                    Editar Acceso
                </button>
            </td>
        `;
        cuerpoTablaServidores.appendChild(tr);
    });

    cuerpoTablaServidores.querySelectorAll('.btn-sa-editar-usuario').forEach(btn => {
        btn.addEventListener('click', () => {
            const uid = Number(btn.getAttribute('data-uid'));
            const usuarioObj = cacheUsuariosDirectorioSa.find(x => x.id_usuario === uid);
            if (usuarioObj) abrirModalEditarUsuarioSa(usuarioObj);
        });
    });
}

let modalEditarUsuarioSaInicializado = false;

function inicializarModalEditarUsuarioSa() {
    if (modalEditarUsuarioSaInicializado) return;
    modalEditarUsuarioSaInicializado = true;

    const modal = document.getElementById('modal-editar-usuario-sa');
    const btnCerrar = document.getElementById('btn-cerrar-modal-editar-usuario-sa');
    const btnCancelar = document.getElementById('btn-cancelar-editar-usuario-sa');
    const form = document.getElementById('form-editar-usuario-sa');

    const cerrar = () => {
        if (modal) modal.classList.add('hidden');
    };

    if (btnCerrar) btnCerrar.addEventListener('click', cerrar);
    if (btnCancelar) btnCancelar.addEventListener('click', cerrar);
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) cerrar();
        });
    }

    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!sesionActiva || !sesionActiva.token) return;

            const idUsuario = Number(document.getElementById('sa-edit-id-usuario').value);
            const btnGuardar = document.getElementById('btn-guardar-editar-usuario-sa');
            const payload = {
                identificador: document.getElementById('sa-edit-identificador').value.trim(),
                id_rol: Number(document.getElementById('sa-edit-rol').value),
                nombres: document.getElementById('sa-edit-nombres').value.trim(),
                apellidos: document.getElementById('sa-edit-apellidos').value.trim(),
                area_o_giro: document.getElementById('sa-edit-area').value.trim(),
                cargo_o_telefono: document.getElementById('sa-edit-cargo').value.trim(),
                activo: document.getElementById('sa-edit-activo').value === 'true',
                nueva_password: document.getElementById('sa-edit-password').value.trim()
            };

            if (btnGuardar) btnGuardar.disabled = true;
            try {
                const res = await fetch(`/api/superadmin/usuarios/${idUsuario}`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${sesionActiva.token}`
                    },
                    body: JSON.stringify(payload)
                });
                const json = await res.json();
                if (!res.ok || !json.ok) {
                    throw new Error(json.error || 'No se pudieron guardar los cambios.');
                }

                mostrarNotificacion(json.mensaje || 'Datos de acceso actualizados correctamente.');
                cerrar();
                await cargarDirectorioServidores();
                cargarDashboardMetricasSuperadmin();
            } catch (err) {
                const msg = err.message || 'Error al actualizar el perfil.';
                if (msg.toLowerCase().includes('contraseña')) {
                    const errPass = document.getElementById('perfil-pass-error');
                    const inpPass = document.getElementById('perfil-pass-actual');
                    if (errPass) {
                        errPass.innerText = msg;
                        errPass.classList.remove('hidden');
                    }
                    if (inpPass) {
                        inpPass.classList.add('input-error-inline');
                        inpPass.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                } else {
                    mostrarNotificacion(msg, true);
                }
            } finally {
                if (btnGuardar) btnGuardar.disabled = false;
            }
        });
    }
}

function abrirModalEditarUsuarioSa(u) {
    inicializarModalEditarUsuarioSa();
    const modal = document.getElementById('modal-editar-usuario-sa');
    if (!modal) return;

    document.getElementById('sa-edit-id-usuario').value = u.id_usuario;
    document.getElementById('sa-edit-identificador').value = u.identificador || '';
    document.getElementById('sa-edit-rol').value = String(u.id_rol || 4);
    document.getElementById('sa-edit-nombres').value = u.nombres || '';
    document.getElementById('sa-edit-apellidos').value = u.apellidos || '';
    document.getElementById('sa-edit-area').value = u.area_o_giro || '';
    document.getElementById('sa-edit-cargo').value = u.cargo_o_telefono || '';
    document.getElementById('sa-edit-password').value = '';
    document.getElementById('sa-edit-activo').value = u.activo !== false ? 'true' : 'false';

    const esPropio = sesionActiva && sesionActiva.usuario && sesionActiva.usuario.id_usuario === u.id_usuario;
    document.getElementById('sa-edit-rol').disabled = Boolean(esPropio);
    document.getElementById('sa-edit-activo').disabled = Boolean(esPropio);

    const sub = document.getElementById('sa-edit-subtitulo');
    if (sub) {
        sub.innerText = `Cuenta #${u.id_usuario} (${u.identificador}) — ${u.nombre_completo}`;
    }
    modal.classList.remove('hidden');
}

async function cargarDirectorioServidores() {
    configurarBuscadorDirectorioUsuariosSa();
    if (!sesionActiva || !sesionActiva.token) return;
    try {
        const res = await fetch('/api/superadmin/usuarios', {
            headers: { 'Authorization': `Bearer ${sesionActiva.token}` }
        });
        const json = await res.json();
        if (!res.ok || !json.ok) return;

        cacheUsuariosDirectorioSa = Array.isArray(json.data) ? json.data : [];
        renderizarTablaDirectorioUsuariosSa();
    } catch (err) {
        console.error('Error cargando directorio de usuarios:', err);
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

    if (!password || password.length < 8) {
        mostrarNotificacion('La contraseña debe contener al menos 8 caracteres.', true);
        return;
    }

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

        // Recargar directorio unificado desde el servidor para mantener sincronizado el buscador
        await cargarDirectorioServidores();
    } catch (err) {
        mostrarNotificacion(err.message, true);
    }
}

// ============================================================================
// DASHBOARD EJECUTIVO ANALÍTICO (RELOJ SUIZO — GRÁFICOS SVG EN TIEMPO REAL)
// ============================================================================
function renderSparklineSvg(containerId, values, strokeColor, fillColor) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const pts = values && values.length >= 2 ? values : [2, 3, 2, 4, 3, 5, 4];
    const max = Math.max(...pts, 1);
    const min = Math.min(...pts, 0);
    const range = max - min || 1;
    const w = 180;
    const h = 34;
    const coords = pts.map((v, i) => {
        const x = (i / (pts.length - 1)) * w;
        const y = h - 4 - ((v - min) / range) * (h - 10);
        return [Number(x.toFixed(1)), Number(y.toFixed(1))];
    });
    const lineD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c[0]},${c[1]}`).join(' ');
    const areaD = `${lineD} L${w},${h} L0,${h} Z`;
    const gradId = `grad-${containerId}`;
    el.innerHTML = `
        <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" class="sa-spark-svg">
            <defs>
                <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="${fillColor}" stop-opacity="0.32"/>
                    <stop offset="100%" stop-color="${fillColor}" stop-opacity="0.02"/>
                </linearGradient>
            </defs>
            <path d="${areaD}" fill="url(#${gradId})"/>
            <path d="${lineD}" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
    `;
}

function renderActividadLineChartSvg(serie) {
    const el = document.getElementById('sa-chart-actividad');
    if (!el) return;
    const data = Array.isArray(serie) && serie.length === 7
        ? serie
        : ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(dia => ({ dia, reservas: 0, registros: 0, operaciones: 0 }));

    const maxVal = Math.max(
        5,
        ...data.map(d => Math.max(d.reservas || 0, d.registros || 0, d.operaciones || 0))
    );
    const yMax = Math.ceil(maxVal / 5) * 5;

    const w = 380;
    const h = 178;
    const padL = 28;
    const padR = 12;
    const padT = 12;
    const padB = 24;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const getX = (i) => padL + (i / (data.length - 1)) * plotW;
    const getY = (v) => padT + plotH - ((v || 0) / yMax) * plotH;

    const buildSeries = (key, color, gradId) => {
        const pts = data.map((d, i) => [Number(getX(i).toFixed(1)), Number(getY(d[key]).toFixed(1)), d[key] || 0, d.dia]);
        const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0]},${p[1]}`).join(' ');
        const areaD = `${lineD} L${pts[pts.length - 1][0]},${padT + plotH} L${pts[0][0]},${padT + plotH} Z`;
        const circles = pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="#fff" stroke="${color}" stroke-width="2"><title>${p[3]}: ${p[2]}</title></circle>`).join('');
        return `
            <path d="${areaD}" fill="url(#${gradId})"/>
            <path d="${lineD}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
            ${circles}
        `;
    };

    const gridSteps = 5;
    let gridHtml = '';
    for (let i = 0; i <= gridSteps; i++) {
        const val = Math.round((yMax / gridSteps) * i);
        const y = getY(val).toFixed(1);
        gridHtml += `
            <line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="#E2E8F0" stroke-width="1"/>
            <text x="${padL - 6}" y="${Number(y) + 3}" text-anchor="end" font-size="9.5" fill="#94A3B8">${val}</text>
        `;
    }

    const xLabels = data.map((d, i) =>
        `<text x="${getX(i).toFixed(1)}" y="${h - 6}" text-anchor="middle" font-size="10" fill="#64748B">${d.dia}</text>`
    ).join('');

    el.innerHTML = `
        <svg viewBox="0 0 ${w} ${h}" class="sa-line-svg">
            <defs>
                <linearGradient id="saGradRes" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#2563EB" stop-opacity="0.20"/>
                    <stop offset="100%" stop-color="#2563EB" stop-opacity="0.01"/>
                </linearGradient>
                <linearGradient id="saGradReg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#F97316" stop-opacity="0.16"/>
                    <stop offset="100%" stop-color="#F97316" stop-opacity="0.01"/>
                </linearGradient>
                <linearGradient id="saGradOp" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#10B981" stop-opacity="0.18"/>
                    <stop offset="100%" stop-color="#10B981" stop-opacity="0.01"/>
                </linearGradient>
            </defs>
            ${gridHtml}
            ${buildSeries('operaciones', '#10B981', 'saGradOp')}
            ${buildSeries('registros', '#F97316', 'saGradReg')}
            ${buildSeries('reservas', '#2563EB', 'saGradRes')}
            ${xLabels}
        </svg>
    `;
}

function renderDonutRolesSvg(usuariosData) {
    const svgWrap = document.getElementById('sa-chart-donut');
    const legendEl = document.getElementById('sa-donut-legend');
    if (!svgWrap || !legendEl) return;

    const total = usuariosData.total || 0;
    const segments = [
        { label: 'Comerciantes', count: usuariosData.comerciantes || 0, color: '#2563EB' },
        { label: 'Administradores', count: usuariosData.administradores || 0, color: '#F97316' },
        { label: 'Fiscalizadores', count: usuariosData.fiscalizadores || 0, color: '#10B981' },
        { label: 'Superadmins', count: usuariosData.superadmins || 0, color: '#8B5CF6' }
    ];

    const r = 46;
    const circ = 2 * Math.PI * r;
    let offset = 0;
    const base = total > 0 ? total : 1;

    const arcs = segments.map(seg => {
        const frac = seg.count / base;
        const dash = frac * circ;
        const html = dash > 0
            ? `<circle cx="64" cy="64" r="${r}" fill="none" stroke="${seg.color}" stroke-width="20" stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 64 64)"><title>${seg.label}: ${seg.count}</title></circle>`
            : '';
        offset += dash;
        return html;
    }).join('');

    svgWrap.innerHTML = `
        <svg viewBox="0 0 128 128" class="sa-donut-svg">
            <circle cx="64" cy="64" r="${r}" fill="none" stroke="#E2E8F0" stroke-width="20"/>
            ${arcs}
            <text x="64" y="61" text-anchor="middle" font-size="20" font-weight="800" fill="#0B315E">${total}</text>
            <text x="64" y="76" text-anchor="middle" font-size="10" font-weight="600" fill="#64748B">Usuarios</text>
        </svg>
    `;

    legendEl.innerHTML = segments.map(seg => {
        const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
        return `
            <li>
                <span class="sa-donut-leg-left"><i style="background:${seg.color};"></i>${seg.label}</span>
                <strong>${seg.count} <small>(${pct}%)</small></strong>
            </li>
        `;
    }).join('');
}

function renderModulosBars(actividadModulos) {
    const el = document.getElementById('sa-chart-modulos');
    if (!el) return;
    const m = actividadModulos || {};
    const items = [
        { label: 'Reservas', val: m.reservas || 0, color: '#2563EB' },
        { label: 'Catastro', val: m.catastro || 0, color: '#0D9488' },
        { label: 'Fiscalización', val: m.fiscalizacion || 0, color: '#F97316' },
        { label: 'Caja TUPA', val: m.cajaTupa || 0, color: '#8B5CF6' },
        { label: 'Actas', val: m.actas || 0, color: '#94A3B8' }
    ];
    const maxVal = Math.max(1, ...items.map(i => i.val));
    el.innerHTML = items.map(item => {
        const pct = item.val > 0 ? Math.max(8, Math.round((item.val / maxVal) * 100)) : 4;
        return `
            <div class="sa-mod-bar-row">
                <span class="sa-mod-bar-label">${item.label}</span>
                <div class="sa-mod-bar-track">
                    <div class="sa-mod-bar-fill" style="width:${pct}%; background:${item.color};"></div>
                </div>
                <strong class="sa-mod-bar-val">${item.val}</strong>
            </div>
        `;
    }).join('');
}

async function cargarDashboardMetricasSuperadmin(notificar = false) {
    if (!sesionActiva) return;
    const t0 = performance.now();
    try {
        const res = await fetch('/api/superadmin/dashboard-metricas', {
            headers: { 'Authorization': `Bearer ${sesionActiva.token}` }
        });

        const json = await res.json();
        if (!res.ok || !json.ok) return;
        const latenciaMs = Math.max(4, Math.round(performance.now() - t0));

        const m = json.data;
        const u = m.usuarios || {};
        const op = m.operacion || {};
        const seg = m.seguridad || {};
        const plat = m.plataforma || {};

        const totalUsuarios = u.total || 0;
        const permisosRaw = seg.permisosActivos || 0;
        const totalPermisos = permisosRaw > 14 ? 14 : permisosRaw;
        const totalReservas = op.reservasActivas || 0;
        const recaudacionTotal = Number(op.recaudacionTotal || 0);
        const totalAuditoria = seg.totalEventosAuditoria || 0;
        const eventosRecientes = m.eventosRecientes || [];

        // 1. Actualizar 4 KPIs superiores y badges del sidebar
        const elTotalUsuarios = document.getElementById('kpi-total-usuarios');
        if (elTotalUsuarios) elTotalUsuarios.innerText = totalUsuarios;

        const elPermisosActivos = document.getElementById('kpi-permisos-activos');
        const elBadgePermisos = document.getElementById('badge-total-permisos');
        if (elPermisosActivos) elPermisosActivos.innerText = totalPermisos;
        if (elBadgePermisos) elBadgePermisos.innerText = totalPermisos;

        const elTotalReservas = document.getElementById('kpi-total-reservas');
        if (elTotalReservas) elTotalReservas.innerText = totalReservas;

        const elRecaudacion = document.getElementById('kpi-recaudacion-total');
        if (elRecaudacion) {
            elRecaudacion.innerText = `S/ ${recaudacionTotal.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        }

        const elBadgeAuditoria = document.getElementById('badge-total-auditoria');
        if (elBadgeAuditoria) elBadgeAuditoria.innerText = totalAuditoria;

        const elBadgeServidores = document.getElementById('badge-total-servidores');
        if (elBadgeServidores) elBadgeServidores.innerText = totalUsuarios;

        // 2. Renderizar Sparklines de los 4 KPIs
        const serie = m.actividadSemanal || [];
        renderSparklineSvg('spark-usuarios', serie.map((d, i) => (d.registros || 0) + i * 0.4 + 1), '#2563EB', '#3B82F6');
        renderSparklineSvg('spark-acl', [12, 13, 13, 14, 14, 14, totalPermisos || 14], '#10B981', '#10B981');
        renderSparklineSvg('spark-reservas', serie.map((d, i) => (d.reservas || 0) + (i % 2 ? 1.2 : 0.4)), '#F59E0B', '#F97316');
        renderSparklineSvg('spark-recaudacion', serie.map((d, i) => (d.operaciones || 0) + i * 0.5 + 1), '#8B5CF6', '#A855F7');

        // 3. Renderizar los 3 Gráficos Analíticos (Líneas, Dona, Barras Horizontales)
        renderActividadLineChartSvg(serie);
        renderDonutRolesSvg(u);
        renderModulosBars(m.actividadModulos);

        // 4. Centro de Seguridad
        const elSecOk = document.getElementById('sa-sec-exitosos');
        const elSecErr = document.getElementById('sa-sec-fallidos');
        const elSecCrit = document.getElementById('sa-sec-criticos');
        if (elSecOk) elSecOk.innerText = seg.accesosExitosos || 0;
        if (elSecErr) elSecErr.innerText = seg.intentosFallidos || 0;
        if (elSecCrit) elSecCrit.innerText = seg.eventosCriticos || 0;

        const feed = document.getElementById('lista-eventos-recientes-kpi');
        if (feed) {
            if (eventosRecientes.length === 0) {
                feed.innerHTML = `<li class="sa-sec-event-empty">Sin eventos recientes registrados.</li>`;
            } else {
                feed.innerHTML = '';
                eventosRecientes.slice(0, 3).forEach(ev => {
                    const acc = String(ev.accion || '').toUpperCase();
                    const esCritico = acc.includes('FALLIDO') || acc.includes('ERROR') || acc.includes('DENEGADO') || acc.includes('CRITICO');
                    const hora = new Date(ev.fecha_hora).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
                    const li = document.createElement('li');
                    li.className = 'sa-sec-event-item';
                    li.innerHTML = `
                        <span class="sa-sec-ev-icon ${esCritico ? 'sa-ev-crit' : 'sa-ev-ok'}">
                            ${esCritico
                                ? '<svg class="ui-icon" viewBox="0 0 24 24"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
                                : '<svg class="ui-icon" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>'
                            }
                        </span>
                        <div class="sa-sec-ev-body">
                            <strong>${escaparHtmlSeguro(ev.accion)}</strong>
                            <small>${escaparHtmlSeguro(ev.usuario_responsable || 'SISTEMA')} &bull; ${hora}</small>
                        </div>
                        <span class="sa-sec-ev-badge ${esCritico ? 'sa-badge-crit' : 'sa-badge-ok'}">${esCritico ? 'Crítico' : 'Registrado'}</span>
                    `;
                    feed.appendChild(li);
                });
            }
        }

        // 5. Estado de Infraestructura
        const elInfraDb = document.getElementById('sa-infra-db');
        const elInfraLat = document.getElementById('sa-infra-latencia');
        const elInfraSync = document.getElementById('sa-infra-sync');
        const elInfraErr = document.getElementById('sa-infra-errores');
        if (elInfraDb) elInfraDb.innerHTML = `<i class="sa-status-dot"></i> ${escaparHtmlSeguro(plat.motorDatos || 'Operativa')}`;
        if (elInfraLat) elInfraLat.innerText = `≈ ${latenciaMs} ms`;
        if (elInfraSync) {
            const ahora = new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
            elInfraSync.innerText = `Hoy, ${ahora}`;
        }
        if (elInfraErr) elInfraErr.innerText = String(plat.erroresRegistrados || 0);

        if (notificar) {
            mostrarNotificacion('Dashboard Ejecutivo sincronizado en tiempo real.');
        }
    } catch (err) {
        console.error('Error cargando métricas de superadmin:', err);
    }
}

// ============================================================================
// BITÁCORA DE AUDITORÍA INTEGRAL (DEBE GUARDARSE TODO)
// Búsqueda en tiempo real, filtros por módulo y badges 60-30-10
// ============================================================================
async function cargarBitacoraAuditoria(modulo = 'TODOS', busqueda = '') {
    if (!sesionActiva) return;
    try {
        const url = new URL('/api/auditoria', window.location.origin);
        if (modulo && modulo !== 'TODOS') url.searchParams.set('modulo', modulo);
        if (busqueda && busqueda.trim()) url.searchParams.set('busqueda', busqueda.trim());

        const res = await fetch(url.toString(), {
            headers: { 'Authorization': `Bearer ${sesionActiva.token}` }
        });

        const json = await res.json();
        if (!res.ok || !json.ok) return;

        cuerpoTablaAuditoria.innerHTML = '';

        if (json.data.length === 0) {
            cuerpoTablaAuditoria.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align:center;padding:24px;color:#94a3b8;">
                        No se encontraron registros de auditoría que coincidan con la búsqueda.
                    </td>
                </tr>
            `;
            return;
        }

        // Actualizar badge y etiqueta de total
        const badgeAud = document.getElementById('badge-total-auditoria');
        if (badgeAud && (!busqueda || busqueda.trim() === '')) {
            badgeAud.innerText = json.data.length;
        }
        const lblTotalAud = document.getElementById('lbl-total-auditoria-registros');
        if (lblTotalAud) {
            lblTotalAud.innerText = `Mostrando ${json.data.length} registro(s) de auditoría.`;
        }

        json.data.forEach(item => {
            const tr = document.createElement('tr');
            const fechaStr = new Date(item.fecha_hora).toLocaleString('es-PE', {
                day: '2-digit', month: '2-digit', year: 'numeric',
                hour: '2-digit', minute: '2-digit', second: '2-digit'
            });

            const mod = item.modulo || 'SISTEMA';
            const badgeCls = mod === 'SEGURIDAD' ? 'badge-mod-seguridad' :
                mod === 'AUTENTICACION' ? 'badge-mod-autenticacion' :
                    mod === 'CATASTRO' ? 'badge-mod-catastro' :
                        mod === 'RESERVAS' ? 'badge-mod-reservas' : 'badge-mod-empadronamiento';

            const respNombre = item.nombre_responsable
                ? `<div style="font-size:0.75rem;color:#475569;">${escaparHtmlSeguro(item.nombre_responsable)}</div>`
                : '';
            const respRol = item.rol_responsable
                ? `<small style="color:#64748B;">(${escaparHtmlSeguro(item.rol_responsable)})</small>`
                : '';

            tr.innerHTML = `
                <td><code style="font-size:0.76rem;">#${escaparHtmlSeguro(item.id_auditoria)}</code></td>
                <td><small style="font-size:0.78rem;">${escaparHtmlSeguro(fechaStr)}</small></td>
                <td><strong>${escaparHtmlSeguro(item.usuario_responsable)}</strong>${respNombre}${respRol}</td>
                <td><span class="badge-audit-modulo ${badgeCls}">${escaparHtmlSeguro(mod)}</span></td>
                <td><strong style="color:#183B46;">${escaparHtmlSeguro(item.accion)}</strong></td>
                <td style="font-size:0.82rem;">${escaparHtmlSeguro(item.detalle)}</td>
                <td><small style="font-family:monospace;">${escaparHtmlSeguro(item.ip_origen)}</small></td>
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

    if (rolBadge) rolBadge.innerText = usuario.rol;
    if (titulo) titulo.innerText = `Bienvenido(a), ${usuario.nombre_completo}`;

    if (desc) {
        if (usuario.funcionario) {
            desc.innerText = `Código: ${usuario.funcionario.codigo_institucional} | Área: ${usuario.funcionario.area_municipal} (${usuario.funcionario.cargo})`;
        } else {
            desc.innerText = `Identificador de Acceso: ${usuario.identificador} (${usuario.tipo_identificador})`;
        }
    }

    if (listaPermisos) {
        listaPermisos.innerHTML = '';
        if (permisos && permisos.length > 0) {
            permisos.forEach(p => {
                const span = document.createElement('span');
                span.className = 'item-permiso-tag';
                span.innerText = `${p}`;
                listaPermisos.appendChild(span);
            });
        } else {
            listaPermisos.innerHTML = '<span style="color:var(--muni-gray);">Sin permisos activos asignados.</span>';
        }
    }

    if (sprintInfo) {
        if (usuario.rol === 'ADMIN_MUNICIPAL') {
            sprintInfo.innerHTML = `Perfil enlazado con la Historia <strong>FSAH-5 (Catastro de Vías y Puestos 2x2m - Edson Huaman)</strong>.`;
        } else if (usuario.rol === 'COMERCIANTE') {
            sprintInfo.innerHTML = `Perfil ciudadano enlazado con las Historias <strong>FSAH-6 (Empadronamiento - Jhover Vasquez)</strong> y <strong>FSAH-7 (Reserva Concurrente - Erik Ayala)</strong>.`;
        } else if (usuario.rol === 'FISCALIZADOR') {
            sprintInfo.innerHTML = `Perfil enlazado con el módulo de inspección móvil y actas de infracción en vía pública.`;
        }
    }

    // Aislar estrictamente los contenedores operativos antes de activar el rol actual
    const boxFiscOp = document.getElementById('box-fiscalizacion-movil');
    if (boxCatastroAdmin) boxCatastroAdmin.classList.add('hidden');
    if (boxReservaComerciante) boxReservaComerciante.classList.add('hidden');
    if (boxFiscOp) boxFiscOp.classList.add('hidden');
    ocultarResultadosFiscalizacion();
    detenerEscanerFiscalizacion();

    if (usuario.rol === 'ADMIN_MUNICIPAL') {
        inicializarModuloCatastro();
    } else if (usuario.rol === 'COMERCIANTE') {
        inicializarModuloReservas();
    } else if (usuario.rol === 'FISCALIZADOR') {
        if (boxFiscOp) boxFiscOp.classList.remove('hidden');
        inicializarModuloFiscalizacion(usuario);
    }
}

// ============================================================================
// HISTORIA FSAH-5 Y FSAH-7: GESTIÓN DE FERIAS, TRAZADO VIAL Y CATÁLOGO
// Responsables: Edson Huaman (Catastro) & Erik Ayala (Reservas Concurrencia)
// ============================================================================

let feriasCache = [];
let feriaEnEdicion = null;
let feriaSeleccionadaComerciante = null;
let puestosFeriaActual = [];

// Mapas Leaflet y capas
let adminMap = null;
let adminMarkersLayer = null;
let adminPolylineLayer = null;
let comercianteMap = null;
let comercianteMarkersLayer = null;
let comerciantePolylineLayer = null;

// Estados del Editor de Plano (Admin) con Soporte de Múltiples Líneas y Ajuste tipo Word
let modoEditorActual = 'TRAZAR_CALLE'; // 'TRAZAR_CALLE' | 'EDITAR_LINEA' | 'ESTAMPAR_PUESTO'
let lineasFeria = []; // Array de { id_linea, nombre, pA, pB, cantidadPuestos, longitudMetros }
let idLineaSeleccionada = null;
let trazadoTemporal = []; // Puntos temporales A y B durante trazado
let puestosAdminEditando = []; // Array de puestos en memoria
let puestoEditandoAdmin = null;
let adminElasticLine = null;
let ghostPolygonStamp = null;
let lineaEnCreacionTemporal = null;

// Referencias del DOM - Admin Tablero y Editor
const adminViewTablero = document.getElementById('admin-view-tablero');
const adminViewEditor = document.getElementById('admin-view-editor');
const adminFeriasGrid = document.getElementById('admin-ferias-grid');
const btnCrearFeriaGrande = document.getElementById('btn-crear-feria-grande');
const btnVolverTableroAdmin = document.getElementById('btn-volver-tablero-admin');
const btnGuardarPlanoFeria = document.getElementById('btn-guardar-plano-feria');
const editorFeriaOrdenanza = document.getElementById('editor-feria-ordenanza');
const editorFeriaNombre = document.getElementById('editor-feria-nombre');

// Modos y Herramientas Nuevas del Editor Multi-Línea
const btnTrazarNuevaLinea = document.getElementById('btn-trazar-nueva-linea');
const btnModoEstamparPuesto = document.getElementById('btn-modo-estampar-puesto');
const toolbarSelectorLineas = document.getElementById('toolbar-selector-lineas');
const selectLineaActiva = document.getElementById('select-linea-activa');
const toolbarControlesCantidad = document.getElementById('toolbar-controles-cantidad');
const btnDecrementarPuestos = document.getElementById('btn-decrementar-puestos');
const inputCantidadPuestosLinea = document.getElementById('input-cantidad-puestos-linea');
const btnIncrementarPuestos = document.getElementById('btn-incrementar-puestos');
const btnEliminarLineaActiva = document.getElementById('btn-eliminar-linea-activa');
const toolbarEstamparAviso = document.getElementById('toolbar-estampar-aviso');
const btnCancelarEstampar = document.getElementById('btn-cancelar-estampar');
const infoTrazadoMetros = document.getElementById('info-trazado-metros');
const editorBannerInstruccion = document.getElementById('editor-banner-instruccion');
const editorTextoInstruccion = document.getElementById('editor-texto-instruccion');

// Modal Popup para preguntar cantidad de puestos al terminar trazado
const modalPreguntarPuestos = document.getElementById('modal-preguntar-puestos');
const formPreguntarPuestos = document.getElementById('form-preguntar-puestos');
const btnCerrarModalPreguntar = document.getElementById('btn-cerrar-modal-preguntar');
const btnCancelarPopupPuestos = document.getElementById('btn-cancelar-popup-puestos');
const preguntarMetrosTexto = document.getElementById('preguntar-metros-texto');
const numPuestosAGenerar = document.getElementById('num-puestos-a-generar');
const btnPopupDec = document.getElementById('btn-popup-dec');
const btnPopupInc = document.getElementById('btn-popup-inc');

// Referencias del DOM - Comerciante Catálogo y Plano
const comercianteViewCatalogo = document.getElementById('comerciante-view-catalogo');
const comercianteViewPlano = document.getElementById('comerciante-view-plano');
const comercianteCatalogoGrid = document.getElementById('comerciante-catalogo-grid');
const btnVolverCatalogoComerciante = document.getElementById('btn-volver-catalogo-comerciante');
const comerciantePlanoOrdenanza = document.getElementById('comerciante-plano-ordenanza');
const comerciantePlanoNombre = document.getElementById('comerciante-plano-nombre');
const comerciantePlanoGiro = document.getElementById('comerciante-plano-giro');

// Modal Wizard Feria
const modalWizardFeria = document.getElementById('modal-wizard-feria');
const formCrearFeriaModal = document.getElementById('form-crear-feria-modal');
const btnCerrarWizard = document.getElementById('btn-cerrar-wizard');
const btnCancelarWizard1 = document.getElementById('btn-cancelar-wizard-1');
const wizFeriaNombre = document.getElementById('wiz-feria-nombre');
const wizFeriaOrdenanza = document.getElementById('wiz-feria-ordenanza');
const wizFechaInicio = document.getElementById('wiz-fecha-inicio');
const wizFechaFin = document.getElementById('wiz-fecha-fin');
const wizFeriaGiro = document.getElementById('wiz-feria-giro');
const wizFeriaUbicacion = document.getElementById('wiz-feria-ubicacion');
const wizFeriaDesc = document.getElementById('wiz-feria-desc');
const wizImagenCustom = document.getElementById('wiz-imagen-custom');

// Modal Ficha Casillero (Admin)
const modalFichaAdmin = document.getElementById('modal-ficha-admin');
const btnCerrarFichaAdmin = document.getElementById('btn-cerrar-ficha-admin');
const fichaAdminCodigo = document.getElementById('ficha-admin-codigo');
const fichaAdminEstado = document.getElementById('ficha-admin-estado');
const fichaAdminTipoEspacio = document.getElementById('ficha-admin-tipo-espacio');
const fichaBoxComercial = document.getElementById('ficha-box-comercial');
const fichaAdminInputCodigo = document.getElementById('ficha-admin-input-codigo');
const fichaAdminInputPrecio = document.getElementById('ficha-admin-input-precio');
const fichaAdminInputDesc = document.getElementById('ficha-admin-input-desc');
const btnFichaAdminGuardar = document.getElementById('btn-ficha-admin-guardar');
const btnFichaAdminEliminar = document.getElementById('btn-ficha-admin-eliminar');

// Modal Reserva Comerciante
const modalReservaComerciante = document.getElementById('modal-reserva-comerciante');
const btnCerrarReservaModal = document.getElementById('btn-cerrar-reserva-modal');
const btnCancelarModalReserva = document.getElementById('btn-cancelar-modal-reserva');
const btnConfirmarModalReserva = document.getElementById('btn-confirmar-modal-reserva');
const reservaModalCodigo = document.getElementById('reserva-modal-codigo');
const reservaModalDesc = document.getElementById('reserva-modal-desc');
const reservaModalGiro = document.getElementById('reserva-modal-giro');
const reservaModalPrecio = document.getElementById('reserva-modal-precio');
let puestoSeleccionadoParaReserva = null;

/**
 * Inicializar un mapa Leaflet con soporte de Google Maps Calles, Satélite y OpenStreetMap.
 */
function crearMapaLeaflet(containerId) {
    if (!window.L) {
        console.warn('Leaflet no está cargado en el navegador.');
        return null;
    }

    const container = document.getElementById(containerId);
    if (!container) return null;

    const centroHuamanga = [-13.1631, -74.2236];

    // Mapa limpio: sin negocios/POI ni transporte; se conservan calles y sus nombres
    const capaGoogleCalles = L.tileLayer('https://mt1.google.com/vt/lyrs=m&hl=es&x={x}&y={y}&z={z}&apistyle=s.t%3A2%7Cs.e%3Al%7Cp.v%3Aoff%2Cs.t%3A4%7Cp.v%3Aoff', {
        maxZoom: 20,
        maxNativeZoom: 20,
        attribution: '&copy; Google Maps'
    });

    const capaGoogleSatelite = L.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
        maxZoom: 22,
        maxNativeZoom: 20,
        attribution: '&copy; Google Satellite'
    });

    const capaOSM = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 22,
        maxNativeZoom: 19,
        attribution: '&copy; OpenStreetMap'
    });

    const map = L.map(containerId, {
        center: centroHuamanga,
        zoom: 18,
        minZoom: 17,
        maxZoom: 20,
        zoomSnap: 1,
        wheelPxPerZoomLevel: 80,
        layers: [capaGoogleCalles]
    });

    // Aislar por completo la rueda del ratón dentro del lienzo del mapa para no desplazar la ventana
    L.DomEvent.disableScrollPropagation(container);
    container.addEventListener('wheel', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
    }, { passive: false });

    const capasBase = {
        'Google Calles': capaGoogleCalles,
        'Google Satélite': capaGoogleSatelite,
        'OpenStreetMap': capaOSM
    };
    L.control.layers(capasBase, null, { position: 'topright' }).addTo(map);
    L.control.scale({ imperial: false, metric: true, position: 'bottomleft' }).addTo(map);

    return map;
}

// ============================================================================
// VISTA 1 DEL ADMINISTRADOR: TABLERO DE GESTIÓN DE FERIAS MUNICIPALES
// ============================================================================
async function cargarTableroFeriasAdmin() {
    if (!adminFeriasGrid) return;
    adminFeriasGrid.innerHTML = '<div style="padding:20px; color:var(--muni-gray);">Cargando ferias registradas...</div>';

    try {
        const res = await fetch('/api/catastro/ferias');
        const json = await res.json();
        if (!json.ok || !json.data) return;

        feriasCache = json.data;
        const badgeCountFerias = document.getElementById('admin-tab-count-ferias');
        if (badgeCountFerias) badgeCountFerias.innerText = String(feriasCache.length);
        adminFeriasGrid.innerHTML = '';

        if (feriasCache.length === 0) {
            adminFeriasGrid.innerHTML = `
                <div class="empty-state-institucional">
                    <span class="empty-state-icon-inst"><svg class="ui-icon" viewBox="0 0 24 24"><line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/></svg></span>
                    <h4>Sin ferias municipales registradas</h4>
                    <p>Inicie el expediente territorial registrando una nueva feria autorizada por ordenanza municipal para habilitar el trazado de casilleros.</p>
                    <button type="button" class="btn-crear-feria-hero" onclick="window.abrirModalCrearFeria()">
                        <span class="icono-plus-hero"><svg class="ui-icon" viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></span>
                        <span>Registrar Primera Feria</span>
                    </button>
                </div>
            `;
            return;
        }

        feriasCache.forEach(feria => {
            const card = document.createElement('div');
            card.className = 'feria-card-item';

            const fInicio = feria.fecha_inicio ? new Date(feria.fecha_inicio).toLocaleDateString('es-PE') : '-';
            const fFin = feria.fecha_fin ? new Date(feria.fecha_fin).toLocaleDateString('es-PE') : '-';
            const tieneImg = Boolean(feria.imagen_url && feria.imagen_url.trim());

            const mediaHtml = tieneImg ? `
                <div class="feria-card-media">
                    <img src="${feria.imagen_url.trim()}" alt="${feria.nombre}" class="feria-card-img" onerror="this.style.display='none'; this.parentElement.classList.add('feria-card-media-no-img');">
                    <span class="feria-card-badge-top">${feria.ordenanza_municipal}</span>
                </div>
            ` : `
                <div class="feria-card-media feria-card-media-no-img">
                    <div class="feria-media-no-img-content">
                        <svg class="ui-icon no-img-icon" viewBox="0 0 24 24"><line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/></svg>
                        <span class="no-img-label">Feria Municipal</span>
                    </div>
                    <span class="feria-card-badge-top">${feria.ordenanza_municipal}</span>
                </div>
            `;

            card.innerHTML = `
                ${mediaHtml}
                <div class="feria-card-body">
                    <h4 class="feria-card-title">${feria.nombre}</h4>
                    <div class="feria-card-meta">
                        <div class="feria-card-meta-row"><span class="meta-icon"><svg class="ui-icon" viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg></span> <span>${feria.ubicacion_calle || 'Vía Pública'}</span></div>
                        <div class="feria-card-meta-row"><span class="meta-icon"><svg class="ui-icon" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg></span> <span>${fInicio} al ${fFin}</span></div>
                    </div>
                    <div class="feria-card-pills">
                        <span class="pill-cupo-disponible">${feria.puestos_disponibles || 0} disponibles</span>
                        <span class="pill-cupo-reservado">${feria.puestos_reservados || 0} reservados</span>
                        <span class="pill-cupo-total">Total: ${feria.total_puestos || 0}</span>
                    </div>
                    <div class="feria-card-footer">
                        <button type="button" class="btn-card-primary btn-administrar-feria" data-id="${feria.id_feria}">
                            <svg class="ui-icon" viewBox="0 0 24 24"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>
                            <span>Administrar Plano</span>
                        </button>
                        <button type="button" class="btn-card-danger btn-eliminar-feria" data-id="${feria.id_feria}" title="Eliminar Feria">
                            <svg class="ui-icon" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                        </button>
                    </div>
                </div>
            `;

            adminFeriasGrid.appendChild(card);
        });

        // Configurar botones de tarjetas
        adminFeriasGrid.querySelectorAll('.btn-administrar-feria').forEach(btn => {
            btn.onclick = () => {
                const id = parseInt(btn.dataset.id, 10);
                const feria = feriasCache.find(f => f.id_feria === id);
                if (feria) abrirEditorPlanoFeria(feria);
            };
        });

        adminFeriasGrid.querySelectorAll('.btn-eliminar-feria').forEach(btn => {
            btn.onclick = async () => {
                const id = parseInt(btn.dataset.id, 10);
                const feria = feriasCache.find(f => f.id_feria === id);
                if (!feria) return;

                const conf = await solicitarConfirmacionUI({
                    titulo: '¿Eliminar esta feria municipal?',
                    chip: `${feria.nombre} • ${feria.ordenanza_municipal || 'Catastro'}`,
                    mensaje: 'Se retirará formalmente la feria y toda su delimitación cartográfica del padrón municipal activo.',
                    textoConfirmar: 'Sí, Eliminar Feria',
                    variante: 'danger'
                });
                if (!conf) return;

                try {
                    const res = await fetch(`/api/catastro/ferias/${id}`, {
                        method: 'DELETE',
                        headers: { 'Authorization': `Bearer ${sesionActiva.token}` }
                    });
                    const json = await res.json();
                    if (!res.ok || !json.ok) throw new Error(json.error || 'Error al eliminar feria.');

                    mostrarNotificacion(`${json.mensaje}`);
                    await cargarTableroFeriasAdmin();
                    await sincronizarFiltrosYReporteAdmin();
                } catch (err) {
                    mostrarNotificacion(err.message, true);
                }
            };
        });
    } catch (err) {
        console.error('Error cargando tablero de ferias:', err);
    }
}

// ============================================================================
// VISTA 2 DEL ADMINISTRADOR: DELIMITACIÓN CARTOGRÁFICA Y PLANO (EDITOR)
// ============================================================================
function abrirEditorPlanoFeria(feria) {
    feriaEnEdicion = feria;

    // Configurar encabezado del editor
    editorFeriaOrdenanza.innerText = feria.ordenanza_municipal;
    editorFeriaNombre.innerText = feria.nombre;

    // Alternar vistas
    adminViewTablero.classList.add('hidden');
    adminViewEditor.classList.remove('hidden');

    // Inicializar mapa si aún no existe
    if (!adminMap) {
        adminMap = crearMapaLeaflet('admin-mapa-leaflet');
        if (adminMap) {
            adminMarkersLayer = L.layerGroup().addTo(adminMap);
            adminPolylineLayer = L.layerGroup().addTo(adminMap);
        }
    }

    if (adminMap) {
        configurarEventosMapaAdmin();
    }

    // Cargar mapa y configurar edición
    setTimeout(() => {
        if (adminMap) {
            adminMap.invalidateSize();
            configurarMapaParaFeria(feria);
        }
    }, 250);
}

function configurarMapaParaFeria(feria) {
    if (!adminMap) return;

    adminMarkersLayer.clearLayers();
    adminPolylineLayer.clearLayers();
    if (adminElasticLine) {
        adminElasticLine.remove();
        adminElasticLine = null;
    }
    if (ghostPolygonStamp) {
        ghostPolygonStamp.remove();
        ghostPolygonStamp = null;
    }

    // Zoom limitado (17 a 20) para evitar deformación visual de mosaicos y casilleros
    adminMap.setMaxBounds(null);
    adminMap.setMinZoom(17);
    adminMap.setMaxZoom(20);

    // 1. Cargar líneas feriales existentes
    lineasFeria = [];
    if (feria.lineas && Array.isArray(feria.lineas) && feria.lineas.length > 0) {
        lineasFeria = feria.lineas.map(l => ({
            id_linea: l.id_linea,
            nombre: l.nombre || `Línea ${l.id_linea}`,
            pA: L.latLng(l.pA.lat, l.pA.lng),
            pB: L.latLng(l.pB.lat, l.pB.lng),
            cantidadPuestos: l.cantidadPuestos || 10,
            longitudMetros: l.longitudMetros || 0
        }));
    } else if (feria.trazado_linea && Array.isArray(feria.trazado_linea) && feria.trazado_linea.length >= 2) {
        const pA = L.latLng(feria.trazado_linea[0][0], feria.trazado_linea[0][1]);
        const pB = L.latLng(feria.trazado_linea[1][0], feria.trazado_linea[1][1]);
        const dist = pA.distanceTo(pB);
        const count = (feria.puestos && feria.puestos.length > 0) ? feria.puestos.length : 12;
        lineasFeria.push({
            id_linea: 1,
            nombre: 'Línea 1',
            pA: pA,
            pB: pB,
            cantidadPuestos: count,
            longitudMetros: dist
        });
    }

    // 2. Cargar puestos existentes y normalizar su proyección cuadrada 1:1 en EPSG:3857
    puestosAdminEditando = (feria.puestos || []).map(p => ({ ...p }));
    if (lineasFeria.length > 0) {
        lineasFeria.forEach(l => regenerarPuestosDeLinea(l));
    }

    // Si tiene líneas, enfocar y activar edición de línea
    if (lineasFeria.length > 0) {
        idLineaSeleccionada = lineasFeria[0].id_linea;
        const allPts = lineasFeria.flatMap(l => [l.pA, l.pB]);
        adminMap.fitBounds(L.latLngBounds(allPts), { padding: [50, 50], maxZoom: 19 });
        actualizarSelectorLineasUI();
        activarModoEditor('EDITAR_LINEA');
    } else {
        adminMap.setView([-13.1631, -74.2236], 18);
        activarModoEditor('TRAZAR_CALLE');
    }

    renderizarTodoEnMapaAdmin();
    actualizarMetricasAdminEditor();
}

function activarModoEditor(nuevoModo) {
    modoEditorActual = nuevoModo;

    // Remover clases y estado de cursor previo
    if (adminMap && adminMap.getContainer()) {
        adminMap.getContainer().classList.remove('mapa-tracing-mode');
    }
    if (ghostPolygonStamp) {
        ghostPolygonStamp.remove();
        ghostPolygonStamp = null;
    }
    if (toolbarEstamparAviso) toolbarEstamparAviso.classList.add('hidden');

    const elModoPill = document.getElementById('editor-modo-pill');
    const elGuiaAtajos = document.getElementById('editor-guia-atajos');

    if (modoEditorActual === 'TRAZAR_CALLE') {
        if (btnTrazarNuevaLinea) btnTrazarNuevaLinea.classList.add('active');
        if (btnModoEstamparPuesto) btnModoEstamparPuesto.classList.remove('active');
        if (adminMap && adminMap.getContainer()) {
            adminMap.getContainer().classList.add('mapa-tracing-mode');
        }
        if (trazadoTemporal.length === 0) {
            if (elModoPill) elModoPill.innerHTML = 'TRAZADO VIAL &bull; PASO 1 DE 2';
            editorTextoInstruccion.innerHTML = 'Haga clic en el mapa sobre el <strong>INICIO (Punto A)</strong> de la calle donde comenzará la hilera de puestos.';
            if (elGuiaAtajos) {
                elGuiaAtajos.innerHTML = `
                    <span class="banner-step-chip is-current">1. Marcar Inicio (A)</span>
                    <span class="banner-step-arrow">&rarr;</span>
                    <span class="banner-step-chip">2. Marcar Fin (B)</span>
                `;
            }
        } else if (trazadoTemporal.length === 1) {
            if (elModoPill) elModoPill.innerHTML = 'TRAZADO VIAL &bull; PASO 2 DE 2';
            editorTextoInstruccion.innerHTML = 'Desplace el cursor por la vía y haga clic en el <strong>FIN (Punto B)</strong> para proyectar los casilleros.';
            if (elGuiaAtajos) {
                elGuiaAtajos.innerHTML = `
                    <span class="banner-step-chip is-done">1. Punto A fijado</span>
                    <span class="banner-step-arrow">&rarr;</span>
                    <span class="banner-step-chip is-current">2. Clic en Fin (B)</span>
                `;
            }
        }
    } else if (modoEditorActual === 'EDITAR_LINEA') {
        if (btnTrazarNuevaLinea) btnTrazarNuevaLinea.classList.remove('active');
        if (btnModoEstamparPuesto) btnModoEstamparPuesto.classList.remove('active');
        if (elModoPill) elModoPill.innerHTML = 'EDICIÓN DE LÍNEA ACTIVA';
        editorTextoInstruccion.innerHTML = 'Arrastre los pines <strong>A y B</strong> para orientar el tramo, o haga clic en cualquier casillero para editar su ficha.';
        if (elGuiaAtajos) {
            elGuiaAtajos.innerHTML = `
                <span class="banner-step-chip is-hint">Pines A / B: Estirar</span>
                <span class="banner-step-chip is-hint">Botones [+] [&minus;]: Cantidad</span>
            `;
        }
    } else if (modoEditorActual === 'ESTAMPAR_PUESTO') {
        if (btnTrazarNuevaLinea) btnTrazarNuevaLinea.classList.remove('active');
        if (btnModoEstamparPuesto) btnModoEstamparPuesto.classList.add('active');
        if (toolbarEstamparAviso) toolbarEstamparAviso.classList.remove('hidden');
        if (elModoPill) elModoPill.innerHTML = 'MODO ESTAMPADO INDIVIDUAL';
        editorTextoInstruccion.innerHTML = 'Mueva el cursor sobre la vía (alineación magnética 2.00 &times; 2.00 m) y haga clic para fijar el puesto.';
        if (elGuiaAtajos) {
            elGuiaAtajos.innerHTML = `
                <span class="banner-step-chip is-current">Clic en mapa: Fijar 2&times;2m</span>
            `;
        }
    }
}

// ============================================================================
// EVENTOS DEL MAPA ADMINISTRATIVO: TRAZADO MULTI-LÍNEA Y ESTAMPADO MAGNÉTICO
// ============================================================================
function configurarEventosMapaAdmin() {
    if (!adminMap) return;

    adminMap.off('click');
    adminMap.off('mousemove');

    adminMap.on('click', (e) => {
        if (modoEditorActual === 'TRAZAR_CALLE') {
            if (trazadoTemporal.length === 0) {
                // Clic 1: Punto A
                trazadoTemporal = [e.latlng];
                activarModoEditor('TRAZAR_CALLE');
                mostrarNotificacion('Punto A (Inicio) fijado. Ahora marque el Punto B en el mapa.');

                // Dibujar pin temporal
                L.circleMarker(e.latlng, {
                    radius: 7,
                    color: '#15803D',
                    fillColor: '#22C55E',
                    fillOpacity: 1
                }).addTo(adminMarkersLayer);
            } else if (trazadoTemporal.length === 1) {
                // Clic 2: Punto B
                const pA = trazadoTemporal[0];
                const pB = e.latlng;
                trazadoTemporal = [];

                if (adminElasticLine) {
                    adminElasticLine.remove();
                    adminElasticLine = null;
                }

                const dist = pA.distanceTo(pB);
                if (dist < 4) {
                    mostrarNotificacion('La línea trazada es demasiado corta. Marque un tramo mayor.', true);
                    renderizarTodoEnMapaAdmin();
                    return;
                }

                // Guardar datos temporales de la línea y abrir popup inmediato
                lineaEnCreacionTemporal = { pA, pB, dist };
                abrirPopupPreguntarPuestos(dist);
            }
        } else if (modoEditorActual === 'ESTAMPAR_PUESTO') {
            estamparPuestoIndividualEnCoord(e.latlng);
        }
    });

    adminMap.on('mousemove', (e) => {
        if (modoEditorActual === 'TRAZAR_CALLE' && trazadoTemporal.length === 1) {
            if (!adminElasticLine) {
                adminElasticLine = L.polyline([trazadoTemporal[0], e.latlng], {
                    color: '#2563EB',
                    weight: 3,
                    dashArray: '6, 6',
                    opacity: 0.7
                }).addTo(adminMap);
            } else {
                adminElasticLine.setLatLngs([trazadoTemporal[0], e.latlng]);
            }
        } else if (modoEditorActual === 'ESTAMPAR_PUESTO') {
            actualizarGhostSquareStamp(e.latlng);
        }
    });
}

// ============================================================================
// POPUP FLOTANTE TRAS TRAZAR LÍNEA (PREGUNTA CANTIDAD Y ESCALA CASILLEROS)
// ============================================================================
function abrirPopupPreguntarPuestos(distanciaMetros) {
    if (!modalPreguntarPuestos) return;

    if (preguntarMetrosTexto) preguntarMetrosTexto.innerText = `${distanciaMetros.toFixed(1)} metros`;
    // Sugerencia exacta para casilleros cuadrados reglamentarios de 2.00 m x 2.00 m (sin límite de 80)
    const sugerido = Math.max(1, Math.min(2000, Math.round(distanciaMetros / 2.0)));
    if (numPuestosAGenerar) numPuestosAGenerar.value = sugerido;

    modalPreguntarPuestos.classList.remove('hidden');
    if (numPuestosAGenerar) numPuestosAGenerar.focus();
}

function configurarPopupPreguntarPuestos() {
    const cerrarPopup = () => {
        if (modalPreguntarPuestos) modalPreguntarPuestos.classList.add('hidden');
        lineaEnCreacionTemporal = null;
        renderizarTodoEnMapaAdmin();
    };

    if (btnCerrarModalPreguntar) btnCerrarModalPreguntar.onclick = cerrarPopup;
    if (btnCancelarPopupPuestos) btnCancelarPopupPuestos.onclick = cerrarPopup;

    if (btnPopupDec) {
        btnPopupDec.onclick = () => {
            const val = parseInt(numPuestosAGenerar.value, 10) || 2;
            if (val > 1) numPuestosAGenerar.value = val - 1;
        };
    }
    if (btnPopupInc) {
        btnPopupInc.onclick = () => {
            const val = parseInt(numPuestosAGenerar.value, 10) || 1;
            numPuestosAGenerar.value = val + 1;
        };
    }

    if (formPreguntarPuestos) {
        formPreguntarPuestos.onsubmit = (e) => {
            e.preventDefault();
            if (!lineaEnCreacionTemporal) return;

            const cantidad = Math.max(1, parseInt(numPuestosAGenerar.value, 10) || 10);
            const { pA, pB, dist } = lineaEnCreacionTemporal;

            const idNueva = (lineasFeria && lineasFeria.length > 0)
                ? Math.max(...lineasFeria.map(l => l.id_linea)) + 1
                : 1;

            const nuevaLinea = {
                id_linea: idNueva,
                nombre: `Línea ${idNueva}`,
                pA: pA,
                pB: pB,
                cantidadPuestos: cantidad,
                longitudMetros: dist
            };

            lineasFeria.push(nuevaLinea);
            idLineaSeleccionada = nuevaLinea.id_linea;

            regenerarPuestosDeLinea(nuevaLinea);
            if (modalPreguntarPuestos) modalPreguntarPuestos.classList.add('hidden');
            lineaEnCreacionTemporal = null;

            actualizarSelectorLineasUI();
            activarModoEditor('EDITAR_LINEA');
            renderizarTodoEnMapaAdmin();

            mostrarNotificacion(`${nuevaLinea.nombre} creada con ${cantidad} casilleros escalados.`);
        };
    }
}

// ============================================================================
// MATEMÁTICA CARTOGRÁFICA ORTOGONAL CONFORME (EPSG:3857 — CUADRADOS 1:1 EXACTOS)
// ============================================================================
function calcularGeometriaCalle(pA, pB) {
    const latA = L.latLng(pA);
    const latB = L.latLng(pB);
    const distanciaRealM = latA.distanceTo(latB);
    if (distanciaRealM <= 0) return null;

    // Proyectar extremos al plano conforme Web Mercator (EPSG:3857) que usa el lienzo en pantalla
    const mA = L.CRS.EPSG3857.project(latA);
    const mB = L.CRS.EPSG3857.project(latB);

    const dxMerc = mB.x - mA.x;
    const dyMerc = mB.y - mA.y;
    const lenMerc = Math.hypot(dxMerc, dyMerc);
    if (lenMerc <= 0) return null;

    // Vectores unitarios exactamente ortogonales (90.000° en pantalla en cualquier ángulo de vía)
    const ux = dxMerc / lenMerc;
    const uy = dyMerc / lenMerc;
    const vx = -uy;
    const vy = ux;

    // Factor exacto de conversión de metros reales en terreno a unidades Web Mercator
    const mercPerMeter = lenMerc / distanciaRealM;

    const latMid = (latA.lat + latB.lat) / 2;
    const Mlat = 111320;
    const Mlng = 111320 * Math.cos(latMid * Math.PI / 180);

    return {
        Mlat,
        Mlng,
        L: distanciaRealM,
        mA,
        lenMerc,
        mercPerMeter,
        ux,
        uy,
        vx,
        vy
    };
}

// Proyección de casillero 100% cuadrado (relación de aspecto 1:1 exacta en pantalla) centrado en su tramo
function calcularPoligonoCentradoEnLinea(geom, pA, s0, s1, anchoTotalM = 2.0) {
    const { mA, mercPerMeter, ux, uy, vx, vy } = geom;

    const sCenterM = (s0 + s1) / 2;
    const largoTramoM = Math.abs(s1 - s0);
    // Garantizar proporción cuadrada 1:1 (nunca estirar rectángulos deformados)
    const ladoCuadradoM = Math.min(largoTramoM, anchoTotalM);

    const cMerc = sCenterM * mercPerMeter;
    const halfSideMerc = (ladoCuadradoM / 2) * mercPerMeter;

    const cornersMerc = [
        [cMerc - halfSideMerc, -halfSideMerc],
        [cMerc + halfSideMerc, -halfSideMerc],
        [cMerc + halfSideMerc,  halfSideMerc],
        [cMerc - halfSideMerc,  halfSideMerc]
    ];

    const polygonLatLngs = cornersMerc.map(([s, w]) => {
        const ptMerc = L.point(
            mA.x + s * ux + w * vx,
            mA.y + s * uy + w * vy
        );
        const ll = L.CRS.EPSG3857.unproject(ptMerc);
        return [
            Number(ll.lat.toFixed(8)),
            Number(ll.lng.toFixed(8))
        ];
    });

    const centerLL = L.CRS.EPSG3857.unproject(L.point(
        mA.x + cMerc * ux,
        mA.y + cMerc * uy
    ));

    return {
        polygonLatLngs,
        center: {
            lat: Number(centerLL.lat.toFixed(8)),
            lng: Number(centerLL.lng.toFixed(8))
        },
        ladoM: ladoCuadradoM
    };
}

function regenerarPuestosDeLinea(linea) {
    const geom = calcularGeometriaCalle(linea.pA, linea.pB);
    if (!geom || geom.L <= 0) return;

    linea.longitudMetros = geom.L;
    const N = Math.max(1, Math.min(2000, parseInt(linea.cantidadPuestos, 10) || 1));
    linea.cantidadPuestos = N;
    const sStep = geom.L / N;
    // Mantener casilleros cuadrados 1:1 contiguos (hasta un tope razonable de 3.20 m si ponen pocos puestos en una cuadra larga)
    const ladoM = Math.min(3.20, sStep);

    // Preservar puestos de otras líneas o puestos individuales (soportando puestos guardados sin id_linea)
    const prefijoLinea = `L${linea.id_linea}-P`;
    const puestosOtrasLineas = puestosAdminEditando.filter(p =>
        (p.id_linea !== undefined && p.id_linea !== null)
            ? p.id_linea !== linea.id_linea
            : !(p.codigo_puesto && p.codigo_puesto.startsWith(prefijoLinea))
    );
    const puestosActualesLinea = puestosAdminEditando.filter(p =>
        p.id_linea === linea.id_linea ||
        (p.codigo_puesto && p.codigo_puesto.startsWith(prefijoLinea))
    );

    const nuevosPuestosLinea = [];
    for (let k = 0; k < N; k++) {
        const sCenter = (k + 0.5) * sStep;
        const s0 = sCenter - (ladoM / 2);
        const s1 = sCenter + (ladoM / 2);
        const { polygonLatLngs, center } = calcularPoligonoCentradoEnLinea(geom, linea.pA, s0, s1, ladoM);

        const codigo = `L${linea.id_linea}-P${String(k + 1).padStart(2, '0')}`;
        const existente = puestosActualesLinea.find(p => p.codigo_puesto === codigo) || puestosActualesLinea[k];

        nuevosPuestosLinea.push({
            id_puesto: existente ? existente.id_puesto : (Date.now() + (linea.id_linea * 10000) + k),
            id_linea: linea.id_linea,
            codigo_puesto: codigo,
            ancho_m: 2.00,
            largo_m: 2.00,
            area_m2: 4.00,
            precio_tupa: existente ? existente.precio_tupa : 45.00,
            descripcion: existente ? existente.descripcion : `Puesto ferial (${linea.nombre})`,
            latitud: center.lat,
            longitud: center.lng,
            tipo_espacio: existente ? existente.tipo_espacio : 'COMERCIAL',
            acera: linea.nombre,
            estado: existente ? existente.estado : 'DISPONIBLE',
            motivo_bloqueo: existente ? existente.motivo_bloqueo : null,
            poligono: polygonLatLngs
        });
    }

    puestosAdminEditando = [...puestosOtrasLineas, ...nuevosPuestosLinea];
}

// ============================================================================
// RENDERIZADO GENERAL: MANIPULACIÓN TIPO WORD Y DIBUJO DE POLÍGONOS
// ============================================================================
function renderizarTodoEnMapaAdmin() {
    if (!adminMap || !adminPolylineLayer || !adminMarkersLayer) return;

    adminPolylineLayer.clearLayers();
    adminMarkersLayer.clearLayers();

    // 1. Dibujar todas las líneas trazadas con sus manijas interactivas estilo Word
    lineasFeria.forEach(linea => {
        const esSeleccionada = (linea.id_linea === idLineaSeleccionada);
        const colorLinea = esSeleccionada ? '#2563EB' : '#64748B';

        // Eje central discontinuo azul (cruza el centro de los puestos)
        const polylineEje = L.polyline([linea.pA, linea.pB], {
            color: colorLinea,
            weight: 4,
            dashArray: '8, 8',
            opacity: 0.95
        }).addTo(adminPolylineLayer);

        // Pin Draggable Punto A (extremo de estiramiento/rotación) - Círculo negro minimalista
        const markerA = L.marker(linea.pA, {
            draggable: true,
            icon: L.divIcon({
                className: 'pin-handle-wrapper',
                html: `<div class="pin-circulo-negro" title="Extremo Inicio (Arrastrar para ajustar)"></div>`,
                iconSize: [18, 18],
                iconAnchor: [9, 9]
            })
        }).addTo(adminPolylineLayer);

        markerA.on('dragstart', () => {
            seleccionarLinea(linea.id_linea);
        });

        markerA.on('drag', (e) => {
            linea.pA = e.target.getLatLng();
            polylineEje.setLatLngs([linea.pA, linea.pB]);
        });

        markerA.on('dragend', (e) => {
            linea.pA = e.target.getLatLng();
            regenerarPuestosDeLinea(linea);
            renderizarTodoEnMapaAdmin();
            actualizarInfoLineaSeleccionada();
        });

        // Pin Draggable Punto B (extremo de estiramiento/rotación) - Círculo negro minimalista
        const markerB = L.marker(linea.pB, {
            draggable: true,
            icon: L.divIcon({
                className: 'pin-handle-wrapper',
                html: `<div class="pin-circulo-negro" title="Extremo Fin (Arrastrar para ajustar)"></div>`,
                iconSize: [18, 18],
                iconAnchor: [9, 9]
            })
        }).addTo(adminPolylineLayer);

        markerB.on('dragstart', () => {
            seleccionarLinea(linea.id_linea);
        });

        markerB.on('drag', (e) => {
            linea.pB = e.target.getLatLng();
            polylineEje.setLatLngs([linea.pA, linea.pB]);
        });

        markerB.on('dragend', (e) => {
            linea.pB = e.target.getLatLng();
            regenerarPuestosDeLinea(linea);
            renderizarTodoEnMapaAdmin();
            actualizarInfoLineaSeleccionada();
        });
    });

    // 2. Renderizar todos los polígonos geométricos de puestos
    puestosAdminEditando.forEach(p => {
        if (!p.poligono) return;

        let fillColor = '#86EFAC';
        let borderColor = '#15803D';
        let borderWidth = 2;
        let dashArray = null;

        if (p.tipo_espacio === 'DEFENSA_CIVIL' || (p.estado === 'BLOQUEADO' && p.motivo_bloqueo && p.motivo_bloqueo.includes('CENEPRED'))) {
            fillColor = '#FCA5A5';
            borderColor = '#DC2626';
            borderWidth = 2.5;
        } else if (p.tipo_espacio === 'INTERSECCION') {
            fillColor = '#E2E8F0';
            borderColor = '#64748B';
            dashArray = '4, 4';
        } else if (p.estado === 'RESERVADO') {
            fillColor = '#FB923C';
            borderColor = '#EA580C';
            borderWidth = 2.5;
        } else if (p.estado === 'AUTORIZADO') {
            fillColor = '#F87171';
            borderColor = '#DC2626';
            borderWidth = 2.5;
        } else if (p.estado === 'BLOQUEADO') {
            fillColor = '#FCA5A5';
            borderColor = '#DC2626';
        }

        const polygon = L.polygon(p.poligono, {
            color: borderColor,
            fillColor: fillColor,
            fillOpacity: 0.85,
            weight: borderWidth,
            dashArray: dashArray,
            className: 'leaflet-puesto-polygon'
        });

        const precio = Number(p.precio_tupa || 45).toFixed(0);
        const esOcupadoAdmin = (p.estado === 'RESERVADO' || p.estado === 'AUTORIZADO') && p.asignado_a && p.asignado_a.nombre_completo;
        const bloqueAsignadoAdmin = esOcupadoAdmin
            ? `<div style="margin:5px 0 3px; padding:4px 7px; border-radius:6px; background:${p.estado === 'AUTORIZADO' ? 'rgba(16,185,129,0.18)' : 'rgba(245,158,11,0.18)'}; border:1px solid ${p.estado === 'AUTORIZADO' ? 'rgba(52,211,153,0.45)' : 'rgba(251,191,36,0.45)'};">
                    <span style="font-size:10px; text-transform:uppercase; letter-spacing:0.03em; color:${p.estado === 'AUTORIZADO' ? '#6EE7B7' : '#FCD34D'}; display:block;">Asignado a:</span>
                    <strong style="color:#FFFFFF;">${escaparHtmlSeguro(p.asignado_a.nombre_completo)}</strong>
                    ${p.asignado_a.dni ? `<br><span style="font-size:10px; color:#CBD5E1;">DNI: ${escaparHtmlSeguro(p.asignado_a.dni)}</span>` : ''}
               </div>`
            : '';

        polygon.bindTooltip(`
            <strong>${p.codigo_puesto}</strong> (${p.tipo_espacio})<br>
            Dimensiones: ${p.ancho_m}m × ${p.largo_m}m (${p.area_m2}m²)<br>
            ${p.tipo_espacio === 'COMERCIAL' ? `Tarifa TUPA: <strong>S/ ${precio}.00</strong><br>` : ''}
            Estado: <strong>${p.estado}</strong><br>
            ${bloqueAsignadoAdmin}
            <small style="color:#93C5FD;">(Haz clic para ver ficha / editar)</small>
        `, { direction: 'top', className: 'puesto-geo-tooltip' });

        polygon.on('click', () => {
            if (modoEditorActual !== 'ESTAMPAR_PUESTO') {
                abrirModalFichaCasilleroAdmin(p);
            }
        });

        adminMarkersLayer.addLayer(polygon);
    });

    actualizarMetricasAdminEditor();
}

function actualizarSelectorLineasUI() {
    if (!selectLineaActiva) return;
    selectLineaActiva.innerHTML = '';

    if (lineasFeria.length === 0) {
        if (toolbarSelectorLineas) toolbarSelectorLineas.classList.add('hidden');
        if (toolbarControlesCantidad) toolbarControlesCantidad.classList.add('hidden');
        return;
    }

    if (toolbarSelectorLineas) toolbarSelectorLineas.classList.remove('hidden');
    if (toolbarControlesCantidad) toolbarControlesCantidad.classList.remove('hidden');

    lineasFeria.forEach(l => {
        const opt = document.createElement('option');
        opt.value = l.id_linea;
        opt.innerText = `${l.nombre} (${l.cantidadPuestos} puestos)`;
        if (l.id_linea === idLineaSeleccionada) opt.selected = true;
        selectLineaActiva.appendChild(opt);
    });

    actualizarInfoLineaSeleccionada();
}

function actualizarInfoLineaSeleccionada() {
    const linea = lineasFeria.find(l => l.id_linea === idLineaSeleccionada) || lineasFeria[0];
    if (!linea) return;

    if (inputCantidadPuestosLinea) inputCantidadPuestosLinea.value = linea.cantidadPuestos;
    if (infoTrazadoMetros) infoTrazadoMetros.innerText = `${linea.longitudMetros ? linea.longitudMetros.toFixed(1) : '0.0'} m`;
}

function seleccionarLinea(idLinea) {
    idLineaSeleccionada = idLinea;
    if (selectLineaActiva) selectLineaActiva.value = idLinea;
    actualizarInfoLineaSeleccionada();
    renderizarTodoEnMapaAdmin();
}

// ============================================================================
// MODO ESTAMPADO MAGNÉTICO DE PUESTO INDIVIDUAL (CURSOR FANTASMA 2x2M)
// ============================================================================
function calcularCuadradoIndividualMercator(latlng, geom, ladoMetros = 2.0) {
    const ptLL = L.latLng(latlng);
    const mC = L.CRS.EPSG3857.project(ptLL);
    const mercPerMeter = geom ? geom.mercPerMeter : (1 / Math.cos(ptLL.lat * Math.PI / 180));
    const h = (ladoMetros / 2) * mercPerMeter;

    const ux = geom ? geom.ux : 1;
    const uy = geom ? geom.uy : 0;
    const vx = geom ? geom.vx : 0;
    const vy = geom ? geom.vy : 1;

    const corners = [
        [-h, -h],
        [ h, -h],
        [ h,  h],
        [-h,  h]
    ];

    return corners.map(([s, w]) => {
        const ll = L.CRS.EPSG3857.unproject(L.point(
            mC.x + s * ux + w * vx,
            mC.y + s * uy + w * vy
        ));
        return [Number(ll.lat.toFixed(8)), Number(ll.lng.toFixed(8))];
    });
}

function actualizarGhostSquareStamp(latlng) {
    if (!adminMap) return;

    let geom = null;
    for (const l of lineasFeria) {
        const dA = latlng.distanceTo(l.pA);
        const dB = latlng.distanceTo(l.pB);
        const center = L.latLng((l.pA.lat + l.pB.lat) / 2, (l.pA.lng + l.pB.lng) / 2);
        if (dA < 35 || dB < 35 || latlng.distanceTo(center) < 35) {
            geom = calcularGeometriaCalle(l.pA, l.pB);
            break;
        }
    }

    const polyCoords = calcularCuadradoIndividualMercator(latlng, geom, 2.0);

    if (!ghostPolygonStamp) {
        ghostPolygonStamp = L.polygon(polyCoords, {
            color: '#15803D',
            fillColor: '#86EFAC',
            fillOpacity: 0.6,
            weight: 2,
            dashArray: '4, 4'
        }).addTo(adminMap);
    } else {
        ghostPolygonStamp.setLatLngs(polyCoords);
    }
}

function estamparPuestoIndividualEnCoord(latlng) {
    let geom = null;
    for (const l of lineasFeria) {
        const dA = latlng.distanceTo(l.pA);
        const dB = latlng.distanceTo(l.pB);
        const center = L.latLng((l.pA.lat + l.pB.lat) / 2, (l.pA.lng + l.pB.lng) / 2);
        if (dA < 35 || dB < 35 || latlng.distanceTo(center) < 35) {
            geom = calcularGeometriaCalle(l.pA, l.pB);
            break;
        }
    }

    const polyCoords = calcularCuadradoIndividualMercator(latlng, geom, 2.0);

    const correlativo = String(puestosAdminEditando.length + 1).padStart(2, '0');
    const codigo = `MC-IND-${correlativo}`;

    const nuevoPuesto = {
        id_puesto: Date.now() + Math.floor(Math.random() * 1000),
        id_linea: null,
        codigo_puesto: codigo,
        ancho_m: 2.00,
        largo_m: 2.00,
        area_m2: 4.00,
        precio_tupa: 45.00,
        descripcion: 'Puesto individual asignado',
        latitud: latlng.lat,
        longitud: latlng.lng,
        tipo_espacio: 'COMERCIAL',
        acera: 'INDIVIDUAL',
        estado: 'DISPONIBLE',
        motivo_bloqueo: null,
        poligono: polyCoords
    };

    puestosAdminEditando.push(nuevoPuesto);

    activarModoEditor('EDITAR_LINEA');
    renderizarTodoEnMapaAdmin();
    mostrarNotificacion(`Casillero individual ${codigo} fijado en el plano.`);
}

function actualizarMetricasAdminEditor() {
    const total = puestosAdminEditando.length;
    const comerciales = puestosAdminEditando.filter(p => p.tipo_espacio === 'COMERCIAL' && p.estado === 'DISPONIBLE').length;
    const reservados = puestosAdminEditando.filter(p => p.estado === 'RESERVADO').length;
    const autorizados = puestosAdminEditando.filter(p => p.estado === 'AUTORIZADO').length;
    const noComerciales = puestosAdminEditando.filter(p => p.tipo_espacio === 'INTERSECCION' || p.tipo_espacio === 'DEFENSA_CIVIL' || p.estado === 'BLOQUEADO').length;

    if (document.getElementById('metrica-total-puestos')) document.getElementById('metrica-total-puestos').innerText = total;
    if (document.getElementById('metrica-disponibles')) document.getElementById('metrica-disponibles').innerText = comerciales;
    if (document.getElementById('metrica-reservados')) document.getElementById('metrica-reservados').innerText = reservados;
    if (document.getElementById('metrica-autorizados')) document.getElementById('metrica-autorizados').innerText = autorizados;
    if (document.getElementById('metrica-bloqueados')) document.getElementById('metrica-bloqueados').innerText = noComerciales;

    renderizarPanelReservasAdminEditor();
}

function renderizarPanelReservasAdminEditor() {
    const panel = document.getElementById('admin-reservas-feria-panel');
    const lista = document.getElementById('admin-reservas-lista');
    const badge = document.getElementById('admin-reservas-count-badge');
    if (!panel || !lista) return;

    const ocupados = puestosAdminEditando.filter(p => p.estado === 'RESERVADO' || p.estado === 'AUTORIZADO');
    if (ocupados.length === 0) {
        panel.classList.add('hidden');
        lista.innerHTML = '';
        return;
    }

    panel.classList.remove('hidden');
    if (badge) badge.innerText = `${ocupados.length} ${ocupados.length === 1 ? 'Puesto' : 'Puestos'}`;
    lista.innerHTML = '';

    const token = (sesionActiva && sesionActiva.token) ? sesionActiva.token : '';

    ocupados.forEach(p => {
        const card = document.createElement('div');
        card.className = `admin-reserva-item ${p.estado === 'AUTORIZADO' ? 'is-autorizado' : 'is-reservado'}`;
        card.innerHTML = `
            <div class="admin-reserva-info">
                <div class="admin-reserva-top">
                    <strong class="admin-reserva-codigo">${p.codigo_puesto}</strong>
                    <span class="admin-reserva-estado">${p.estado}</span>
                </div>
                <div class="admin-reserva-titular">Consultando comerciante...</div>
            </div>
            <div class="admin-reserva-actions">
                <button type="button" class="btn-admin-ubicar-puesto">Ubicar en mapa</button>
                <button type="button" class="btn-admin-poner-verde">Poner Disponible (Verde)</button>
            </div>
        `;

        const elEstado = card.querySelector('.admin-reserva-estado');
        const elTitular = card.querySelector('.admin-reserva-titular');

        if (p.id_puesto && token) {
            fetch(`/api/catastro/puestos/${p.id_puesto}/reserva`, {
                headers: { 'Authorization': `Bearer ${token}` }
            })
                .then(r => r.json())
                .then(d => {
                    if (d.ok && d.data) {
                        if (elEstado) {
                            elEstado.innerText = d.data.estado_reserva === 'PENDIENTE_PAGO'
                                ? 'RESERVADO (Sin voucher aún)'
                                : d.data.estado_reserva;
                        }
                        if (elTitular) {
                            elTitular.innerHTML = `<strong>${d.data.comerciante_nombre}</strong> &bull; DNI: ${d.data.comerciante_dni} &bull; Cel: ${d.data.comerciante_telefono}`;
                        }
                    } else if (elTitular) {
                        elTitular.innerText = `Puesto en estado ${p.estado}`;
                    }
                })
                .catch(() => {
                    if (elNombreRes) elNombreRes.innerText = 'Reserva activa en el puesto';
                });
        }

        const btnUbicar = card.querySelector('.btn-admin-ubicar-puesto');
        if (btnUbicar) {
            btnUbicar.onclick = () => {
                if (adminMap && p.latitud && p.longitud) {
                    adminMap.setView([p.latitud, p.longitud], 20, { animate: true });
                }
                abrirModalFichaCasilleroAdmin(p);
            };
        }

        const btnLiberar = card.querySelector('.btn-admin-poner-verde');
        if (btnLiberar) {
            btnLiberar.onclick = async () => {
                const confirmado = await solicitarConfirmacionUI({
                    titulo: `¿Poner disponible el puesto ${p.codigo_puesto}?`,
                    chip: 'Gestión de Catastro',
                    mensaje: 'Se cancelará la reserva del comerciante (aunque no haya subido voucher) y el puesto volverá a estar en verde (DISPONIBLE).',
                    textoConfirmar: 'Sí, Poner en Verde',
                    textoCancelar: 'Cancelar',
                    variante: 'warning'
                });
                if (!confirmado) return;

                try {
                    const res = await fetch(`/api/catastro/puestos/${p.id_puesto}/liberar`, {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    const data = await res.json();
                    if (!res.ok || !data.ok) {
                        mostrarNotificacion(data.error || 'No se pudo liberar el puesto.', true);
                        return;
                    }
                    p.estado = 'DISPONIBLE';
                    p.tipo_espacio = 'COMERCIAL';
                    p.motivo_bloqueo = null;
                    renderizarTodoEnMapaAdmin();
                    actualizarMetricasAdminEditor();
                    mostrarNotificacion(data.mensaje || `Puesto ${p.codigo_puesto} vuelto a disponible (verde).`);
                } catch (_) {
                    mostrarNotificacion('Error de conexión al intentar liberar el puesto.', true);
                }
            };
        }

        lista.appendChild(card);
    });
}

// ============================================================================
// MODAL FICHA TÉCNICA DEL CASILLERO (ADMIN): DESPLEGABLE DE TIPO DE ESPACIO
// ============================================================================
function abrirModalFichaCasilleroAdmin(puesto) {
    puestoEditandoAdmin = puesto;

    fichaAdminCodigo.innerText = puesto.codigo_puesto;
    fichaAdminEstado.innerText = puesto.estado;
    fichaAdminEstado.className = `tag-estado-ficha badge-${puesto.estado.toLowerCase()}`;

    // Desplegable de Tipo de Espacio (Comercial / Intersección / Defensa Civil)
    fichaAdminTipoEspacio.value = puesto.tipo_espacio || 'COMERCIAL';
    fichaAdminInputCodigo.value = puesto.codigo_puesto;
    fichaAdminInputPrecio.value = puesto.precio_tupa || 45.00;
    fichaAdminInputDesc.value = puesto.descripcion || '';

    const reservaBox = document.getElementById('ficha-admin-reserva-box');
    const btnLiberar = document.getElementById('btn-ficha-admin-liberar');
    const esOcupado = puesto.estado === 'RESERVADO' || puesto.estado === 'AUTORIZADO';

    if (reservaBox) reservaBox.classList.toggle('hidden', !esOcupado);
    if (btnLiberar) btnLiberar.classList.toggle('hidden', !esOcupado);

    if (esOcupado && reservaBox) {
        const elEstadoRes = document.getElementById('ficha-admin-reserva-estado');
        const elNombreRes = document.getElementById('ficha-admin-reserva-nombre');
        const elDniRes = document.getElementById('ficha-admin-reserva-dni');
        const elTelRes = document.getElementById('ficha-admin-reserva-tel');
        if (elEstadoRes) elEstadoRes.innerText = puesto.estado;
        if (elNombreRes) elNombreRes.innerText = (puesto.asignado_a && puesto.asignado_a.nombre_completo) ? puesto.asignado_a.nombre_completo : 'Consultando titular...';
        if (elDniRes) elDniRes.innerText = (puesto.asignado_a && puesto.asignado_a.dni) ? puesto.asignado_a.dni : '-';
        if (elTelRes) elTelRes.innerText = (puesto.asignado_a && puesto.asignado_a.telefono) ? puesto.asignado_a.telefono : '-';

        const token = (sesionActiva && sesionActiva.token) ? sesionActiva.token : '';
        if (puesto.id_puesto && token) {
            fetch(`/api/catastro/puestos/${puesto.id_puesto}/reserva`, {
                headers: { 'Authorization': `Bearer ${token}` }
            })
                .then(r => r.json())
                .then(d => {
                    if (d.ok && d.data) {
                        const etiquetaEstado = d.data.estado_reserva === 'PENDIENTE_PAGO'
                            ? 'RESERVADO (Sin voucher aún)'
                            : d.data.estado_reserva;
                        if (elEstadoRes) elEstadoRes.innerText = etiquetaEstado;
                        if (elNombreRes) elNombreRes.innerText = d.data.comerciante_nombre || '-';
                        if (elDniRes) elDniRes.innerText = d.data.comerciante_dni || '-';
                        if (elTelRes) elTelRes.innerText = d.data.comerciante_telefono || '-';
                    } else if (elNombreRes) {
                        elNombreRes.innerText = 'Reserva registrada en catastro';
                    }
                })
                .catch(() => {
                    if (elNombreRes) elNombreRes.innerText = 'Reserva activa en el puesto';
                });
        }
    }

    actualizarVisibilidadCamposFichaAdmin();
    modalFichaAdmin.classList.remove('hidden');
}

function actualizarVisibilidadCamposFichaAdmin() {
    const tipo = fichaAdminTipoEspacio.value;
    if (tipo === 'COMERCIAL') {
        fichaBoxComercial.classList.remove('hidden');
    } else {
        // En intersección o defensa civil, ocultar campos de precio comercial
        fichaBoxComercial.classList.add('hidden');
    }
}

function configurarEventosFichaAdmin() {
    if (fichaAdminTipoEspacio) {
        fichaAdminTipoEspacio.onchange = actualizarVisibilidadCamposFichaAdmin;
    }

    if (btnCerrarFichaAdmin) {
        btnCerrarFichaAdmin.onclick = () => modalFichaAdmin.classList.add('hidden');
    }

    if (btnFichaAdminGuardar) {
        btnFichaAdminGuardar.onclick = () => {
            if (!puestoEditandoAdmin) return;

            const tipo = fichaAdminTipoEspacio.value;
            puestoEditandoAdmin.tipo_espacio = tipo;
            puestoEditandoAdmin.codigo_puesto = fichaAdminInputCodigo.value.trim() || puestoEditandoAdmin.codigo_puesto;

            if (tipo === 'COMERCIAL') {
                puestoEditandoAdmin.precio_tupa = parseFloat(fichaAdminInputPrecio.value) || 45.00;
                puestoEditandoAdmin.descripcion = fichaAdminInputDesc.value.trim() || 'Puesto comercial 2.00 m x 2.00 m';
                if (puestoEditandoAdmin.estado !== 'RESERVADO' && puestoEditandoAdmin.estado !== 'AUTORIZADO') {
                    puestoEditandoAdmin.estado = 'DISPONIBLE';
                }
                puestoEditandoAdmin.motivo_bloqueo = null;
            } else if (tipo === 'INTERSECCION') {
                puestoEditandoAdmin.descripcion = 'Paso Peatonal / Intersección de Vía Libre';
                puestoEditandoAdmin.estado = 'BLOQUEADO';
                puestoEditandoAdmin.motivo_bloqueo = 'Paso Peatonal Libre';
            } else if (tipo === 'DEFENSA_CIVIL') {
                puestoEditandoAdmin.descripcion = 'Zona de Seguridad Defensa Civil / CENEPRED';
                puestoEditandoAdmin.estado = 'BLOQUEADO';
                puestoEditandoAdmin.motivo_bloqueo = 'Hidrante / Evacuación CENEPRED';
            }

            modalFichaAdmin.classList.add('hidden');
            renderizarTodoEnMapaAdmin();
            actualizarMetricasAdminEditor();
            mostrarNotificacion(`Casillero ${puestoEditandoAdmin.codigo_puesto} actualizado.`);
        };
    }

    const btnFichaAdminLiberar = document.getElementById('btn-ficha-admin-liberar');
    if (btnFichaAdminLiberar) {
        btnFichaAdminLiberar.onclick = async () => {
            if (!puestoEditandoAdmin) return;
            const confirmado = await solicitarConfirmacionUI({
                titulo: `¿Liberar el puesto ${puestoEditandoAdmin.codigo_puesto}?`,
                chip: 'Gestión de Catastro',
                mensaje: 'Se cancelará la reserva activa del comerciante (haya subido o no comprobante) y el puesto volverá a estar DISPONIBLE (verde) para otros comerciantes.',
                textoConfirmar: 'Sí, Volver a Verde',
                textoCancelar: 'Cancelar',
                variante: 'warning'
            });
            if (!confirmado) return;

            try {
                const token = (sesionActiva && sesionActiva.token) ? sesionActiva.token : '';
                const res = await fetch(`/api/catastro/puestos/${puestoEditandoAdmin.id_puesto}/liberar`, {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await res.json();
                if (!res.ok || !data.ok) {
                    mostrarNotificacion(data.error || 'No se pudo liberar el puesto.', true);
                    return;
                }

                puestoEditandoAdmin.estado = 'DISPONIBLE';
                puestoEditandoAdmin.tipo_espacio = 'COMERCIAL';
                puestoEditandoAdmin.motivo_bloqueo = null;
                modalFichaAdmin.classList.add('hidden');
                renderizarTodoEnMapaAdmin();
                actualizarMetricasAdminEditor();
                mostrarNotificacion(data.mensaje || `Puesto ${puestoEditandoAdmin.codigo_puesto} liberado (DISPONIBLE).`);
            } catch (_) {
                mostrarNotificacion('Error de conexión al intentar liberar el puesto.', true);
            }
        };
    }

    const btnRefrescarPlanoAdmin = document.getElementById('btn-admin-refrescar-plano');
    if (btnRefrescarPlanoAdmin) {
        btnRefrescarPlanoAdmin.onclick = async () => {
            if (!feriaEnEdicion) return;
            try {
                const res = await fetch(`/api/catastro/ferias/${feriaEnEdicion.id_feria}`);
                const data = await res.json();
                if (data.ok && data.data && Array.isArray(data.data.puestos)) {
                    puestosAdminEditando = data.data.puestos.map(p => ({ ...p }));
                    renderizarTodoEnMapaAdmin();
                    actualizarMetricasAdminEditor();
                    mostrarNotificacion('Estados de reserva actualizados en el mapa.');
                }
            } catch (_) {
                mostrarNotificacion('No se pudo actualizar el estado del plano.', true);
            }
        };
    }

    if (btnFichaAdminEliminar) {
        btnFichaAdminEliminar.onclick = () => {
            if (!puestoEditandoAdmin) return;

            if (puestoEditandoAdmin.estado === 'RESERVADO' || puestoEditandoAdmin.estado === 'AUTORIZADO') {
                mostrarNotificacion('No se puede eliminar un casillero que ya cuenta con una reserva activa o autorización.', true);
                return;
            }

            const idx = puestosAdminEditando.findIndex(p => p.id_puesto === puestoEditandoAdmin.id_puesto);
            if (idx !== -1) {
                puestosAdminEditando.splice(idx, 1);
            }

            modalFichaAdmin.classList.add('hidden');
            renderizarTodoEnMapaAdmin();
            actualizarMetricasAdminEditor();
            mostrarNotificacion('Casillero eliminado del plano.');
        };
    }
}

// Guardar y Publicar Plano de la Feria
async function guardarPlanoFeriaEnServidor() {
    if (!feriaEnEdicion) return;

    btnGuardarPlanoFeria.disabled = true;
    const lblGuardar = document.getElementById('lbl-guardar-plano-feria');
    if (lblGuardar) {
        lblGuardar.innerText = 'Publicando Plano...';
    } else {
        btnGuardarPlanoFeria.innerText = 'Publicando Plano...';
    }

    try {
        const lineasArray = lineasFeria.map(l => ({
            id_linea: l.id_linea,
            nombre: l.nombre,
            pA: { lat: l.pA.lat, lng: l.pA.lng },
            pB: { lat: l.pB.lat, lng: l.pB.lng },
            cantidadPuestos: l.cantidadPuestos,
            longitudMetros: l.longitudMetros
        }));

        let trazadoArray = [];
        if (lineasFeria.length > 0) {
            trazadoArray = [
                [lineasFeria[0].pA.lat, lineasFeria[0].pA.lng],
                [lineasFeria[0].pB.lat, lineasFeria[0].pB.lng]
            ];
        }

        const res = await fetch(`/api/catastro/ferias/${feriaEnEdicion.id_feria}/plano`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${sesionActiva.token}`
            },
            body: JSON.stringify({
                trazado_linea: trazadoArray,
                lineas: lineasArray,
                puestos: puestosAdminEditando,
                publicada: true
            })
        });

        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || 'Error al guardar el plano.');

        mostrarNotificacion(`¡Feria '${feriaEnEdicion.nombre}' guardada y publicada oficialmente!`);

        // Regresar al tablero de ferias
        adminViewEditor.classList.add('hidden');
        adminViewTablero.classList.remove('hidden');
        await cargarTableroFeriasAdmin();
    } catch (err) {
        mostrarNotificacion(err.message, true);
    } finally {
        btnGuardarPlanoFeria.disabled = false;
        const lblGuardar = document.getElementById('lbl-guardar-plano-feria');
        if (lblGuardar) {
            lblGuardar.innerText = 'Guardar y Publicar Plano';
        } else {
            btnGuardarPlanoFeria.innerText = 'Guardar y Publicar Plano';
        }
    }
}

// ============================================================================
// MODAL ASISTENTE: CREAR NUEVA FERIA MUNICIPAL (ESTADO BORRADOR)
// ============================================================================
window.abrirModalCrearFeria = function () {
    if (!modalWizardFeria) return;
    formCrearFeriaModal.reset();

    const hoy = new Date();
    const fechaFin = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000);
    wizFechaInicio.value = hoy.toISOString().split('T')[0];
    wizFechaFin.value = fechaFin.toISOString().split('T')[0];

    // Variable de imagen local para la nueva feria (solo si el usuario sube un archivo)
    window.imagenFeriaSubida = '';

    const emptyUploadBox = document.getElementById('wiz-upload-empty');
    const filledUploadBox = document.getElementById('wiz-upload-filled');
    const imgPreview = document.getElementById('wiz-img-preview');
    const inputImgFile = document.getElementById('wiz-imagen-file');
    const filenameSpan = document.getElementById('wiz-upload-filename');

    if (emptyUploadBox) emptyUploadBox.classList.remove('hidden');
    if (filledUploadBox) filledUploadBox.classList.add('hidden');
    if (imgPreview) imgPreview.removeAttribute('src');
    if (inputImgFile) inputImgFile.value = '';
    if (filenameSpan) filenameSpan.innerText = '';

    modalWizardFeria.classList.remove('hidden');
};

function configurarModalCrearFeria() {
    if (btnCrearFeriaGrande) {
        btnCrearFeriaGrande.onclick = window.abrirModalCrearFeria;
    }

    const cerrarWizard = () => {
        if (modalWizardFeria) modalWizardFeria.classList.add('hidden');
    };

    if (btnCerrarWizard) btnCerrarWizard.onclick = cerrarWizard;
    if (btnCancelarWizard1) btnCancelarWizard1.onclick = cerrarWizard;

    // Configuración exclusiva de Subida Local de Imagen (o sin imagen)
    const inputImgFile = document.getElementById('wiz-imagen-file');
    const btnSubirImg = document.getElementById('btn-cambiar-imagen-file');
    const btnReemplazarImg = document.getElementById('btn-reemplazar-imagen');
    const btnQuitarImg = document.getElementById('btn-quitar-imagen');
    const imgPreview = document.getElementById('wiz-img-preview');
    const emptyUploadBox = document.getElementById('wiz-upload-empty');
    const filledUploadBox = document.getElementById('wiz-upload-filled');
    const filenameSpan = document.getElementById('wiz-upload-filename');

    const dispararSelectorArchivo = () => {
        if (inputImgFile) inputImgFile.click();
    };

    if (btnSubirImg) btnSubirImg.onclick = dispararSelectorArchivo;
    if (btnReemplazarImg) btnReemplazarImg.onclick = dispararSelectorArchivo;

    const uploadBoxContainer = document.getElementById('wiz-upload-box');

    const cargarArchivoPortadaFeria = (file) => {
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            mostrarNotificacion('Seleccione un archivo de imagen válido (PNG, JPG o WebP).', true);
            return;
        }
        if (file.size > 8 * 1024 * 1024) {
            mostrarNotificacion('La imagen seleccionada supera el límite de 8 MB.', true);
            return;
        }
        const reader = new FileReader();
        reader.onload = (evt) => {
            window.imagenFeriaSubida = evt.target.result;
            if (imgPreview) imgPreview.src = window.imagenFeriaSubida;
            if (filenameSpan) filenameSpan.innerText = file.name;
            if (emptyUploadBox) emptyUploadBox.classList.add('hidden');
            if (filledUploadBox) filledUploadBox.classList.remove('hidden');
            mostrarNotificacion('Fotografía de portada lista.');
        };
        reader.readAsDataURL(file);
    };

    if (btnQuitarImg) {
        btnQuitarImg.onclick = (e) => {
            e.stopPropagation();
            window.imagenFeriaSubida = '';
            if (inputImgFile) inputImgFile.value = '';
            if (imgPreview) imgPreview.removeAttribute('src');
            if (filenameSpan) filenameSpan.innerText = '';
            if (emptyUploadBox) emptyUploadBox.classList.remove('hidden');
            if (filledUploadBox) filledUploadBox.classList.add('hidden');
            mostrarNotificacion('Portada retirada. La feria se creará sin fotografía.');
        };
    }

    if (uploadBoxContainer) {
        uploadBoxContainer.ondragover = (e) => {
            e.preventDefault();
            uploadBoxContainer.classList.add('drag-active');
        };
        uploadBoxContainer.ondragleave = (e) => {
            e.preventDefault();
            uploadBoxContainer.classList.remove('drag-active');
        };
        uploadBoxContainer.ondrop = (e) => {
            e.preventDefault();
            uploadBoxContainer.classList.remove('drag-active');
            const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
            if (file) cargarArchivoPortadaFeria(file);
        };
    }

    if (inputImgFile) {
        inputImgFile.onchange = (e) => {
            const file = e.target.files && e.target.files[0];
            cargarArchivoPortadaFeria(file);
        };
    }

    const CONECTORES_MIN = new Set(['a', 'al', 'de', 'del', 'en', 'y', 'o', 'por', 'para', 'con']);
    const capitalizarTextoEspanol = (texto, esEnVivo = false) => {
        const base = esEnVivo ? String(texto || '') : String(texto || '').trim().replace(/\s+/g, ' ');
        if (!base) return '';
        const partes = base.split(' ');
        return partes.map((pal, idx) => {
            if (!pal || /^[-.,()/]+$/.test(pal)) return pal;
            if (/^[A-ZÁÉÍÓÚÜÑ0-9.-]{2,6}$/.test(pal) && /[A-ZÁÉÍÓÚÜÑ]/.test(pal) && !/[a-záéíóúüñ]/.test(pal)) {
                return pal;
            }
            const lower = pal.toLowerCase();
            if (idx > 0 && CONECTORES_MIN.has(lower)) return lower;
            return lower.replace(/[a-záéíóúüñ]/i, ch => ch.toUpperCase());
        }).join(' ');
    };

    const aplicarTransformacionConCursor = (inputEl, transformador) => {
        const pos = inputEl.selectionStart;
        const nuevo = transformador(inputEl.value);
        if (inputEl.value !== nuevo) {
            const diff = inputEl.value.length - nuevo.length;
            inputEl.value = nuevo;
            if (typeof pos === 'number') {
                const nuevaPos = Math.max(0, pos - Math.max(0, diff));
                inputEl.setSelectionRange(nuevaPos, nuevaPos);
            }
        }
    };

    if (wizFeriaNombre) {
        wizFeriaNombre.addEventListener('input', () => {
            aplicarTransformacionConCursor(wizFeriaNombre, (val) => {
                const filtrado = val.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9\s.,()\-°]/g, '');
                return capitalizarTextoEspanol(filtrado, true);
            });
        });
        wizFeriaNombre.addEventListener('blur', () => {
            wizFeriaNombre.value = capitalizarTextoEspanol(wizFeriaNombre.value, false);
        });
    }

    if (wizFeriaOrdenanza) {
        wizFeriaOrdenanza.addEventListener('input', () => {
            aplicarTransformacionConCursor(wizFeriaOrdenanza, (val) =>
                val.toUpperCase().replace(/[^A-Z0-9-]/g, '')
            );
        });
    }

    if (wizFeriaUbicacion) {
        wizFeriaUbicacion.addEventListener('input', () => {
            aplicarTransformacionConCursor(wizFeriaUbicacion, (val) => {
                const filtrado = val.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9\s.,\-°/]/g, '');
                return capitalizarTextoEspanol(filtrado, true);
            });
        });
        wizFeriaUbicacion.addEventListener('blur', () => {
            wizFeriaUbicacion.value = capitalizarTextoEspanol(wizFeriaUbicacion.value, false);
        });
    }

    if (formCrearFeriaModal) {
        formCrearFeriaModal.onsubmit = async (e) => {
            e.preventDefault();

            const nombre = capitalizarTextoEspanol(wizFeriaNombre.value);
            const ordenanza = wizFeriaOrdenanza.value.trim().toUpperCase().replace(/\s+/g, '-');
            const inicio = wizFechaInicio.value;
            const fin = wizFechaFin.value;
            const giro = (wizFeriaGiro && wizFeriaGiro.value) ? wizFeriaGiro.value : 'MULTISECTORIAL';
            const ubicacion = capitalizarTextoEspanol(wizFeriaUbicacion.value);
            const desc = wizFeriaDesc.value.trim();

            wizFeriaNombre.value = nombre;
            wizFeriaOrdenanza.value = ordenanza;
            wizFeriaUbicacion.value = ubicacion;

            if ((nombre.match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g) || []).length < 3) {
                mostrarNotificacion('Ingrese un Nombre Oficial válido (Ej: Feria Huamanga Segura - Navidad 2026).', true);
                wizFeriaNombre.focus();
                return;
            }
            if (!/^[A-Z0-9-]+$/.test(ordenanza) || !/[A-Z]/.test(ordenanza) || !/[0-9]/.test(ordenanza) || ordenanza.length < 4) {
                mostrarNotificacion('La Ordenanza Municipal debe contener letras mayúsculas, números y guiones (Ej: OM-045-2026-MPH).', true);
                wizFeriaOrdenanza.focus();
                return;
            }
            if ((ubicacion.match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g) || []).length < 3) {
                mostrarNotificacion('Ingrese una Calle o Zona Referencial válida (Ej: Av. Mariscal Cáceres cuadras 8 a 11, Jr. 28 de Julio).', true);
                wizFeriaUbicacion.focus();
                return;
            }

            // Solo se asigna imagen si el usuario subió un archivo; caso contrario se registra vacía
            const imagen = (window.imagenFeriaSubida && window.imagenFeriaSubida.trim())
                ? window.imagenFeriaSubida.trim()
                : '';

            try {
                const res = await fetch('/api/catastro/ferias', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${sesionActiva.token}`
                    },
                    body: JSON.stringify({
                        nombre,
                        ordenanza_municipal: ordenanza,
                        fecha_inicio: inicio,
                        fecha_fin: fin,
                        giro_comercial: giro,
                        ubicacion_calle: ubicacion,
                        descripcion: desc,
                        imagen_url: imagen,
                        activa: true,
                        publicada: false // Nace en borrador hasta que se confirme y publique el plano
                    })
                });

                const json = await res.json();
                if (!res.ok || !json.ok) throw new Error(json.error || 'Error al registrar la feria.');

                mostrarNotificacion(`Feria '${json.data.nombre}' registrada en borrador. Delimite los trazos en el mapa...`);
                cerrarWizard();

                // Abrir inmediatamente el editor de plano para esta nueva feria
                abrirEditorPlanoFeria(json.data);
            } catch (err) {
                mostrarNotificacion(err.message, true);
            }
        };
    }
}

// Configurar botones del editor de plano y herramientas multi-línea
function configurarBotonesEditorPlano() {
    if (btnVolverTableroAdmin) {
        btnVolverTableroAdmin.onclick = () => {
            if (adminElasticLine) {
                adminElasticLine.remove();
                adminElasticLine = null;
            }
            if (ghostPolygonStamp) {
                ghostPolygonStamp.remove();
                ghostPolygonStamp = null;
            }
            adminViewEditor.classList.add('hidden');
            adminViewTablero.classList.remove('hidden');
            cargarTableroFeriasAdmin();
            sincronizarFiltrosYReporteAdmin();
        };
    }

    // Botón Trazar Nueva Línea
    if (btnTrazarNuevaLinea) {
        btnTrazarNuevaLinea.onclick = () => {
            trazadoTemporal = [];
            activarModoEditor('TRAZAR_CALLE');
            mostrarNotificacion('Modo Trazado: Haga clic en el Punto A para iniciar la nueva hilera.');
        };
    }

    // Botón Estampar Puesto Individual
    if (btnModoEstamparPuesto) {
        btnModoEstamparPuesto.onclick = () => {
            activarModoEditor('ESTAMPAR_PUESTO');
        };
    }

    // Cancelar Estampado Individual
    if (btnCancelarEstampar) {
        btnCancelarEstampar.onclick = () => {
            activarModoEditor('EDITAR_LINEA');
        };
    }

    // Selector de Línea Activa
    if (selectLineaActiva) {
        selectLineaActiva.onchange = () => {
            seleccionarLinea(parseInt(selectLineaActiva.value, 10));
        };
    }

    // Ajuste de cantidad de puestos en vivo (Stepper + / -)
    if (btnIncrementarPuestos) {
        btnIncrementarPuestos.onclick = () => {
            const linea = lineasFeria.find(l => l.id_linea === idLineaSeleccionada);
            if (!linea) return;
            linea.cantidadPuestos = (parseInt(linea.cantidadPuestos, 10) || 1) + 1;
            if (inputCantidadPuestosLinea) inputCantidadPuestosLinea.value = linea.cantidadPuestos;
            regenerarPuestosDeLinea(linea);
            actualizarSelectorLineasUI();
            renderizarTodoEnMapaAdmin();
        };
    }

    if (btnDecrementarPuestos) {
        btnDecrementarPuestos.onclick = () => {
            const linea = lineasFeria.find(l => l.id_linea === idLineaSeleccionada);
            if (!linea || linea.cantidadPuestos <= 1) return;
            linea.cantidadPuestos = linea.cantidadPuestos - 1;
            if (inputCantidadPuestosLinea) inputCantidadPuestosLinea.value = linea.cantidadPuestos;
            regenerarPuestosDeLinea(linea);
            actualizarSelectorLineasUI();
            renderizarTodoEnMapaAdmin();
        };
    }

    if (inputCantidadPuestosLinea) {
        inputCantidadPuestosLinea.onchange = () => {
            const linea = lineasFeria.find(l => l.id_linea === idLineaSeleccionada);
            if (!linea) return;
            const nuevaCant = Math.max(1, parseInt(inputCantidadPuestosLinea.value, 10) || 1);
            linea.cantidadPuestos = nuevaCant;
            regenerarPuestosDeLinea(linea);
            actualizarSelectorLineasUI();
            renderizarTodoEnMapaAdmin();
        };
    }

    // Eliminar Línea Activa
    if (btnEliminarLineaActiva) {
        btnEliminarLineaActiva.onclick = async () => {
            const idx = lineasFeria.findIndex(l => l.id_linea === idLineaSeleccionada);
            if (idx === -1) return;
            const linea = lineasFeria[idx];

            const conf = await solicitarConfirmacionUI({
                titulo: `¿Eliminar ${linea.nombre} del plano?`,
                chip: `${linea.nombre} • ${linea.cantidadPuestos || 0} casilleros (${(linea.longitudMetros || 0).toFixed(1)} m)`,
                mensaje: 'Se retirarán del mapa este tramo y todos los casilleros proyectados sobre él. Las demás líneas de la feria no se verán afectadas.',
                textoConfirmar: 'Sí, Eliminar Línea',
                variante: 'danger'
            });
            if (!conf) return;

            // Eliminar puestos asociados
            puestosAdminEditando = puestosAdminEditando.filter(p => p.id_linea !== linea.id_linea);
            lineasFeria.splice(idx, 1);

            if (lineasFeria.length > 0) {
                idLineaSeleccionada = lineasFeria[0].id_linea;
                actualizarSelectorLineasUI();
            } else {
                idLineaSeleccionada = null;
                activarModoEditor('TRAZAR_CALLE');
                actualizarSelectorLineasUI();
            }

            renderizarTodoEnMapaAdmin();
            mostrarNotificacion(`${linea.nombre} eliminada.`);
        };
    }

    if (btnGuardarPlanoFeria) {
        btnGuardarPlanoFeria.onclick = guardarPlanoFeriaEnServidor;
    }
}

// ============================================================================
// EXPERIENCIA DEL COMERCIANTE: CATÁLOGO DE FERIAS Y RESERVA EN PLANO
// ============================================================================
async function cargarCatalogoFeriasComerciante() {
    if (!comercianteCatalogoGrid) return;
    comercianteCatalogoGrid.innerHTML = '<div style="padding:20px; color:var(--muni-gray);">Cargando catálogo de ferias...</div>';

    try {
        const res = await fetch('/api/catastro/ferias?solo_publicadas=true');
        const json = await res.json();
        if (!json.ok || !json.data) return;

        feriasCache = json.data;
        comercianteCatalogoGrid.innerHTML = '';

        if (feriasCache.length === 0) {
            comercianteCatalogoGrid.innerHTML = `
                <div style="grid-column: 1 / -1; background:#F8FAFC; border:1px solid #CBD5E1; border-radius:8px; padding:30px; text-align:center;">
                    <p style="color:var(--muni-gray);">No hay ferias disponibles para postulación en este momento.</p>
                </div>
            `;
            return;
        }

        feriasCache.forEach(feria => {
            const card = document.createElement('div');
            card.className = 'feria-card-item';

            const fInicio = feria.fecha_inicio ? new Date(feria.fecha_inicio).toLocaleDateString('es-PE') : '-';
            const fFin = feria.fecha_fin ? new Date(feria.fecha_fin).toLocaleDateString('es-PE') : '-';
            const disponibles = feria.puestos_disponibles || 0;
            const tieneImg = Boolean(feria.imagen_url && feria.imagen_url.trim());

            const badgeCupo = disponibles > 0
                ? `<span class="pill-cupo-disponible">${disponibles} puestos disponibles</span>`
                : `<span class="pill-cupo-agotado">Sin cupos libres</span>`;

            const mediaHtml = tieneImg ? `
                <div class="feria-card-media">
                    <img src="${feria.imagen_url.trim()}" alt="${feria.nombre}" class="feria-card-img" onerror="this.style.display='none'; this.parentElement.classList.add('feria-card-media-no-img');">
                    <span class="feria-card-badge-top">${feria.ordenanza_municipal}</span>
                </div>
            ` : `
                <div class="feria-card-media feria-card-media-no-img">
                    <div class="feria-media-no-img-content">
                        <svg class="ui-icon no-img-icon" viewBox="0 0 24 24"><line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/></svg>
                        <span class="no-img-label">Feria Municipal</span>
                    </div>
                    <span class="feria-card-badge-top">${feria.ordenanza_municipal}</span>
                </div>
            `;

            card.innerHTML = `
                ${mediaHtml}
                <div class="feria-card-body">
                    <h4 class="feria-card-title">${feria.nombre}</h4>
                    <div class="feria-card-meta">
                        <div class="feria-card-meta-row"><span class="meta-icon"><svg class="ui-icon" viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg></span> <span>${feria.ubicacion_calle || 'Vía Pública'}</span></div>
                        <div class="feria-card-meta-row"><span class="meta-icon"><svg class="ui-icon" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg></span> <span>${fInicio} al ${fFin}</span></div>
                    </div>
                    <div class="feria-card-pills">
                        ${badgeCupo}
                        <span class="pill-cupo-total">Total: ${feria.total_puestos || 0}</span>
                    </div>
                    <div class="feria-card-footer">
                        <button type="button" class="btn-card-primary btn-ver-plano-feria" data-id="${feria.id_feria}">
                            <svg class="ui-icon" viewBox="0 0 24 24"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>
                            <span>Ver Plano y Reservar Puesto</span>
                        </button>
                    </div>
                </div>
            `;

            comercianteCatalogoGrid.appendChild(card);
        });

        // Configurar botones de tarjetas de comerciante
        comercianteCatalogoGrid.querySelectorAll('.btn-ver-plano-feria').forEach(btn => {
            btn.onclick = () => {
                const id = parseInt(btn.dataset.id, 10);
                const feria = feriasCache.find(f => f.id_feria === id);
                if (feria) abrirPlanoFeriaComerciante(feria);
            };
        });
    } catch (err) {
        console.error('Error cargando catálogo de comerciante:', err);
    }
}

function abrirPlanoFeriaComerciante(feria) {
    feriaSeleccionadaComerciante = feria;

    comerciantePlanoOrdenanza.innerText = feria.ordenanza_municipal;
    comerciantePlanoNombre.innerText = feria.nombre;
    comerciantePlanoGiro.innerText = feria.giro_comercial || 'ARTESANIAS';

    // Alternar vistas
    comercianteViewCatalogo.classList.add('hidden');
    comercianteViewPlano.classList.remove('hidden');

    if (!comercianteMap) {
        comercianteMap = crearMapaLeaflet('comerciante-mapa-leaflet');
        if (comercianteMap) {
            comercianteMarkersLayer = L.layerGroup().addTo(comercianteMap);
            comerciantePolylineLayer = L.layerGroup().addTo(comercianteMap);
        }
    }

    setTimeout(() => {
        if (comercianteMap) {
            comercianteMap.invalidateSize();
            cargarPlanoFeriaComerciante(feria);
        }
    }, 250);
}

function cargarPlanoFeriaComerciante(feria) {
    if (!comercianteMap) return;

    comercianteMarkersLayer.clearLayers();
    comerciantePolylineLayer.clearLayers();

    let geom = null;
    let pA = null;

    let allPoints = [];

    // 1. Trazado de las líneas y restricción de navegación según las líneas trazadas
    if (feria.lineas && Array.isArray(feria.lineas) && feria.lineas.length > 0) {
        feria.lineas.forEach(l => {
            if (l.pA && l.pB) {
                const ptA = L.latLng(l.pA.lat, l.pA.lng);
                const ptB = L.latLng(l.pB.lat, l.pB.lng);
                allPoints.push(ptA, ptB);

                // Línea central azul discontinua (eje de la fila de puestos)
                L.polyline([ptA, ptB], {
                    color: '#2563EB',
                    weight: 4,
                    dashArray: '8, 8',
                    opacity: 0.90
                }).addTo(comerciantePolylineLayer);
            }
        });
    } else if (feria.trazado_linea && Array.isArray(feria.trazado_linea) && feria.trazado_linea.length >= 2) {
        const pts = feria.trazado_linea.map(pt => L.latLng(pt[0], pt[1]));
        allPoints = pts;
        pA = pts[0];
        const pB = pts[pts.length - 1];
        geom = calcularGeometriaCalle(pA, pB);

        L.polyline(pts, {
            color: '#2563EB',
            weight: 5,
            dashArray: '10, 10',
            opacity: 0.95
        }).addTo(comerciantePolylineLayer);
    }

    if (allPoints.length > 0) {
        // Restringir navegación suavemente al entorno de la feria permitiendo zoom amplio (15 a 22)
        const bounds = L.latLngBounds(allPoints);
        comercianteMap.setMaxBounds(bounds.pad(0.6));
        comercianteMap.setMinZoom(17);
        comercianteMap.setMaxZoom(20);
        comercianteMap.fitBounds(bounds, { padding: [40, 40], maxZoom: 19 });
    } else {
        comercianteMap.setMaxBounds(null);
        comercianteMap.setMinZoom(17);
        comercianteMap.setMaxZoom(20);
        comercianteMap.setView([-13.1631, -74.2236], 18);
    }

    // Verificar si el comerciante ya tiene una reserva activa
    verificarReservaActivaComerciante();
    verificarInfraccionesComerciante();

    // 2. Puestos en el mapa como polígonos vectoriales nativos (cuadrados geométricos)
    const puestos = feria.puestos || [];
    puestos.forEach((p, idx) => {
        let coordsPoly = p.poligono;

        if (!coordsPoly && geom && pA) {
            const acera = p.acera || 'IZQUIERDA';
            const w0 = acera === 'DERECHA' ? -1.8 : 1.8;
            const w1 = acera === 'DERECHA' ? -3.8 : 3.8;
            const s0 = 2.0 + (idx * 2.25);
            const s1 = s0 + 2.0;
            const gen = calcularPoligonoCasillero(geom, pA, s0, s1, w0, w1);
            coordsPoly = gen.polygonLatLngs;
        }

        if (!coordsPoly && p.latitud && p.longitud) {
            const d = 0.000018;
            coordsPoly = [
                [p.latitud - d, p.longitud - d],
                [p.latitud - d, p.longitud + d],
                [p.latitud + d, p.longitud + d],
                [p.latitud + d, p.longitud - d]
            ];
        }

        if (!coordsPoly) return;

        const miDniActual = (sesionActiva && sesionActiva.usuario && sesionActiva.usuario.identificador)
            ? String(sesionActiva.usuario.identificador).trim()
            : '';
        const esMiPuesto = Boolean(
            miDniActual &&
            p.asignado_a &&
            String(p.asignado_a.dni || '').trim() === miDniActual
        );

        let fillColor = '#86EFAC'; // Verde
        let borderColor = '#15803D';
        let borderWidth = 2;
        let dashArray = null;

        if (p.tipo_espacio === 'DEFENSA_CIVIL' || (p.estado === 'BLOQUEADO' && p.motivo_bloqueo && p.motivo_bloqueo.includes('CENEPRED'))) {
            fillColor = '#FCA5A5'; // Rojo
            borderColor = '#DC2626';
            borderWidth = 2.5;
        } else if (p.tipo_espacio === 'INTERSECCION') {
            fillColor = '#E2E8F0'; // Gris
            borderColor = '#64748B';
            dashArray = '4, 4';
        } else if (p.estado === 'RESERVADO') {
            fillColor = '#FDE047'; // Amarillo
            borderColor = '#CA8A04';
            borderWidth = 2.5;
        } else if (p.estado === 'AUTORIZADO') {
            if (esMiPuesto) {
                fillColor = '#60A5FA'; // Azul (solo para el dueño del cupo)
                borderColor = '#1D4ED8';
                borderWidth = 2.5;
            } else {
                fillColor = '#F87171'; // Rojo (ocupado para los demás comerciantes)
                borderColor = '#B91C1C';
                borderWidth = 2;
            }
        } else if (p.estado === 'BLOQUEADO') {
            fillColor = '#FCA5A5';
            borderColor = '#DC2626';
        }

        const polygon = L.polygon(coordsPoly, {
            color: borderColor,
            fillColor: fillColor,
            fillOpacity: 0.85,
            weight: borderWidth,
            dashArray: dashArray,
            className: 'leaflet-puesto-polygon'
        });

        const precio = Number(p.precio_tupa || 45).toFixed(0);

        if (p.tipo_espacio === 'COMERCIAL') {
            const bloqueTitularCom = esMiPuesto
                ? `<div style="margin:5px 0 2px; padding:4px 7px; border-radius:6px; background:rgba(16,185,129,0.2); border:1px solid rgba(52,211,153,0.5);">
                        <span style="font-size:10px; text-transform:uppercase; color:#6EE7B7; display:block;">Asignado a (Tu puesto):</span>
                        <strong style="color:#FFFFFF;">${escaparHtmlSeguro(p.asignado_a.nombre_completo)}</strong>
                   </div>`
                : '';

            polygon.bindTooltip(`
                <strong>${p.codigo_puesto}</strong> (2.00 m × 2.00 m = 4.00 m²)<br>
                Tarifa TUPA: <strong>S/ ${precio}.00</strong><br>
                Estado: <strong>${p.estado}</strong><br>
                ${bloqueTitularCom}
                ${p.estado === 'DISPONIBLE' ? '<strong style="color:#6EE7B7;">Haz clic para ver ficha y reservar</strong>' : ''}
            `, { direction: 'top', className: 'puesto-geo-tooltip' });

            polygon.on('click', () => {
                if (p.estado === 'DISPONIBLE') {
                    abrirModalReservaComerciante(p);
                } else if (p.estado === 'RESERVADO') {
                    mostrarNotificacion(`El puesto ${p.codigo_puesto} está reservado (plazo de 24 horas para pago en caja).`, true);
                } else if (p.estado === 'AUTORIZADO') {
                    mostrarNotificacion(`El puesto ${p.codigo_puesto} ya fue adjudicado a otro comerciante.`, true);
                } else {
                    mostrarNotificacion(`El puesto ${p.codigo_puesto} no está disponible.`, true);
                }
            });
        } else {
            polygon.bindTooltip(`
                <strong>${p.codigo_puesto}</strong><br>
                ${p.tipo_espacio === 'INTERSECCION' ? 'Cruce de Calle / Paso Peatonal Libre' : 'Zona de Seguridad CENEPRED / Hidrante'}<br>
                <em>Espacio libre por normativa de seguridad</em>
            `, { direction: 'top', className: 'puesto-geo-tooltip' });
        }

        comercianteMarkersLayer.addLayer(polygon);
    });
}

async function verificarReservaActivaComerciante() {
    if (!sesionActiva || !sesionActiva.token) return;
    try {
        const res = await fetch('/api/reservas/mi-reserva', {
            headers: { 'Authorization': `Bearer ${sesionActiva.token}` }
        });
        const data = await res.json();
        const bannerActiva = document.getElementById('banner-reserva-activa-comerciante');
        const txtPuesto = document.getElementById('texto-reserva-activa-puesto');
        const txtSub = document.getElementById('texto-reserva-activa-sub');
        const bannerCat = document.getElementById('banner-exito-reserva-cat');
        const tituloCat = document.getElementById('titulo-exito-cat');
        const txtCat = document.getElementById('texto-exito-tupa-cat');
        const boxRelojCat = document.getElementById('box-temporizador-cat');
        const boxRelojPlano = document.getElementById('box-temporizador-plano');
        const bannerPlano = document.getElementById('banner-exito-reserva');
        const btnCancelar = document.getElementById('btn-cancelar-mi-reserva');
        const hintPlano = document.getElementById('comerciante-plano-hint');
        const botonesPdf = [
            document.getElementById('btn-descargar-ficha-pdf'),
            document.getElementById('btn-descargar-ficha-pdf-cat'),
            document.getElementById('btn-descargar-ficha-pdf-banner')
        ].filter(Boolean);
        const alertaObsCat = document.getElementById('alerta-observacion-voucher-cat');
        const alertaObsPlano = document.getElementById('alerta-observacion-voucher-plano');
        const tituloObsCat = document.getElementById('obs-comerciante-titulo-cat');
        const motivoObsCat = document.getElementById('obs-comerciante-motivo-cat');
        const fechaObsCat = document.getElementById('obs-comerciante-fecha-cat');
        const tituloObsPlano = document.getElementById('obs-comerciante-titulo-plano');
        const motivoObsPlano = document.getElementById('obs-comerciante-motivo-plano');

        if (alertaObsCat) alertaObsCat.classList.add('hidden');
        if (alertaObsPlano) alertaObsPlano.classList.add('hidden');
        // Nunca mostrar el segundo banner redundante en el plano
        if (bannerPlano) bannerPlano.classList.add('hidden');

        const actualizarEstadoBotonesPdf = (habilitado) => {
            botonesPdf.forEach(btn => {
                btn.disabled = !habilitado;
                btn.classList.toggle('is-locked', !habilitado);
                btn.title = habilitado
                    ? 'Descargar Ficha Municipal Oficial en PDF con código QR firmado'
                    : 'Disponible únicamente cuando Caja Municipal valide y apruebe su pago TUPA';
            });
        };

        if (data.ok && data.data && ['PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADO', 'AUTORIZADA'].includes(data.data.estado_reserva)) {
            if (hintPlano) hintPlano.classList.add('hidden');

            const idReservaPuesto = data.data.id_puesto;
            let codigoPuesto = data.data.codigo_puesto || `#${idReservaPuesto}`;
            if (!data.data.codigo_puesto && feriaSeleccionadaComerciante && feriaSeleccionadaComerciante.puestos) {
                const p = feriaSeleccionadaComerciante.puestos.find(x => x.id_puesto === idReservaPuesto);
                if (p) codigoPuesto = p.codigo_puesto;
            }
            const etiquetaPuesto = /^puesto\b/i.test(String(codigoPuesto)) ? codigoPuesto : `Puesto ${codigoPuesto}`;
            data.data.codigo_puesto = codigoPuesto;

            // Actualizar badge de energía asignada (HU-05)
            const badgeLuz = document.getElementById('texto-reserva-activa-luz');
            if (badgeLuz) {
                if (data.data.total_potencia_kw > 0) {
                    badgeLuz.innerText = `${data.data.total_potencia_kw.toFixed(2)} kW declarados`;
                } else {
                    badgeLuz.innerText = 'Sin fluido eléctrico (0.00 kW)';
                }
            }

            reservaActivaComercianteCache = data.data;
            const esAutorizado = data.data.estado_reserva === 'AUTORIZADO' || data.data.estado_reserva === 'AUTORIZADA';
            const esRevision = data.data.estado_reserva === 'PAGO_EN_REVISION';

            actualizarEstadoBotonesPdf(esAutorizado);

            if (bannerActiva) {
                bannerActiva.classList.remove('state-autorizado', 'state-revision');
            }
            if (bannerCat) {
                bannerCat.classList.remove('state-autorizado', 'state-revision');
            }

            if (esAutorizado) {
                // Estado AUTORIZADO: PDF habilitado, sin botón de pago ni de cancelar
                if (intervalReloj24h) clearInterval(intervalReloj24h);
                if (txtPuesto) txtPuesto.innerHTML = `<span style="color:#15803D;">Adjudicado Oficialmente:</span> ${etiquetaPuesto}`;
                if (txtSub) txtSub.innerText = 'Pago TUPA validado. Su Ficha Municipal con Código QR firmado está lista para descargar.';
                if (boxRelojPlano) boxRelojPlano.classList.add('hidden');
                if (bannerActiva) {
                    bannerActiva.classList.add('state-autorizado');
                    bannerActiva.classList.remove('hidden');
                }

                if (tituloCat) tituloCat.innerHTML = `<span style="color:#15803D;">Adjudicado Oficialmente:</span> ${etiquetaPuesto}`;
                if (txtCat) txtCat.innerText = 'Pago TUPA validado. Ya puede descargar su Ficha Municipal con Código QR.';
                if (boxRelojCat) boxRelojCat.classList.add('hidden');
                if (bannerCat) {
                    bannerCat.classList.add('state-autorizado');
                    bannerCat.classList.remove('hidden');
                }

                if (btnCancelar) btnCancelar.classList.add('hidden');
                document.querySelectorAll('.btn-adjuntar-tupa-trigger').forEach(t => t.classList.add('hidden'));
            } else if (esRevision) {
                // Estado PAGO_EN_REVISION: comprobante ya subido -> ocultar cancelar y ocultar subida redundante, PDF permanece opaco
                if (intervalReloj24h) clearInterval(intervalReloj24h);
                if (txtPuesto) txtPuesto.innerHTML = `<span style="color:#183B46;">Pago en Revisión Municipal:</span> ${etiquetaPuesto}`;
                if (txtSub) txtSub.innerText = 'Comprobante TUPA recibido. La descarga del PDF se activará en cuanto Caja Municipal apruebe el pago.';
                if (boxRelojPlano) boxRelojPlano.classList.add('hidden');
                if (bannerActiva) {
                    bannerActiva.classList.add('state-revision');
                    bannerActiva.classList.remove('hidden');
                }

                if (tituloCat) tituloCat.innerHTML = `<span style="color:#183B46;">Pago en Revisión Municipal:</span> ${etiquetaPuesto}`;
                if (txtCat) txtCat.innerText = 'Comprobante TUPA en verificación por Caja Municipal. El PDF se habilitará tras su aprobación.';
                if (boxRelojCat) boxRelojCat.classList.add('hidden');
                if (bannerCat) {
                    bannerCat.classList.add('state-revision');
                    bannerCat.classList.remove('hidden');
                }

                // Una vez subido el comprobante, no se permite cancelar la reserva
                if (btnCancelar) btnCancelar.classList.add('hidden');
                document.querySelectorAll('.btn-adjuntar-tupa-trigger').forEach(t => t.classList.add('hidden'));
            } else {
                // Estado PENDIENTE_PAGO: distinguir entre reserva nueva vs comprobante OBSERVADO
                const pagoTupaInfo = data.data.pago_tupa || null;
                const esObservado = Boolean(pagoTupaInfo && pagoTupaInfo.estado_pago === 'OBSERVADO');
                const textoMotivoObs = (esObservado && pagoTupaInfo.motivo_observacion)
                    ? pagoTupaInfo.motivo_observacion
                    : 'Comprobante observado por Caja Municipal. Por favor adjunte una nueva captura nítida.';

                if (esObservado) {
                    // Mostrar ÚNICAMENTE la tarjeta de observación (ocultando el banner estándar para cero duplicidad)
                    if (tituloObsCat) tituloObsCat.innerText = `Comprobante TUPA Observado — ${etiquetaPuesto}`;
                    if (motivoObsCat) motivoObsCat.innerText = textoMotivoObs;
                    if (fechaObsCat && pagoTupaInfo.fecha_validacion) {
                        const fVal = new Date(pagoTupaInfo.fecha_validacion);
                        fechaObsCat.innerText = `Revisado: ${fVal.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}`;
                    }
                    if (tituloObsPlano) tituloObsPlano.innerText = `Comprobante TUPA Observado — ${etiquetaPuesto}`;
                    if (motivoObsPlano) motivoObsPlano.innerText = textoMotivoObs;

                    if (alertaObsCat) alertaObsCat.classList.remove('hidden');
                    if (alertaObsPlano) alertaObsPlano.classList.remove('hidden');
                    if (bannerCat) bannerCat.classList.add('hidden');
                    if (bannerActiva) bannerActiva.classList.add('hidden');
                    if (btnCancelar) btnCancelar.classList.add('hidden');

                    const claveAviso = `${pagoTupaInfo.id_pago}_${pagoTupaInfo.fecha_validacion || textoMotivoObs}`;
                    if (ultimaObservacionNotificadaId !== claveAviso) {
                        ultimaObservacionNotificadaId = claveAviso;
                        mostrarNotificacion(`Atención: Su comprobante de ${etiquetaPuesto} tiene una observación municipal por subsanar.`, true);
                    }
                } else {
                    if (txtPuesto) txtPuesto.innerHTML = `<span style="color:#B45309;">Reserva Pendiente de Pago:</span> ${etiquetaPuesto}`;
                    if (txtSub) txtSub.innerText = 'Adjunte su comprobante TUPA antes de que expire el plazo. El PDF se habilitará al aprobarse el pago.';
                    if (boxRelojPlano) boxRelojPlano.classList.remove('hidden');
                    if (bannerActiva) bannerActiva.classList.remove('hidden');

                    if (tituloCat) tituloCat.innerHTML = `<span style="color:#B45309;">Reserva Pendiente de Pago:</span> ${etiquetaPuesto}`;
                    if (txtCat) txtCat.innerText = 'Adjunte su comprobante TUPA dentro del plazo de 24 horas para validar su puesto.';
                    if (boxRelojCat) boxRelojCat.classList.remove('hidden');
                    if (bannerCat) bannerCat.classList.remove('hidden');

                    if (btnCancelar) btnCancelar.classList.remove('hidden');
                }

                const triggers = document.querySelectorAll('.btn-adjuntar-tupa-trigger');
                triggers.forEach(t => {
                    t.classList.remove('hidden');
                    if (!t.classList.contains('btn-subsanar-voucher-cta')) {
                        t.innerHTML = '<svg class="ui-icon" viewBox="0 0 24 24"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/></svg><span>Adjuntar Comprobante TUPA</span>';
                    }
                    t.onclick = abrirModalPagoTupa;
                });

                if (data.data.fecha_vencimiento_24h) {
                    iniciarTemporizador24h(new Date(data.data.fecha_vencimiento_24h));
                }
            }
        } else {
            reservaActivaComercianteCache = null;
            actualizarEstadoBotonesPdf(false);
            if (hintPlano) hintPlano.classList.remove('hidden');
            if (bannerActiva) bannerActiva.classList.add('hidden');
            if (bannerCat) bannerCat.classList.add('hidden');
            if (bannerPlano) bannerPlano.classList.add('hidden');
        }
    } catch (e) {
        console.warn('No se pudo verificar reserva activa:', e);
    }
}

// ============================================================================
// HISTORIA HU-05 / FSAH-8: CONTROL ELÉCTRICO Y DEFENSA CIVIL (Erik Ayala)
// ============================================================================
let catalogoArtefactosMemoria = [];
let artefactosSeleccionadosReserva = {};
let cargaSectorActualCache = null;

async function obtenerCatalogoArtefactos() {
    if (catalogoArtefactosMemoria.length > 0) return catalogoArtefactosMemoria;
    try {
        const res = await fetch('/api/electricidad/catalogo');
        const json = await res.json();
        if (json.ok && Array.isArray(json.data)) {
            catalogoArtefactosMemoria = json.data;
        }
    } catch (e) {
        console.warn('Error al cargar catálogo de artefactos:', e);
    }
    return catalogoArtefactosMemoria;
}

function renderizarGridArtefactos() {
    const contenedor = document.getElementById('lista-artefactos-catalogo');
    if (!contenedor) return;

    contenedor.innerHTML = '';
    catalogoArtefactosMemoria.forEach(art => {
        const cant = artefactosSeleccionadosReserva[art.id_artefacto] || 0;
        const itemCard = document.createElement('div');
        itemCard.className = `artefacto-card-item ${cant > 0 ? 'activo' : ''}`;
        itemCard.id = `item-art-${art.id_artefacto}`;

        itemCard.innerHTML = `
            <div class="artefacto-info">
                <span class="artefacto-nombre">${art.nombre_equipo}</span>
                <span class="artefacto-potencia-badge">${art.potencia_nominal_w} W (${(art.potencia_nominal_w / 1000).toFixed(2)} kW)</span>
            </div>
            <div class="artefacto-qty-controls">
                <button type="button" class="btn-qty btn-restar-art" data-id="${art.id_artefacto}">-</button>
                <input type="text" class="input-qty" id="qty-art-${art.id_artefacto}" value="${cant}" readonly>
                <button type="button" class="btn-qty btn-sumar-art" data-id="${art.id_artefacto}">+</button>
            </div>
        `;

        const btnMenos = itemCard.querySelector('.btn-restar-art');
        const btnMas = itemCard.querySelector('.btn-sumar-art');

        btnMenos.onclick = (e) => {
            e.stopPropagation();
            const act = artefactosSeleccionadosReserva[art.id_artefacto] || 0;
            if (act > 0) {
                artefactosSeleccionadosReserva[art.id_artefacto] = act - 1;
                actualizarVisualItemArtefacto(art.id_artefacto);
                actualizarCalculoCargaElectrica();
            }
        };

        btnMas.onclick = (e) => {
            e.stopPropagation();
            const act = artefactosSeleccionadosReserva[art.id_artefacto] || 0;
            if (act < 10) {
                artefactosSeleccionadosReserva[art.id_artefacto] = act + 1;
                actualizarVisualItemArtefacto(art.id_artefacto);
                actualizarCalculoCargaElectrica();
            }
        };

        contenedor.appendChild(itemCard);
    });
}

function actualizarVisualItemArtefacto(idArtefacto) {
    const input = document.getElementById(`qty-art-${idArtefacto}`);
    const card = document.getElementById(`item-art-${idArtefacto}`);
    const cant = artefactosSeleccionadosReserva[idArtefacto] || 0;
    if (input) input.value = cant;
    if (card) {
        if (cant > 0) card.classList.add('activo');
        else card.classList.remove('activo');
    }
}

function actualizarCalculoCargaElectrica() {
    let totalW = 0;
    Object.entries(artefactosSeleccionadosReserva).forEach(([idArt, cant]) => {
        const art = catalogoArtefactosMemoria.find(a => a.id_artefacto === parseInt(idArt, 10));
        if (art && cant > 0) {
            totalW += cant * art.potencia_nominal_w;
        }
    });

    const declaradaKw = Number((totalW / 1000).toFixed(2));
    const txtDeclarada = document.getElementById('resumen-potencia-declarada-txt');
    if (txtDeclarada) {
        txtDeclarada.innerText = `${declaradaKw.toFixed(2)} kW (${totalW} W)`;
    }

    const cargaBaseSectorW = cargaSectorActualCache ? cargaSectorActualCache.potencia_acumulada_w : 0;
    const cargaProyectadaW = cargaBaseSectorW + totalW;
    const cargaProyectadaKw = Number((cargaProyectadaW / 1000).toFixed(2));
    const limiteW = 15000;
    const limiteKw = 15.0;

    const txtProyectada = document.getElementById('resumen-carga-proyectada-txt');
    if (txtProyectada) {
        txtProyectada.innerText = `${cargaProyectadaKw.toFixed(2)} kW / ${limiteKw.toFixed(2)} kW`;
        txtProyectada.style.color = cargaProyectadaW > limiteW ? '#B91C1C' : '#183B46';
    }

    // Actualizar barra de progreso del medidor
    const barra = document.getElementById('sector-barra-carga-fill');
    const alertaBox = document.getElementById('alerta-sobrecarga-defensa-civil');
    const alertaSub = document.getElementById('sector-alerta-porcentaje-txt');
    const txtDisp = document.getElementById('sector-disponible-kw-txt');
    const pct = Math.min(100, Number(((cargaProyectadaW / limiteW) * 100).toFixed(1)));

    if (barra) {
        barra.style.width = `${pct}%`;
        if (cargaProyectadaW > limiteW) {
            barra.className = 'lte-progress-fill lte-fill-red';
        } else if (pct > 80) {
            barra.className = 'lte-progress-fill lte-fill-amber';
        } else {
            barra.className = 'lte-progress-fill lte-fill-green';
        }
    }

    if (txtDisp) {
        const dispKw = Math.max(0, Number(((limiteW - cargaProyectadaW) / 1000).toFixed(2)));
        txtDisp.innerText = `${dispKw.toFixed(2)} kW`;
    }

    // REGLA OFICIAL DEFENSA CIVIL: TOPE SUPERADO (Criterio 2 HU-05)
    const btnConfirmar = document.getElementById('btn-confirmar-modal-reserva');
    if (cargaProyectadaW > limiteW) {
        if (alertaBox) alertaBox.classList.remove('hidden');
        if (alertaSub) {
            alertaSub.className = 'tag-status-pill tag-pill-bloqueado';
            alertaSub.innerText = 'SOBRECARGA DEFENSA CIVIL';
        }
        if (btnConfirmar) {
            btnConfirmar.disabled = true;
            btnConfirmar.innerText = 'Tope 15 kW Superado - Solo Modalidad Sin Luz';
            btnConfirmar.title = 'Capacidad eléctrica máxima del sector alcanzada por normas de Defensa Civil. Solo puede postular en modalidad sin fluido eléctrico.';
        }
    } else {
        if (alertaBox) alertaBox.classList.add('hidden');
        if (alertaSub) {
            alertaSub.className = pct > 80 ? 'tag-status-pill tag-pill-reservado' : 'tag-status-pill tag-pill-disponible';
            alertaSub.innerText = pct > 80 ? 'CAPACIDAD LÍMITE' : 'DISPONIBLE';
        }
        if (btnConfirmar) {
            btnConfirmar.disabled = false;
            btnConfirmar.innerText = 'Confirmar Reserva de este Puesto';
            btnConfirmar.title = '';
        }
    }
}

// HISTORIA FSAH-10: DESCARGA DE FICHA MUNICIPAL Y VALIDACIÓN DE PAGO (Aldo Marcos)
// ============================================================================
async function descargarAutorizacionOficial() {
    if (!sesionActiva || !sesionActiva.token) {
        mostrarNotificacion('Debe iniciar sesión para descargar la credencial.', true);
        return;
    }

    try {
        mostrarNotificacion('Procesando solicitud de Ficha Municipal...');
        const res = await fetch('/api/reservas/mi-credencial/pdf', {
            headers: { 'Authorization': `Bearer ${sesionActiva.token}` }
        });

        // Criterio 2: Denegación formal con mensaje exacto si no está AUTORIZADO
        if (res.status === 403) {
            const data = await res.json().catch(() => ({}));
            const mensajeError = data.error || 'La credencial municipal solo se emite una vez validado el pago de la tasa TUPA';
            mostrarNotificacion(mensajeError, true);
            alert(`Acción Denegada por Normativa Municipal:\n\n${mensajeError}`);
            return;
        }

        if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            mostrarNotificacion(data.error || 'Error al emitir la ficha municipal.', true);
            return;
        }

        // Criterio 1: Descarga del documento PDF oficial con código QR firmado
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Ficha_Municipal_Oficial_Autorizacion.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        mostrarNotificacion('¡Ficha Municipal Oficial descargada exitosamente en PDF!');
    } catch (err) {
        mostrarNotificacion(`Error de descarga: ${err.message}`, true);
    }
}

async function abrirModalReservaComerciante(puesto) {
    puestoSeleccionadoParaReserva = puesto;
    reservaModalCodigo.innerText = `PUESTO ${puesto.codigo_puesto}`;
    reservaModalDesc.innerText = puesto.descripcion || 'Puesto reglamentario de 2.00 m × 2.00 m (4.00 m²)';
    reservaModalGiro.innerText = feriaSeleccionadaComerciante ? feriaSeleccionadaComerciante.giro_comercial : 'Giro Autorizado';
    reservaModalPrecio.innerText = `S/ ${Number(puesto.precio_tupa || 45).toFixed(2)}`;

    const btnConfirmar = document.getElementById('btn-confirmar-modal-reserva');
    if (btnConfirmar) {
        btnConfirmar.disabled = false;
        btnConfirmar.innerText = 'Confirmar Reserva de este Puesto';
    }

    modalReservaComerciante.classList.remove('hidden');
}

function configurarModalReservaComerciante() {
    const cerrarModal = () => {
        if (modalReservaComerciante) modalReservaComerciante.classList.add('hidden');
    };

    if (btnCerrarReservaModal) btnCerrarReservaModal.onclick = cerrarModal;
    if (btnCancelarModalReserva) btnCancelarModalReserva.onclick = cerrarModal;

    // Botón cancelar / liberar reserva activa
    const btnCancelarMiReserva = document.getElementById('btn-cancelar-mi-reserva');
    if (btnCancelarMiReserva) {
        btnCancelarMiReserva.onclick = async () => {
            const conf = await solicitarConfirmacionUI({
                titulo: '¿Cancelar su reserva actual?',
                chip: 'Liberación inmediata de puesto',
                mensaje: 'El casillero volverá al estado DISPONIBLE en el plano y usted quedará habilitado para seleccionar otro puesto.',
                textoConfirmar: 'Sí, Cancelar Reserva',
                variante: 'warning'
            });
            if (!conf) return;

            btnCancelarMiReserva.disabled = true;
            try {
                const res = await fetch('/api/reservas/mi-reserva', {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${sesionActiva.token}` }
                });
                const data = await res.json();

                if (res.ok && data.exito) {
                    mostrarNotificacion('Reserva cancelada. El casillero ha quedado libre.');
                    const bannerActiva = document.getElementById('banner-reserva-activa-comerciante');
                    if (bannerActiva) bannerActiva.classList.add('hidden');
                    if (bannerExitoReserva) bannerExitoReserva.classList.add('hidden');
                    if (alertaAntiacaparamiento) alertaAntiacaparamiento.classList.add('hidden');

                    // Recargar datos actualizados de la feria
                    if (feriaSeleccionadaComerciante) {
                        try {
                            const resFeria = await fetch(`/api/catastro/ferias/${feriaSeleccionadaComerciante.id_feria}`);
                            const jsonFeria = await resFeria.json();
                            if (jsonFeria.ok) {
                                feriaSeleccionadaComerciante = jsonFeria.data;
                            }
                        } catch (e) {
                            console.warn('Error al actualizar datos de la feria:', e);
                        }
                        cargarPlanoFeriaComerciante(feriaSeleccionadaComerciante);
                    }
                } else {
                    mostrarNotificacion(data.mensaje || data.error || 'Error al cancelar reserva.', true);
                }
            } catch (err) {
                mostrarNotificacion(`Error: ${err.message}`, true);
            } finally {
                btnCancelarMiReserva.disabled = false;
            }
        };
    }

    if (btnConfirmarModalReserva) {
        btnConfirmarModalReserva.onclick = async () => {
            if (!puestoSeleccionadoParaReserva) return;

            btnConfirmarModalReserva.disabled = true;
            btnConfirmarModalReserva.innerText = 'Procesando Transacción Segura...';

            const reqBody = {
                id_puesto: puestoSeleccionadoParaReserva.id_puesto
            };

            try {
                const res = await fetch('/api/reservas', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${sesionActiva.token}`
                    },
                    body: JSON.stringify(reqBody)
                });

                let data = null;
                const ct = res.headers.get('content-type') || '';
                if (ct.includes('application/json')) {
                    data = await res.json();
                } else {
                    const txt = await res.text();
                    throw new Error(txt || `Error del servidor HTTP ${res.status}`);
                }

                if (res.status === 201) {
                    cerrarModal();
                    if (alertaConcurrencia) alertaConcurrencia.classList.add('hidden');
                    if (alertaAntiacaparamiento) alertaAntiacaparamiento.classList.add('hidden');

                    const fechaFin = new Date(data.fecha_vencimiento_24h || (Date.now() + 24 * 60 * 60 * 1000));
                    if (bannerExitoReserva) bannerExitoReserva.classList.add('hidden');
                    iniciarTemporizador24h(fechaFin);

                    mostrarNotificacion('Reserva registrada. Dispone de 24 horas para adjuntar su comprobante TUPA.');

                    // Refrescar estado y mapa
                    puestoSeleccionadoParaReserva.estado = 'RESERVADO';
                    if (feriaSeleccionadaComerciante) {
                        try {
                            const resFeria = await fetch(`/api/catastro/ferias/${feriaSeleccionadaComerciante.id_feria}`);
                            const jsonFeria = await resFeria.json();
                            if (jsonFeria.ok) {
                                feriaSeleccionadaComerciante = jsonFeria.data;
                            }
                        } catch (e) {
                            console.warn('Error al actualizar plano tras reserva:', e);
                        }
                        cargarPlanoFeriaComerciante(feriaSeleccionadaComerciante);
                    }
                    verificarReservaActivaComerciante();
    verificarInfraccionesComerciante();
                } else if (res.status === 422 && data.codigo === 'SOBRECARGA_ELECTRICA_DEFENSA_CIVIL') {
                    // Criterio 2 HU-05: Tope Superado
                    if (bannerExitoReserva) bannerExitoReserva.classList.add('hidden');
                    const alertaBox = document.getElementById('alerta-sobrecarga-defensa-civil');
                    if (alertaBox) {
                        alertaBox.classList.remove('hidden');
                        const txtA = document.getElementById('texto-alerta-sobrecarga');
                        if (txtA) txtA.innerText = data.error;
                    }
                    mostrarNotificacion(`Defensa Civil: ${data.error}`, true);
                } else if (res.status === 409) {
                    cerrarModal();
                    if (bannerExitoReserva) bannerExitoReserva.classList.add('hidden');
                    if (alertaAntiacaparamiento) alertaAntiacaparamiento.classList.add('hidden');
                    if (alertaConcurrencia) alertaConcurrencia.classList.remove('hidden');

                    mostrarNotificacion('Conflicto de Concurrencia: Puesto tomado por otro comerciante.', true);
                } else if (res.status === 400 && data.codigo === 'LIMITE_PUESTO_EXCEDIDO') {
                    cerrarModal();
                    if (bannerExitoReserva) bannerExitoReserva.classList.add('hidden');
                    if (alertaConcurrencia) alertaConcurrencia.classList.add('hidden');
                    if (alertaAntiacaparamiento) alertaAntiacaparamiento.classList.remove('hidden');

                    mostrarNotificacion('Regla Anti-Acaparamiento: Límite de 1 puesto por ciudadano.', true);
                } else {
                    mostrarNotificacion(data.error || 'Ocurrió un error al procesar la reserva.', true);
                }
            } catch (err) {
                mostrarNotificacion(`Error de conexión: ${err.message}`, true);
            } finally {
                btnConfirmarModalReserva.disabled = false;
                btnConfirmarModalReserva.innerText = 'Confirmar Reserva de este Puesto';
            }
        };
    }
}

// Botón volver al catálogo desde el plano
if (btnVolverCatalogoComerciante) {
    btnVolverCatalogoComerciante.onclick = () => {
        comercianteViewPlano.classList.add('hidden');
        comercianteViewCatalogo.classList.remove('hidden');
        cargarCatalogoFeriasComerciante();
    };
}

// ============================================================================
// INICIALIZACIÓN DE MÓDULOS (ADMIN Y COMERCIANTE)
// ============================================================================
let adminWorkspaceTabsInicializados = false;
function configurarWorkspaceTabsAdmin() {
    if (adminWorkspaceTabsInicializados) return;
    adminWorkspaceTabsInicializados = true;

    window.cambiarSubvistaAdmin = function (vistaObjetivo) {
        const vistas = {
            ferias: document.getElementById('admin-subview-ferias'),
            pagos: document.getElementById('admin-subview-pagos'),
            reportes: document.getElementById('admin-subview-reportes')
        };

        document.querySelectorAll('.admin-ws-tab').forEach(tab => {
            const activa = tab.dataset.adminTab === vistaObjetivo;
            tab.classList.toggle('active', activa);
            tab.setAttribute('aria-selected', activa ? 'true' : 'false');
        });

        Object.entries(vistas).forEach(([clave, nodo]) => {
            if (!nodo) return;
            nodo.classList.toggle('hidden', clave !== vistaObjetivo);
        });

        if (vistaObjetivo === 'ferias') {
            cargarTableroFeriasAdmin();
        } else if (vistaObjetivo === 'pagos') {
            cargarBandejaPagosAdmin();
        } else if (vistaObjetivo === 'reportes') {
            sincronizarFiltrosYReporteAdmin();
        }
    };

    document.querySelectorAll('.admin-ws-tab').forEach(btn => {
        btn.addEventListener('click', () => {
            if (btn.dataset.adminTab) {
                window.cambiarSubvistaAdmin(btn.dataset.adminTab);
            }
        });
    });
}

async function inicializarModuloCatastro(subvistaInicial = 'ferias') {
    if (!boxCatastroAdmin) return;
    boxCatastroAdmin.classList.remove('hidden');

    configurarWorkspaceTabsAdmin();
    configurarModalCrearFeria();
    configurarBotonesEditorPlano();
    configurarPopupPreguntarPuestos();
    configurarEventosFichaAdmin();
    configurarEventosMapaAdmin();

    // Mostrar vista principal de 3 ventanas y activar la pestaña solicitada
    adminViewEditor.classList.add('hidden');
    adminViewTablero.classList.remove('hidden');

    configurarBandejaPagosAdmin();
    configurarReporteConsolidadoAdmin();

    if (window.cambiarSubvistaAdmin) {
        window.cambiarSubvistaAdmin(subvistaInicial);
    }

    await cargarTableroFeriasAdmin();
    await cargarBandejaPagosAdmin();
    await sincronizarFiltrosYReporteAdmin();
}

async function inicializarModuloReservas() {
    if (!boxReservaComerciante) return;
    boxReservaComerciante.classList.remove('hidden');

    if (alertaConcurrencia) alertaConcurrencia.classList.add('hidden');
    if (alertaAntiacaparamiento) alertaAntiacaparamiento.classList.add('hidden');
    if (bannerExitoReserva) bannerExitoReserva.classList.add('hidden');

    configurarModalReservaComerciante();

    // Configurar botones de descarga de Ficha Municipal oficial con QR firmado (FSAH-10)
    ['btn-descargar-ficha-pdf', 'btn-descargar-ficha-pdf-cat', 'btn-descargar-ficha-pdf-banner'].forEach(id => {
        const btn = document.getElementById(id);
        if (btn) btn.onclick = descargarAutorizacionOficial;
    });

    inicializarModuloPagoTupa();

    // Mostrar catálogo de ferias por defecto
    comercianteViewPlano.classList.add('hidden');
    comercianteViewCatalogo.classList.remove('hidden');

    await cargarCatalogoFeriasComerciante();
    await verificarReservaActivaComerciante();
    await verificarInfraccionesComerciante();
}

async function verificarInfraccionesComerciante() {
    const alertaBox = document.getElementById('alerta-infracciones-comerciante');
    const listaBox = document.getElementById('lista-infracciones-comerciante');
    const badgeCount = document.getElementById('badge-total-infracciones-comerciante');
    if (!alertaBox || !listaBox) return;

    if (!sesionActiva || !sesionActiva.token) {
        alertaBox.classList.add('hidden');
        return;
    }

    try {
        const res = await fetch('/api/infracciones/mis-infracciones', {
            headers: { 'Authorization': `Bearer ${sesionActiva.token}` }
        });
        const data = await res.json();
        const actas = (data.ok && Array.isArray(data.data))
            ? data.data.filter(a => a.estado_sancion !== 'ANULADA')
            : [];

        if (actas.length === 0) {
            alertaBox.classList.add('hidden');
            listaBox.innerHTML = '';
            return;
        }

        if (badgeCount) {
            badgeCount.innerText = `${actas.length} ${actas.length === 1 ? 'Acta' : 'Actas'}`;
        }

        listaBox.innerHTML = '';
        actas.forEach(acta => {
            const fecha = acta.fecha_hora
                ? new Date(acta.fecha_hora).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })
                : '-';
            const gravedad = (acta.gravedad || 'LEVE').replace('_', ' ');
            const montoMulta = Number(acta.monto_multa || 50).toFixed(2);
            const estadoSancion = acta.estado_sancion || 'PENDIENTE_PAGO';
            const etiquetaEstado = estadoSancion === 'PAGADA' ? 'PAGADA (Subsanada)'
                : estadoSancion === 'PAGO_EN_REVISION' ? 'PAGO EN REVISIÓN'
                : estadoSancion === 'OBSERVADA' ? 'COMPROBANTE OBSERVADO'
                : 'PENDIENTE DE PAGO';
            const puedePagar = ['PENDIENTE_PAGO', 'OBSERVADA'].includes(estadoSancion);
            const motivoObs = (estadoSancion === 'OBSERVADA' && acta.pago_sancion && acta.pago_sancion.motivo_observacion)
                ? `<div style="margin-top:6px;padding:6px 10px;background:#FEF2F2;border-left:3px solid #B91C1C;border-radius:4px;font-size:0.80rem;color:#991B1B;"><strong>Observación Municipal:</strong> ${escaparHtmlSeguro(acta.pago_sancion.motivo_observacion)}</div>`
                : '';

            const item = document.createElement('div');
            item.className = 'aviso-inf-item';
            item.innerHTML = `
                <div class="aviso-inf-item-top">
                    <span class="aviso-inf-num">${escaparHtmlSeguro(acta.numero_acta || 'ACTA')}</span>
                    <span class="aviso-inf-grav">${escaparHtmlSeguro(gravedad)}</span>
                    <span style="background:#FFF7ED;color:#9A3412;border:1px solid #FED7AA;padding:2px 8px;border-radius:999px;font-size:0.74rem;font-weight:700;">Multa: S/ ${escaparHtmlSeguro(montoMulta)}</span>
                    <span style="background:${estadoSancion === 'PAGADA' ? '#DCFCE7' : '#FEF3C7'};color:${estadoSancion === 'PAGADA' ? '#166534' : '#92400E'};padding:2px 8px;border-radius:999px;font-size:0.74rem;font-weight:700;">${escaparHtmlSeguro(etiquetaEstado)}</span>
                    <span class="aviso-inf-fecha">${escaparHtmlSeguro(fecha)}</span>
                </div>
                <div class="aviso-inf-falta">${escaparHtmlSeguro(acta.infraccion_nombre || acta.tipo_infraccion)}</div>
                <div class="aviso-inf-meta">
                    <strong>Puesto:</strong> ${escaparHtmlSeguro(acta.codigo_puesto || `P-${acta.id_puesto}`)}
                    &bull; <strong>Emitida por:</strong> ${escaparHtmlSeguro(acta.fiscalizador_nombre || acta.fiscalizador_codigo || 'Fiscalizador Municipal')}
                    ${acta.base_legal ? ` &bull; <span>${escaparHtmlSeguro(acta.base_legal)}</span>` : ''}
                </div>
                <p class="aviso-inf-obs">"${escaparHtmlSeguro(acta.observacion || '')}"</p>
                ${motivoObs}
                ${puedePagar ? `<div style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;"><small style="color:#9A3412;">Debe cancelar esta sanción para poder postular a una próxima feria.</small><button type="button" class="btn-tupa-cta-clean btn-pagar-infraccion-com" style="padding:7px 14px;font-size:0.82rem;">Pagar Sanción / Subir Voucher</button></div>` : ''}
            `;
            const btnPagar = item.querySelector('.btn-pagar-infraccion-com');
            if (btnPagar) {
                btnPagar.onclick = () => abrirModalPagoInfraccion(acta);
            }
            listaBox.appendChild(item);
        });

        alertaBox.classList.remove('hidden');
    } catch (_) {
        alertaBox.classList.add('hidden');
    }
}

function iniciarTemporizador24h(fechaFin) {
    if (intervalReloj24h) clearInterval(intervalReloj24h);

    const actualizarReloj = () => {
        const ahora = Date.now();
        const diff = fechaFin.getTime() - ahora;

        if (diff <= 0) {
            if (contador24hReloj) contador24hReloj.innerText = '00:00:00 (EXPIRADO)';
            clearInterval(intervalReloj24h);

            // Criterio 2: Expiración por Falta de Pago - cancelar automáticamente y liberar puesto
            fetch('/api/pagos/verificar-expiracion', { method: 'POST' })
                .then(r => r.json())
                .then(res => {
                    if (res && res.expiradas_canceladas > 0) {
                        mostrarNotificacion('El plazo de 24 horas para adjuntar comprobante TUPA ha expirado. Su reserva fue cancelada.', true);
                        verificarReservaActivaComerciante();
    verificarInfraccionesComerciante();
                        if (feriaSeleccionadaComerciante) cargarPlanoFeriaComerciante(feriaSeleccionadaComerciante);
                    }
                })
                .catch(() => {
                    if (elNombreRes) elNombreRes.innerText = 'Reserva activa en el puesto';
                });
            return;
        }

        const horas = Math.floor(diff / (1000 * 60 * 60));
        const minutos = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const segundos = Math.floor((diff % (1000 * 60)) / 1000);

        const pad = (n) => String(n).padStart(2, '0');
        const txtTiempo = `${pad(horas)}:${pad(minutos)}:${pad(segundos)}`;
        if (contador24hReloj) contador24hReloj.innerText = txtTiempo;
        const contadorRelojCat = document.getElementById('contador-24h-reloj-cat');
        if (contadorRelojCat) contadorRelojCat.innerText = txtTiempo;
        const contadorRelojObs = document.getElementById('contador-24h-reloj-obs');
        if (contadorRelojObs) contadorRelojObs.innerText = txtTiempo;
        const relojModal = document.getElementById('tupa-reloj-modal');
        if (relojModal) relojModal.innerText = txtTiempo;
    };

    actualizarReloj();
    intervalReloj24h = setInterval(actualizarReloj, 1000);
}

// ============================================================================
// HISTORIA FSAH-9: CARGA Y VALIDACIÓN DE COMPROBANTE TUPA (HU-06 - Edson Huaman)
// ============================================================================
let reservaActivaComercianteCache = null;
let voucherFotoBase64Tupa = null;
let bandejaPagosAdminConfigurada = false;
let cachePagosPendientesAdmin = [];
let ultimaObservacionNotificadaId = null;

const modalPagoTupa = document.getElementById('modal-pago-tupa');
const btnCerrarModalPagoTupa = document.getElementById('btn-cerrar-modal-pago-tupa');
const btnCancelarModalPagoTupa = document.getElementById('btn-cancelar-modal-pago-tupa');
const btnConfirmarPagoTupa = document.getElementById('btn-confirmar-pago-tupa');
const inputTupaIdReserva = document.getElementById('tupa-id-reserva');
const inputTupaNumRecibo = document.getElementById('tupa-numero-recibo');
const tupaVoucherDropzone = document.getElementById('tupa-voucher-dropzone');
const tupaVoucherFile = document.getElementById('tupa-voucher-file');
const tupaVoucherPlaceholder = document.getElementById('tupa-voucher-placeholder');
const tupaVoucherPreviewBox = document.getElementById('tupa-voucher-preview-box');
const tupaVoucherPreviewImg = document.getElementById('tupa-voucher-preview-img');
const btnTupaQuitarFoto = document.getElementById('btn-tupa-quitar-foto');
const btnTupaVoucherDemo = document.getElementById('btn-tupa-voucher-demo');
const tupaAlertaMensaje = document.getElementById('tupa-alerta-mensaje');
const tupaAlertaTexto = document.getElementById('tupa-alerta-texto');
const tupaResumenPuesto = document.getElementById('tupa-resumen-puesto');
const tupaResumenMonto = document.getElementById('tupa-resumen-monto');
const tupaRelojModal = document.getElementById('tupa-reloj-modal');

function inicializarModuloPagoTupa() {
    if (btnCerrarModalPagoTupa) btnCerrarModalPagoTupa.onclick = cerrarModalPagoTupa;
    if (btnCancelarModalPagoTupa) btnCancelarModalPagoTupa.onclick = cerrarModalPagoTupa;
    if (btnConfirmarPagoTupa) btnConfirmarPagoTupa.onclick = registrarPagoTupaSubmit;

    // Conectar botones de apertura en banners
    const triggers = document.querySelectorAll('.btn-adjuntar-tupa-trigger');
    triggers.forEach(btn => {
        btn.onclick = abrirModalPagoTupa;
    });

    // Dropzone de Voucher
    if (tupaVoucherDropzone && tupaVoucherFile) {
        tupaVoucherDropzone.onclick = (e) => {
            if (e.target && e.target.id === 'btn-tupa-quitar-foto') return;
            tupaVoucherFile.click();
        };

        tupaVoucherFile.onchange = (e) => {
            const file = e.target.files && e.target.files[0];
            if (file) procesarArchivoVoucher(file);
        };

        tupaVoucherDropzone.ondragover = (e) => {
            e.preventDefault();
            tupaVoucherDropzone.style.borderColor = '#183B46';
        };

        tupaVoucherDropzone.ondragleave = (e) => {
            e.preventDefault();
            tupaVoucherDropzone.style.borderColor = '#C5A15D';
        };

        tupaVoucherDropzone.ondrop = (e) => {
            e.preventDefault();
            tupaVoucherDropzone.style.borderColor = '#C5A15D';
            const file = e.dataTransfer.files && e.dataTransfer.files[0];
            if (file) procesarArchivoVoucher(file);
        };
    }

    if (btnTupaQuitarFoto) {
        btnTupaQuitarFoto.onclick = (e) => {
            e.stopPropagation();
            limpiarFotoVoucher();
        };
    }

    const selectMedioPago = document.getElementById('tupa-medio-pago');
    if (selectMedioPago) {
        selectMedioPago.onchange = actualizarGuiaMedioPagoTupa;
    }
}

let actaPagoEnCurso = null;

function actualizarGuiaMedioPagoTupa() {
    const selectMedio = document.getElementById('tupa-medio-pago');
    const lblTxt = document.getElementById('tupa-label-recibo-txt');
    const helperTxt = document.getElementById('tupa-helper-recibo-txt');
    const destinoCard = document.getElementById('tupa-destino-info-card');
    if (!selectMedio) return;

    const medio = selectMedio.value;
    const esPagoInfraccion = Boolean(actaPagoEnCurso);
    const codPuesto = esPagoInfraccion
        ? (actaPagoEnCurso.numero_acta || `ACTA-${actaPagoEnCurso.id_acta}`)
        : ((reservaActivaComercianteCache && reservaActivaComercianteCache.codigo_puesto)
            ? reservaActivaComercianteCache.codigo_puesto
            : ((tupaResumenPuesto && tupaResumenPuesto.innerText) || 'PUESTO'));
    const montoStr = esPagoInfraccion
        ? Number(actaPagoEnCurso.monto_multa || 50).toFixed(2)
        : ((reservaActivaComercianteCache && reservaActivaComercianteCache.precio_tupa)
            ? Number(reservaActivaComercianteCache.precio_tupa).toFixed(2)
            : '45.00');
    const dniTitular = (sesionActiva && sesionActiva.usuario && sesionActiva.usuario.identificador)
        ? sesionActiva.usuario.identificador
        : 'COMERCIANTE';
    const asuntoTexto = esPagoInfraccion
        ? `Pago Multa ${codPuesto} (DNI ${dniTitular})`
        : `Tasa TUPA - Puesto ${codPuesto} (DNI ${dniTitular})`;

    if (medio === 'YAPE') {
        if (lblTxt) lblTxt.innerText = 'Número de Operación de Yape (Mín. 4 caracteres)';
        if (inputTupaNumRecibo) inputTupaNumRecibo.placeholder = 'Ej. 09035084 (ubicado al pie del voucher Yape)';
        if (helperTxt) helperTxt.innerHTML = 'Ingrese el <strong>Nro. de operación</strong> de 6 a 8 dígitos que aparece al final de su captura de Yape (no el código de seguridad de 3 dígitos). Mínimo 4 caracteres.';
    } else if (medio === 'PLIN') {
        if (lblTxt) lblTxt.innerText = 'Número de Operación de Plin (Mín. 4 caracteres)';
        if (inputTupaNumRecibo) inputTupaNumRecibo.placeholder = 'Ej. 48291035 (código de operación Plin)';
        if (helperTxt) helperTxt.innerHTML = 'Ingrese el <strong>N° de operación</strong> que figura en el detalle de su constancia de pago por Plin (mínimo 4 caracteres).';
    } else if (medio === 'TRANSFERENCIA_BCP_BN') {
        if (lblTxt) lblTxt.innerText = 'Número de Operación Bancaria o Agente (Mín. 4 caracteres)';
        if (inputTupaNumRecibo) inputTupaNumRecibo.placeholder = 'Ej. 00491827 (voucher BCP / Agente / Banco de la Nación)';
        if (helperTxt) helperTxt.innerHTML = 'Ingrese el <strong>N° de operación</strong> impreso en su voucher de agente, depósito en ventanilla o transferencia por banca móvil (mínimo 4 caracteres).';
    } else {
        if (lblTxt) lblTxt.innerText = 'Número de Recibo de Caja Municipal (Mín. 4 caracteres)';
        if (inputTupaNumRecibo) inputTupaNumRecibo.placeholder = 'Ej. REC-2026-0045';
        if (helperTxt) helperTxt.innerHTML = 'Ingrese el código del recibo físico emitido en ventanilla de la Caja de la Municipalidad Provincial de Huamanga (mínimo 4 caracteres).';
    }

    if (!destinoCard) return;
    destinoCard.className = 'tupa-destino-card';

    if (medio === 'YAPE') {
        destinoCard.classList.add('is-yape');
        destinoCard.innerHTML = `
            <div class="tupa-destino-header">
                <span class="tupa-destino-titulo">Pagar por Yape Oficial — Recaudación Municipal</span>
            </div>
            <div class="tupa-destino-body">
                <div class="tupa-destino-datos">
                    <div class="tupa-destino-row"><span>A nombre de:</span> <strong>Municipalidad Provincial de Huamanga</strong></div>
                    <div class="tupa-destino-row">
                        <span>Número Yape:</span>
                        <span class="tupa-destino-dato-destacado">964 677 211</span>
                        <button type="button" class="tupa-btn-copiar" data-copiar="964677211">Copiar</button>
                    </div>
                    <div class="tupa-destino-row"><span>Monto exacto:</span> <strong style="color:#15803D;">S/ ${escaparHtmlSeguro(montoStr)}</strong></div>
                    <div class="tupa-destino-row">
                        <span>Asunto:</span>
                        <strong>${escaparHtmlSeguro(asuntoTexto)}</strong>
                        <button type="button" class="tupa-btn-copiar" data-copiar="${escaparHtmlSeguro(asuntoTexto)}">Copiar</button>
                    </div>
                </div>
                <div class="tupa-destino-qr-box">
                    <img src="/imagenes/yape-qr-municipal.jpg" alt="QR Yape Municipalidad Provincial de Huamanga" class="tupa-destino-qr-img" id="tupa-qr-yape-img">
                    <span class="tupa-destino-qr-caption">Clic para ampliar QR</span>
                </div>
            </div>
        `;
        const qrImg = destinoCard.querySelector('#tupa-qr-yape-img');
        if (qrImg) {
            qrImg.onclick = () => {
                abrirVisorVoucherAdmin({
                    voucher_foto_url: '/imagenes/yape-qr-municipal.jpg',
                    titulo_personalizado: 'QR Yape — Municipalidad Provincial de Huamanga (964 677 211)'
                }, false);
            };
        }
    } else if (medio === 'PLIN') {
        destinoCard.classList.add('is-plin');
        destinoCard.innerHTML = `
            <div class="tupa-destino-header">
                <span class="tupa-destino-titulo">Pagar por Plin — Recaudación Municipal</span>
            </div>
            <div class="tupa-destino-datos">
                <div class="tupa-destino-row"><span>A nombre de:</span> <strong>Municipalidad Provincial de Huamanga</strong></div>
                <div class="tupa-destino-row">
                    <span>Número Plin:</span>
                    <span class="tupa-destino-dato-destacado">966 000 123</span>
                    <button type="button" class="tupa-btn-copiar" data-copiar="966000123">Copiar</button>
                </div>
                <div class="tupa-destino-row"><span>Monto exacto:</span> <strong style="color:#15803D;">S/ ${escaparHtmlSeguro(montoStr)}</strong></div>
                <div class="tupa-destino-row"><span>Asunto:</span> <strong>${escaparHtmlSeguro(asuntoTexto)}</strong></div>
            </div>
        `;
    } else if (medio === 'TRANSFERENCIA_BCP_BN') {
        destinoCard.innerHTML = `
            <div class="tupa-destino-header">
                <span class="tupa-destino-titulo">Cuentas Bancarias Municipales</span>
            </div>
            <div class="tupa-destino-datos">
                <div class="tupa-destino-row"><span>Titular:</span> <strong>Municipalidad Provincial de Huamanga (RUC: 20143137296)</strong></div>
                <div class="tupa-destino-row">
                    <span>Banco de la Nación:</span>
                    <span class="tupa-destino-dato-destacado">00-401-000123</span>
                    <button type="button" class="tupa-btn-copiar" data-copiar="00-401-000123">Copiar</button>
                    <small>(CCI: 018-401-000401000123-00)</small>
                </div>
                <div class="tupa-destino-row">
                    <span>BCP Cuenta Corriente:</span>
                    <span class="tupa-destino-dato-destacado">220-00012345-0-01</span>
                    <button type="button" class="tupa-btn-copiar" data-copiar="220-00012345-0-01">Copiar</button>
                </div>
                <div class="tupa-destino-row"><span>Asunto / Referencia:</span> <strong>${escaparHtmlSeguro(asuntoTexto)}</strong> &bull; <span>Monto: <strong style="color:#15803D;">S/ ${escaparHtmlSeguro(montoStr)}</strong></span></div>
            </div>
        `;
    } else {
        destinoCard.innerHTML = `
            <div class="tupa-destino-header">
                <span class="tupa-destino-titulo">Pago Presencial en Ventanilla — Caja Municipal</span>
            </div>
            <div class="tupa-destino-datos">
                <div class="tupa-destino-row"><span>Entidad Receptora:</span> <strong>Municipalidad Provincial de Huamanga — Caja Municipal</strong></div>
                <div class="tupa-destino-row"><span>Ubicación:</span> <strong>Portal Municipal N° 44, Plaza Mayor de Huamanga</strong> (Lun–Vie 8:00 a.m. – 4:00 p.m.)</div>
                <div class="tupa-destino-row"><span>Asunto / Tributo:</span> <strong>${escaparHtmlSeguro(asuntoTexto)}</strong> &bull; <span>Monto: <strong style="color:#15803D;">S/ ${escaparHtmlSeguro(montoStr)}</strong></span></div>
            </div>
        `;
    }

    destinoCard.querySelectorAll('.tupa-btn-copiar').forEach(btn => {
        btn.onclick = async () => {
            const val = btn.getAttribute('data-copiar') || '';
            try {
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    await navigator.clipboard.writeText(val);
                }
                mostrarNotificacion(`Copiado al portapapeles: ${val}`);
            } catch (_) {
                mostrarNotificacion(`Dato de pago: ${val}`);
            }
        };
    });
}

function procesarArchivoVoucher(file) {
    if (!file.type.startsWith('image/')) {
        mostrarErrorModalTupa('El archivo seleccionado debe ser una imagen válida (JPG, PNG, WebP o SVG).');
        return;
    }
    const reader = new FileReader();
    reader.onload = (evt) => {
        establecerFotoVoucher(evt.target.result);
    };
    reader.readAsDataURL(file);
}

function establecerFotoVoucher(dataUrl) {
    voucherFotoBase64Tupa = dataUrl;
    if (tupaVoucherPreviewImg) tupaVoucherPreviewImg.src = dataUrl;
    if (tupaVoucherPlaceholder) tupaVoucherPlaceholder.classList.add('hidden');
    if (tupaVoucherPreviewBox) tupaVoucherPreviewBox.classList.remove('hidden');
    ocultarErrorModalTupa();
}

function limpiarFotoVoucher() {
    voucherFotoBase64Tupa = null;
    if (tupaVoucherFile) tupaVoucherFile.value = '';
    if (tupaVoucherPreviewImg) tupaVoucherPreviewImg.src = '';
    if (tupaVoucherPlaceholder) tupaVoucherPlaceholder.classList.remove('hidden');
    if (tupaVoucherPreviewBox) tupaVoucherPreviewBox.classList.add('hidden');
}

function mostrarErrorModalTupa(mensaje) {
    if (tupaAlertaTexto) tupaAlertaTexto.innerText = mensaje;
    if (tupaAlertaMensaje) tupaAlertaMensaje.classList.remove('hidden');
}

function ocultarErrorModalTupa() {
    if (tupaAlertaMensaje) tupaAlertaMensaje.classList.add('hidden');
}

function abrirModalPagoInfraccion(acta) {
    if (!acta) return;
    actaPagoEnCurso = acta;
    ocultarErrorModalTupa();
    const selectMedio = document.getElementById('tupa-medio-pago');

    if (tupaResumenPuesto) tupaResumenPuesto.innerText = `${acta.numero_acta} (${acta.codigo_puesto || '-'})`;
    if (tupaResumenMonto) tupaResumenMonto.innerText = `S/ ${Number(acta.monto_multa || 50).toFixed(2)}`;
    if (tupaRelojModal) tupaRelojModal.innerText = 'SANCION';

    const avisoObsModal = document.getElementById('tupa-aviso-observacion-previa');
    const txtObsModal = document.getElementById('tupa-aviso-observacion-texto');
    if (avisoObsModal) {
        if (acta.estado_sancion === 'OBSERVADA' && acta.pago_sancion && acta.pago_sancion.motivo_observacion) {
            if (txtObsModal) txtObsModal.innerText = acta.pago_sancion.motivo_observacion;
            avisoObsModal.classList.remove('hidden');
        } else {
            avisoObsModal.classList.add('hidden');
        }
    }

    if (selectMedio && acta.pago_sancion && acta.pago_sancion.medio_pago) {
        selectMedio.value = acta.pago_sancion.medio_pago;
    }
    if (inputTupaNumRecibo) inputTupaNumRecibo.value = (acta.pago_sancion && acta.pago_sancion.numero_recibo) || '';
    limpiarFotoVoucher();
    actualizarGuiaMedioPagoTupa();
    if (modalPagoTupa) modalPagoTupa.classList.remove('hidden');
}

function abrirModalPagoTupa() {
    actaPagoEnCurso = null;
    if (!reservaActivaComercianteCache) {
        mostrarNotificacion('No se encontró una reserva activa para adjuntar pago.', true);
        return;
    }

    ocultarErrorModalTupa();
    if (inputTupaIdReserva) inputTupaIdReserva.value = reservaActivaComercianteCache.id_reserva;

    const selectMedio = document.getElementById('tupa-medio-pago');

    // Actualizar resumen con código de puesto y tasa TUPA reales
    const codMostrar = reservaActivaComercianteCache.codigo_puesto || `Puesto #${reservaActivaComercianteCache.id_puesto}`;
    const montoMostrar = Number(reservaActivaComercianteCache.precio_tupa || 45).toFixed(2);
    if (tupaResumenPuesto) {
        tupaResumenPuesto.innerText = codMostrar;
    }
    if (tupaResumenMonto) {
        tupaResumenMonto.innerText = `S/ ${montoMostrar}`;
    }

    const avisoObsModal = document.getElementById('tupa-aviso-observacion-previa');
    const txtObsModal = document.getElementById('tupa-aviso-observacion-texto');
    const pagoPrevio = reservaActivaComercianteCache.pago_tupa || null;
    const fueObservado = Boolean(pagoPrevio && pagoPrevio.estado_pago === 'OBSERVADO');

    if (avisoObsModal) {
        if (fueObservado) {
            if (txtObsModal) txtObsModal.innerText = pagoPrevio.motivo_observacion || 'Comprobante observado por Caja Municipal.';
            avisoObsModal.classList.remove('hidden');
        } else {
            avisoObsModal.classList.add('hidden');
        }
    }

    // Si fue observado, limpiar foto anterior para que suba la corregida; si está en revisión, precargarla
    if (fueObservado) {
        if (selectMedio && pagoPrevio.medio_pago) selectMedio.value = pagoPrevio.medio_pago;
        if (inputTupaNumRecibo) inputTupaNumRecibo.value = pagoPrevio.numero_recibo || '';
        limpiarFotoVoucher();
    } else if (pagoPrevio && pagoPrevio.voucher_foto_url) {
        if (selectMedio && pagoPrevio.medio_pago) {
            selectMedio.value = pagoPrevio.medio_pago;
        }
        if (inputTupaNumRecibo) inputTupaNumRecibo.value = pagoPrevio.numero_recibo || '';
        establecerFotoVoucher(pagoPrevio.voucher_foto_url);
    } else if (!voucherFotoBase64Tupa) {
        limpiarFotoVoucher();
        if (inputTupaNumRecibo) inputTupaNumRecibo.value = '';
    }

    actualizarGuiaMedioPagoTupa();

    const contadorReloj = document.getElementById('contador-24h-reloj');
    if (tupaRelojModal && contadorReloj) {
        tupaRelojModal.innerText = contadorReloj.innerText;
    }

    if (modalPagoTupa) modalPagoTupa.classList.remove('hidden');
}

function cerrarModalPagoTupa() {
    if (modalPagoTupa) modalPagoTupa.classList.add('hidden');
    ocultarErrorModalTupa();
}

async function registrarPagoTupaSubmit() {
    if (!sesionActiva || !sesionActiva.token) {
        mostrarNotificacion('Sesión expirada. Inicie sesión nuevamente.', true);
        return;
    }

    const idReserva = inputTupaIdReserva ? inputTupaIdReserva.value : null;
    const numRecibo = inputTupaNumRecibo ? inputTupaNumRecibo.value.trim() : '';
    const selectMedio = document.getElementById('tupa-medio-pago');
    const medioPago = selectMedio ? selectMedio.value : 'YAPE';

    if (!numRecibo || numRecibo.length < 4) {
        mostrarErrorModalTupa('El número o código de operación debe tener al menos 4 caracteres.');
        if (inputTupaNumRecibo) inputTupaNumRecibo.focus();
        return;
    }

    if (!voucherFotoBase64Tupa) {
        mostrarErrorModalTupa('Debe adjuntar la captura o fotografía legible de su voucher de pago.');
        return;
    }

    const montoReal = Number((reservaActivaComercianteCache && reservaActivaComercianteCache.precio_tupa) || 45);

    try {
        if (btnConfirmarPagoTupa) {
            btnConfirmarPagoTupa.disabled = true;
            btnConfirmarPagoTupa.innerText = 'Registrando...';
        }

        const esPagoInfraccion = Boolean(actaPagoEnCurso);
        const endpointUrl = esPagoInfraccion
            ? `/api/infracciones/actas/${actaPagoEnCurso.id_acta}/pagar`
            : '/api/pagos/voucher';
        const bodyPayload = esPagoInfraccion
            ? {
                numero_recibo: numRecibo,
                medio_pago: medioPago,
                voucher_foto_url: voucherFotoBase64Tupa
            }
            : {
                id_reserva: idReserva,
                numero_recibo: numRecibo,
                medio_pago: medioPago,
                voucher_foto_url: voucherFotoBase64Tupa,
                monto: montoReal
            };

        const res = await fetch(endpointUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${sesionActiva.token}`
            },
            body: JSON.stringify(bodyPayload)
        });

        const data = await res.json();

        if (res.ok && data.ok) {
            actaPagoEnCurso = null;
            cerrarModalPagoTupa();
            limpiarFotoVoucher();
            mostrarNotificacion(esPagoInfraccion
                ? '¡Comprobante de pago de sanción registrado! Quedó en revisión municipal.'
                : '¡Comprobante TUPA registrado con éxito! Su solicitud pasó a PAGO_EN_REVISION.');
            await verificarReservaActivaComerciante();
            await verificarInfraccionesComerciante();
            if (feriaSeleccionadaComerciante) {
                cargarPlanoFeriaComerciante(feriaSeleccionadaComerciante);
            }
        } else {
            mostrarErrorModalTupa(data.error || 'No se pudo registrar el comprobante.');
        }
    } catch (err) {
        mostrarErrorModalTupa('Error de conexión al registrar comprobante: ' + err.message);
    } finally {
        if (btnConfirmarPagoTupa) {
            btnConfirmarPagoTupa.disabled = false;
            btnConfirmarPagoTupa.innerHTML = '<svg class="ui-icon" viewBox="0 0 24 24" style="stroke:currentColor;"><polyline points="20 6 9 17 4 12"/></svg> Registrar Comprobante TUPA';
        }
    }
}

// Bandeja de Conciliación de Pagos TUPA, Lienzo Interactivo 60fps (Pan + Zoom al Cursor) y Modal de Observación
let visorZoomScale = 1;
let visorPanX = 0;
let visorPanY = 0;
let visorRotacionDeg = 0;
let pagoEnInspeccionAdmin = null;
let pagoEnObservacionAdmin = null;
let visorEventosInicializados = false;

function renderizarTransformacionVisor(conTransicion = false) {
    const imgVisor = document.getElementById('visor-voucher-img');
    const lblZoom = document.getElementById('visor-zoom-level-lbl');
    if (!imgVisor) return;

    imgVisor.classList.toggle('no-transition', !conTransicion);
    imgVisor.style.transform = `translate3d(${visorPanX}px, ${visorPanY}px, 0) scale(${visorZoomScale}) rotate(${visorRotacionDeg}deg)`;
    if (lblZoom) lblZoom.innerText = `${Math.round(visorZoomScale * 100)}%`;
}

function asegurarEventosVisorZoom() {
    if (visorEventosInicializados) return;
    visorEventosInicializados = true;

    const modalVisor = document.getElementById('modal-visor-voucher-admin');
    const btnCerrarVisor = document.getElementById('btn-cerrar-visor-voucher');
    const btnZoomIn = document.getElementById('btn-visor-zoom-in');
    const btnZoomOut = document.getElementById('btn-visor-zoom-out');
    const btnZoomReset = document.getElementById('btn-visor-zoom-reset');
    const btnRotate = document.getElementById('btn-visor-rotate');
    const viewport = document.getElementById('visor-voucher-viewport');
    const imgVisor = document.getElementById('visor-voucher-img');
    const btnAprobarDir = document.getElementById('btn-visor-aprobar-directo');
    const btnObservarDir = document.getElementById('btn-visor-observar-directo');

    if (btnCerrarVisor && modalVisor) {
        btnCerrarVisor.addEventListener('click', () => modalVisor.classList.add('hidden'));
    }
    if (btnZoomIn) btnZoomIn.addEventListener('click', () => aplicarZoomVisor(visorZoomScale * 1.25, null, null, true));
    if (btnZoomOut) btnZoomOut.addEventListener('click', () => aplicarZoomVisor(visorZoomScale / 1.25, null, null, true));
    if (btnZoomReset) {
        btnZoomReset.addEventListener('click', () => {
            visorZoomScale = 1;
            visorPanX = 0;
            visorPanY = 0;
            visorRotacionDeg = 0;
            renderizarTransformacionVisor(true);
        });
    }
    if (btnRotate) {
        btnRotate.addEventListener('click', () => {
            visorRotacionDeg = (visorRotacionDeg + 90) % 360;
            renderizarTransformacionVisor(true);
        });
    }

    if (imgVisor) {
        imgVisor.addEventListener('dragstart', (e) => e.preventDefault());
        imgVisor.addEventListener('load', () => {
            visorZoomScale = 1;
            visorPanX = 0;
            visorPanY = 0;
            visorRotacionDeg = 0;
            renderizarTransformacionVisor(false);
        });
    }

    if (viewport) {
        let isDragging = false;
        let dragStartX = 0;
        let dragStartY = 0;
        let originPanX = 0;
        let originPanY = 0;

        // Bloquear auto-scroll nativo de Windows al presionar la ruedita del mouse (botón central)
        viewport.addEventListener('auxclick', (e) => {
            if (e.button === 1) e.preventDefault();
        });

        // Rueda del ratón: Zoom fluido anclado exactamente al punto bajo el cursor (estilo Figma / Google Maps)
        viewport.addEventListener('wheel', (e) => {
            e.preventDefault();
            const rect = viewport.getBoundingClientRect();
            const cursorOffsetX = e.clientX - (rect.left + rect.width / 2);
            const cursorOffsetY = e.clientY - (rect.top + rect.height / 2);
            const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
            aplicarZoomVisor(visorZoomScale * factor, cursorOffsetX, cursorOffsetY, false);
        }, { passive: false });

        // Arrastre libre a 60fps tanto con clic izquierdo (0) como presionando la ruedita del mouse (1)
        viewport.addEventListener('mousedown', (e) => {
            if (e.button !== 0 && e.button !== 1) return;
            e.preventDefault();
            isDragging = true;
            dragStartX = e.clientX;
            dragStartY = e.clientY;
            originPanX = visorPanX;
            originPanY = visorPanY;
            viewport.classList.add('is-panning');
        });

        window.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            e.preventDefault();
            visorPanX = originPanX + (e.clientX - dragStartX);
            visorPanY = originPanY + (e.clientY - dragStartY);
            renderizarTransformacionVisor(false);
        });

        window.addEventListener('mouseup', () => {
            if (!isDragging) return;
            isDragging = false;
            viewport.classList.remove('is-panning');
        });

        // Doble clic: ampliar 2.5x sobre el punto exacto o restablecer 1:1
        viewport.addEventListener('dblclick', (e) => {
            e.preventDefault();
            if (visorZoomScale > 1.15) {
                visorZoomScale = 1;
                visorPanX = 0;
                visorPanY = 0;
                renderizarTransformacionVisor(true);
            } else {
                const rect = viewport.getBoundingClientRect();
                const cursorOffsetX = e.clientX - (rect.left + rect.width / 2);
                const cursorOffsetY = e.clientY - (rect.top + rect.height / 2);
                aplicarZoomVisor(2.5, cursorOffsetX, cursorOffsetY, true);
            }
        });

        // Soporte táctil en móviles: arrastre con 1 dedo y pellizco (pinch-to-zoom) con 2 dedos
        let touchDistInicial = 0;
        let touchScaleInicial = 1;
        viewport.addEventListener('touchstart', (e) => {
            if (e.touches.length === 1) {
                isDragging = true;
                dragStartX = e.touches[0].clientX;
                dragStartY = e.touches[0].clientY;
                originPanX = visorPanX;
                originPanY = visorPanY;
            } else if (e.touches.length === 2) {
                isDragging = false;
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                touchDistInicial = Math.hypot(dx, dy);
                touchScaleInicial = visorZoomScale;
            }
        }, { passive: true });

        viewport.addEventListener('touchmove', (e) => {
            if (e.touches.length === 1 && isDragging) {
                e.preventDefault();
                visorPanX = originPanX + (e.touches[0].clientX - dragStartX);
                visorPanY = originPanY + (e.touches[0].clientY - dragStartY);
                renderizarTransformacionVisor(false);
            } else if (e.touches.length === 2 && touchDistInicial > 0) {
                e.preventDefault();
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                const nuevaDist = Math.hypot(dx, dy);
                aplicarZoomVisor(touchScaleInicial * (nuevaDist / touchDistInicial), 0, 0, false);
            }
        }, { passive: false });

        viewport.addEventListener('touchend', () => {
            isDragging = false;
            touchDistInicial = 0;
        });
    }

    if (btnAprobarDir) {
        btnAprobarDir.addEventListener('click', async () => {
            if (!pagoEnInspeccionAdmin) return;
            if (modalVisor) modalVisor.classList.add('hidden');
            await procesarConciliacionAdmin(pagoEnInspeccionAdmin.id_pago, 'APROBAR');
        });
    }

    if (btnObservarDir) {
        btnObservarDir.addEventListener('click', () => {
            if (!pagoEnInspeccionAdmin) return;
            if (modalVisor) modalVisor.classList.add('hidden');
            abrirModalObservarVoucher(pagoEnInspeccionAdmin);
        });
    }
}

function aplicarZoomVisor(nuevoScale, anchorX = null, anchorY = null, animado = false) {
    const clamped = Math.min(6.0, Math.max(0.35, nuevoScale));
    const ratio = clamped / visorZoomScale;

    if (anchorX !== null && anchorY !== null) {
        visorPanX = anchorX - (anchorX - visorPanX) * ratio;
        visorPanY = anchorY - (anchorY - visorPanY) * ratio;
    } else {
        visorPanX *= ratio;
        visorPanY *= ratio;
    }

    visorZoomScale = Number(clamped.toFixed(3));
    renderizarTransformacionVisor(animado);
}

function configurarBandejaPagosAdmin() {
    asegurarEventosVisorZoom();
    if (bandejaPagosAdminConfigurada) return;
    bandejaPagosAdminConfigurada = true;

    const btnActualizar = document.getElementById('btn-actualizar-pagos-admin');
    if (btnActualizar) {
        btnActualizar.addEventListener('click', () => cargarBandejaPagosAdmin());
    }

    const selFiltroFeriaPagos = document.getElementById('admin-pagos-filtro-feria');
    if (selFiltroFeriaPagos) {
        selFiltroFeriaPagos.addEventListener('change', () => {
            renderizarFilasBandejaPagosAdmin();
            renderizarReservasSinVoucherAdmin();
        });
    }

    // Modal Institucional de Observación de Voucher
    const modalObs = document.getElementById('modal-observar-voucher-admin');
    const btnCerrarObs = document.getElementById('btn-cerrar-modal-observar');
    const btnCancelarObs = document.getElementById('btn-cancelar-modal-observar');
    const btnConfirmarObs = document.getElementById('btn-confirmar-modal-observar');
    const inputMotivoObs = document.getElementById('obs-voucher-motivo-input');
    const errMotivoObs = document.getElementById('obs-voucher-error');

    const cerrarModalObs = () => {
        if (modalObs) modalObs.classList.add('hidden');
        pagoEnObservacionAdmin = null;
    };

    if (btnCerrarObs) btnCerrarObs.addEventListener('click', cerrarModalObs);
    if (btnCancelarObs) btnCancelarObs.addEventListener('click', cerrarModalObs);

    document.querySelectorAll('.chip-motivo-obs').forEach(chip => {
        chip.addEventListener('click', () => {
            if (inputMotivoObs) {
                inputMotivoObs.value = chip.dataset.motivo || '';
                inputMotivoObs.focus();
            }
            if (errMotivoObs) errMotivoObs.classList.add('hidden');
        });
    });

    if (btnConfirmarObs) {
        btnConfirmarObs.addEventListener('click', async () => {
            if (!pagoEnObservacionAdmin) return;
            const motivo = inputMotivoObs ? inputMotivoObs.value.trim() : '';
            if (!motivo || motivo.length < 5) {
                if (errMotivoObs) errMotivoObs.classList.remove('hidden');
                if (inputMotivoObs) inputMotivoObs.focus();
                return;
            }
            const idPagoTarget = pagoEnObservacionAdmin.id_pago;
            cerrarModalObs();
            await procesarConciliacionAdmin(idPagoTarget, 'OBSERVAR', motivo);
        });
    }
}

function abrirModalObservarVoucher(pago) {
    const modalObs = document.getElementById('modal-observar-voucher-admin');
    const elPuesto = document.getElementById('obs-voucher-puesto');
    const elCom = document.getElementById('obs-voucher-comerciante');
    const elOp = document.getElementById('obs-voucher-operacion');
    const inputMotivoObs = document.getElementById('obs-voucher-motivo-input');
    const errMotivoObs = document.getElementById('obs-voucher-error');
    if (!modalObs) return;

    pagoEnObservacionAdmin = pago;
    if (elPuesto) {
        const codigoStr = pago.codigo_puesto || `Reserva #${pago.id_reserva}`;
        elPuesto.innerText = pago.nombre_feria ? `${codigoStr} — ${pago.nombre_feria}` : codigoStr;
    }
    if (elCom) elCom.innerText = pago.comerciante_nombre || (pago.comerciante_dni ? `DNI ${pago.comerciante_dni}` : 'Comerciante Registrado');
    if (elOp) elOp.innerText = pago.numero_recibo || '-';
    if (inputMotivoObs) inputMotivoObs.value = '';
    if (errMotivoObs) errMotivoObs.classList.add('hidden');

    modalObs.classList.remove('hidden');
    setTimeout(() => {
        if (inputMotivoObs) inputMotivoObs.focus();
    }, 60);
}

function formatearEtiquetaMedioPago(medio) {
    if (!medio) return 'CAJA';
    if (medio === 'TRANSFERENCIA_BCP_BN') return 'BCP / BN';
    if (medio === 'CAJA_MUNICIPAL') return 'CAJA';
    return medio;
}

async function cargarBandejaPagosAdmin() {
    const tbody = document.getElementById('admin-pagos-pendientes-tbody');
    if (!tbody || !sesionActiva || !sesionActiva.token) return;

    try {
        const res = await fetch('/api/pagos/pendientes', {
            headers: { 'Authorization': `Bearer ${sesionActiva.token}` }
        });
        const data = await res.json();
        if (!res.ok || !data.ok) return;

        const pagos = Array.isArray(data.pagos) ? data.pagos : [];
        const reservasSinVoucher = Array.isArray(data.reservas_sin_voucher) ? data.reservas_sin_voucher : [];
        const feriasApi = Array.isArray(data.ferias) ? data.ferias : [];
        cachePagosPendientesAdmin = pagos;
        window.cacheReservasSinVoucherAdmin = reservasSinVoucher;

        // Actualizar contador global en la pestaña superior
        const badgeTabPagos = document.getElementById('admin-tab-badge-pagos');
        if (badgeTabPagos) {
            badgeTabPagos.innerText = String(pagos.length);
            badgeTabPagos.classList.toggle('has-pending', pagos.length > 0);
        }

        // Poblar selector rápido de filtro por feria preservando selección activa
        const selFiltroFeria = document.getElementById('admin-pagos-filtro-feria');
        if (selFiltroFeria) {
            const valorPrevio = selFiltroFeria.value || 'TODAS';
            const conteoPorFeria = {};
            pagos.forEach(p => {
                if (p.id_feria != null) {
                    const key = String(p.id_feria);
                    conteoPorFeria[key] = (conteoPorFeria[key] || 0) + 1;
                }
            });

            // Unir ferias registradas con cualquier feria referenciada en pagos
            const mapaFerias = new Map();
            feriasApi.forEach(f => {
                mapaFerias.set(String(f.id_feria), {
                    id_feria: f.id_feria,
                    nombre: f.nombre,
                    ordenanza_municipal: f.ordenanza_municipal
                });
            });
            pagos.forEach(p => {
                if (p.id_feria != null && !mapaFerias.has(String(p.id_feria))) {
                    mapaFerias.set(String(p.id_feria), {
                        id_feria: p.id_feria,
                        nombre: p.nombre_feria || `Feria #${p.id_feria}`,
                        ordenanza_municipal: p.ordenanza_municipal || null
                    });
                }
            });

            selFiltroFeria.innerHTML = `<option value="TODAS">Todas las ferias (${pagos.length})</option>`;
            mapaFerias.forEach(f => {
                const cant = conteoPorFeria[String(f.id_feria)] || 0;
                const opt = document.createElement('option');
                opt.value = String(f.id_feria);
                opt.innerText = `${f.nombre} (${cant})`;
                selFiltroFeria.appendChild(opt);
            });

            if ([...selFiltroFeria.options].some(o => o.value === valorPrevio)) {
                selFiltroFeria.value = valorPrevio;
            } else {
                selFiltroFeria.value = 'TODAS';
            }
        }

        renderizarFilasBandejaPagosAdmin();
        renderizarReservasSinVoucherAdmin();
        await cargarActasInfraccionAdmin();
    } catch (err) {
        console.error('Error al cargar bandeja de pagos TUPA:', err);
    }
}

async function cargarActasInfraccionAdmin() {
    const tbody = document.getElementById('admin-actas-infraccion-tbody');
    const badge = document.getElementById('admin-actas-infraccion-badge');
    if (!tbody || !sesionActiva || !sesionActiva.token) return;

    try {
        const res = await fetch('/api/infracciones/todas', {
            headers: { 'Authorization': `Bearer ${sesionActiva.token}` }
        });
        const json = await res.json();
        if (!res.ok || !json.ok || !Array.isArray(json.data)) return;

        const actas = json.data;
        if (badge) {
            const enRevision = actas.filter(a => a.estado_sancion === 'PAGO_EN_REVISION').length;
            badge.innerText = enRevision > 0 ? `${actas.length} actas (${enRevision} por validar)` : `${actas.length} actas`;
        }

        if (actas.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:22px; color:var(--muni-gray);">No hay actas de infracción registradas.</td></tr>';
            return;
        }

        tbody.innerHTML = '';
        actas.forEach(a => {
            const tr = document.createElement('tr');
            const fechaStr = a.fecha_hora ? new Date(a.fecha_hora).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' }) : '-';
            const estado = a.estado_sancion || 'PENDIENTE_PAGO';
            const montoStr = Number(a.monto_multa || 50).toFixed(2);
            const pagoInfo = a.pago_sancion
                ? `<div style="margin-top:4px;font-size:0.76rem;"><code>${escaparHtmlSeguro(a.pago_sancion.numero_recibo)}</code> (${escaparHtmlSeguro(formatearEtiquetaMedioPago(a.pago_sancion.medio_pago))})</div>`
                : '';

            tr.innerHTML = `
                <td>
                    <strong>${escaparHtmlSeguro(a.numero_acta)}</strong><br>
                    <small style="color:var(--muni-gray);">${escaparHtmlSeguro(fechaStr)}</small>
                </td>
                <td>
                    <strong>${escaparHtmlSeguro(a.comerciante_nombre || 'No registrado')}</strong><br>
                    <small style="color:var(--muni-gray);">Puesto ${escaparHtmlSeguro(a.codigo_puesto || `P-${a.id_puesto}`)} &bull; ${escaparHtmlSeguro(a.infraccion_nombre || a.tipo_infraccion)}</small>
                </td>
                <td>
                    <strong>${escaparHtmlSeguro(a.fiscalizador_nombre || '-')}</strong><br>
                    <small style="color:var(--muni-gray);">${escaparHtmlSeguro(a.fiscalizador_codigo || '')}</small>
                </td>
                <td><strong style="color:#9A3412;">S/ ${escaparHtmlSeguro(montoStr)}</strong></td>
                <td>
                    <span class="badge-pago-revision">${escaparHtmlSeguro(estado)}</span>
                    ${pagoInfo}
                </td>
                <td class="text-right">
                    <div style="display:inline-flex; gap:6px; justify-content:flex-end; flex-wrap:wrap;">
                        ${(a.pago_sancion && a.pago_sancion.voucher_foto_url) ? '<button type="button" class="btn-ver-voucher-mini btn-acta-ver-voucher">Ver Voucher</button>' : ''}
                        ${estado === 'PAGO_EN_REVISION' ? '<button type="button" class="btn-tupa-aprobar btn-acta-aprobar">Aprobar</button><button type="button" class="btn-tupa-observar btn-acta-observar">Observar</button>' : ''}
                        ${estado !== 'ANULADA' ? '<button type="button" class="btn-tupa-observar btn-acta-quitar" style="background:#FEE2E2;color:#991B1B;border-color:#FCA5A5;">Quitar</button>' : '<small style="color:#64748B;">Anulada</small>'}
                    </div>
                </td>
            `;

            const btnVer = tr.querySelector('.btn-acta-ver-voucher');
            if (btnVer) {
                btnVer.onclick = () => abrirVisorVoucherAdmin({
                    voucher_foto_url: a.pago_sancion.voucher_foto_url,
                    titulo_personalizado: `Comprobante Multa ${a.numero_acta} (${a.pago_sancion.numero_recibo})`
                }, false);
            }

            const btnAprobar = tr.querySelector('.btn-acta-aprobar');
            if (btnAprobar) {
                btnAprobar.onclick = async () => {
                    const r = await fetch(`/api/infracciones/actas/${a.id_acta}/conciliar`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${sesionActiva.token}` },
                        body: JSON.stringify({ accion: 'APROBAR' })
                    });
                    const d = await r.json();
                    if (!r.ok || !d.ok) return mostrarNotificacion(d.error || 'Error al aprobar pago.', true);
                    mostrarNotificacion(d.mensaje);
                    cargarActasInfraccionAdmin();
                };
            }

            const btnObservar = tr.querySelector('.btn-acta-observar');
            if (btnObservar) {
                btnObservar.onclick = async () => {
                    const motivo = window.prompt(`Motivo de observación para ${a.numero_acta}:`, 'Comprobante ilegible o monto incorrecto.');
                    if (!motivo) return;
                    const r = await fetch(`/api/infracciones/actas/${a.id_acta}/conciliar`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${sesionActiva.token}` },
                        body: JSON.stringify({ accion: 'OBSERVAR', motivo_observacion: motivo })
                    });
                    const d = await r.json();
                    if (!r.ok || !d.ok) return mostrarNotificacion(d.error || 'Error al observar pago.', true);
                    mostrarNotificacion(d.mensaje);
                    cargarActasInfraccionAdmin();
                };
            }

            const btnQuitar = tr.querySelector('.btn-acta-quitar');
            if (btnQuitar) {
                btnQuitar.onclick = async () => {
                    const ok = await solicitarConfirmacionUI({
                        titulo: `¿Quitar infracción ${a.numero_acta}?`,
                        chip: 'Administración Municipal',
                        mensaje: `Se anulará la multa de S/ ${montoStr} emitida a ${a.comerciante_nombre || 'este puesto'} y quedará registrada en auditoría.`,
                        textoConfirmar: 'Sí, Quitar Infracción',
                        textoCancelar: 'Cancelar',
                        variante: 'warning'
                    });
                    if (!ok) return;
                    const r = await fetch(`/api/infracciones/actas/${a.id_acta}`, {
                        method: 'DELETE',
                        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${sesionActiva.token}` },
                        body: JSON.stringify({ motivo: 'Infracción retirada por Administración Municipal / Superadmin.' })
                    });
                    const d = await r.json();
                    if (!r.ok || !d.ok) return mostrarNotificacion(d.error || 'No se pudo quitar la infracción.', true);
                    mostrarNotificacion(d.mensaje);
                    cargarActasInfraccionAdmin();
                };
            }

            tbody.appendChild(tr);
        });
    } catch (err) {
        console.error('Error al cargar actas en administración:', err);
    }
}

function renderizarReservasSinVoucherAdmin() {
    const tbody = document.getElementById('admin-reservas-sin-voucher-tbody');
    const badge = document.getElementById('admin-reservas-sin-voucher-badge');
    const selFiltroFeria = document.getElementById('admin-pagos-filtro-feria');
    if (!tbody) return;

    const todas = Array.isArray(window.cacheReservasSinVoucherAdmin) ? window.cacheReservasSinVoucherAdmin : [];
    const filtroFeriaVal = selFiltroFeria ? selFiltroFeria.value : 'TODAS';
    const filtradas = (filtroFeriaVal && filtroFeriaVal !== 'TODAS')
        ? todas.filter(r => String(r.id_feria) === String(filtroFeriaVal))
        : todas;

    if (badge) {
        badge.innerText = `${filtradas.length} ${filtradas.length === 1 ? 'reserva' : 'reservas'}`;
    }

    if (filtradas.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:22px; color:var(--muni-gray);">No hay reservas pendientes de voucher en este momento.</td></tr>';
        return;
    }

    tbody.innerHTML = '';
    const token = (sesionActiva && sesionActiva.token) ? sesionActiva.token : '';

    filtradas.forEach(item => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>
                <strong>${escaparHtmlSeguro(item.comerciante_nombre)}</strong><br>
                <small style="color:var(--muni-gray);">DNI: ${escaparHtmlSeguro(item.comerciante_dni)} &bull; Cel: ${escaparHtmlSeguro(item.comerciante_telefono)}</small>
            </td>
            <td>
                <strong>${escaparHtmlSeguro(item.codigo_puesto)}</strong><br>
                <small style="color:var(--muni-gray);">${escaparHtmlSeguro(item.nombre_feria)}</small>
            </td>
            <td><strong>S/ ${Number(item.precio_tupa || 45).toFixed(2)}</strong></td>
            <td><span class="badge-pago-revision">RESERVADO (Sin voucher)</span></td>
            <td class="text-right">
                <button type="button" class="btn-admin-liberar-tabla" style="background:#15803D; color:#fff; border:none; border-radius:8px; padding:7px 12px; font-weight:700; font-size:0.80rem; cursor:pointer;">
                    Poner Disponible (Verde)
                </button>
            </td>
        `;

        const btn = tr.querySelector('.btn-admin-liberar-tabla');
        if (btn) {
            btn.onclick = async () => {
                const confirmado = await solicitarConfirmacionUI({
                    titulo: `¿Liberar el puesto ${item.codigo_puesto}?`,
                    chip: 'Gestión de Catastro',
                    mensaje: `Se cancelará la reserva de ${item.comerciante_nombre} (DNI ${item.comerciante_dni}) y el puesto volverá a estar disponible en verde.`,
                    textoConfirmar: 'Sí, Poner en Verde',
                    textoCancelar: 'Cancelar',
                    variante: 'warning'
                });
                if (!confirmado) return;

                try {
                    const res = await fetch(`/api/catastro/puestos/${item.id_puesto}/liberar`, {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    const data = await res.json();
                    if (!res.ok || !data.ok) {
                        mostrarNotificacion(data.error || 'No se pudo liberar el puesto.', true);
                        return;
                    }
                    mostrarNotificacion(data.mensaje || `Puesto ${item.codigo_puesto} liberado (verde).`);
                    cargarBandejaPagosAdmin();
                } catch (_) {
                    mostrarNotificacion('Error de conexión al liberar el puesto.', true);
                }
            };
        }

        tbody.appendChild(tr);
    });
}

function renderizarFilasBandejaPagosAdmin() {
    const tbody = document.getElementById('admin-pagos-pendientes-tbody');
    const badgeCount = document.getElementById('admin-pagos-pendientes-badge');
    const selFiltroFeria = document.getElementById('admin-pagos-filtro-feria');
    if (!tbody) return;

    const todosLosPagos = Array.isArray(cachePagosPendientesAdmin) ? cachePagosPendientesAdmin : [];
    const filtroFeriaVal = selFiltroFeria ? selFiltroFeria.value : 'TODAS';

    const pagosFiltrados = (filtroFeriaVal && filtroFeriaVal !== 'TODAS')
        ? todosLosPagos.filter(p => String(p.id_feria) === String(filtroFeriaVal))
        : todosLosPagos;

    if (badgeCount) {
        if (filtroFeriaVal && filtroFeriaVal !== 'TODAS') {
            badgeCount.innerText = `${pagosFiltrados.length} de ${todosLosPagos.length} pendientes`;
        } else {
            badgeCount.innerText = `${todosLosPagos.length} ${todosLosPagos.length === 1 ? 'pendiente' : 'pendientes'}`;
        }
    }

    if (pagosFiltrados.length === 0) {
        const msgVacio = (filtroFeriaVal && filtroFeriaVal !== 'TODAS' && todosLosPagos.length > 0)
            ? 'No existen comprobantes TUPA pendientes para la feria seleccionada.'
            : 'No existen comprobantes TUPA pendientes de conciliación en este momento.';
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:26px; color:var(--muni-gray);">${msgVacio}</td></tr>`;
        return;
    }

    tbody.innerHTML = '';
    pagosFiltrados.forEach(p => {
        const tr = document.createElement('tr');
        const puestoStr = p.codigo_puesto || `Puesto #${p.id_reserva}`;
        const feriaStr = p.nombre_feria || 'Feria Municipal';
        const ordenanzaTag = p.ordenanza_municipal ? ` &bull; ${p.ordenanza_municipal}` : '';
        const titularStr = (p.comerciante_nombre && !p.comerciante_nombre.includes('undefined'))
            ? p.comerciante_nombre
            : 'Comerciante Empadronado';
        const dniStr = p.comerciante_dni ? `DNI: ${p.comerciante_dni}` : '';
        const canalTag = formatearEtiquetaMedioPago(p.medio_pago);

        tr.innerHTML = `
            <td>
                <div class="tupa-col-puesto-code">${escaparHtmlSeguro(puestoStr)}</div>
                <small class="tupa-col-feria-sub">${escaparHtmlSeguro(feriaStr)}${ordenanzaTag ? ` &bull; ${escaparHtmlSeguro(p.ordenanza_municipal)}` : ''}</small>
            </td>
            <td>
                <div style="font-weight:600;">${escaparHtmlSeguro(titularStr)}</div>
                <small style="color:var(--muni-gray);">${escaparHtmlSeguro(dniStr)}</small>
            </td>
            <td><span class="canal-pago-pill">${escaparHtmlSeguro(canalTag)}</span><code>${escaparHtmlSeguro(p.numero_recibo)}</code></td>
            <td><strong style="color:#15803D;">S/ ${Number(p.monto || 45).toFixed(2)}</strong></td>
            <td>
                <button type="button" class="btn-ver-voucher-mini" data-id-pago="${p.id_pago}">
                    <svg class="ui-icon" style="width:14px;height:14px;" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
                    Ver / Zoom
                </button>
            </td>
            <td style="text-align:right;">
                <div style="display:inline-flex; gap:8px; justify-content:flex-end;">
                    <button type="button" class="btn-tupa-aprobar" data-id-pago="${p.id_pago}">
                        <svg class="ui-icon" style="width:14px;height:14px;stroke:currentColor;" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>
                        Aprobar
                    </button>
                    <button type="button" class="btn-tupa-observar" data-id-pago="${p.id_pago}">
                        Observar
                    </button>
                </div>
            </td>
        `;

        const btnVer = tr.querySelector('.btn-ver-voucher-mini');
        if (btnVer) {
            btnVer.onclick = () => abrirVisorVoucherAdmin(p, true);
        }

        const btnAprobar = tr.querySelector('.btn-tupa-aprobar');
        if (btnAprobar) {
            btnAprobar.onclick = () => procesarConciliacionAdmin(p.id_pago, 'APROBAR');
        }

        const btnObservar = tr.querySelector('.btn-tupa-observar');
        if (btnObservar) {
            btnObservar.onclick = () => abrirModalObservarVoucher(p);
        }

        tbody.appendChild(tr);
    });
}

function abrirVisorVoucherAdmin(pago, esPagoTupa = true) {
    asegurarEventosVisorZoom();
    const modalVisor = document.getElementById('modal-visor-voucher-admin');
    const imgVisor = document.getElementById('visor-voucher-img');
    const tituloVisor = document.getElementById('visor-voucher-titulo');
    const subFeriaVisor = document.getElementById('visor-voucher-subferia');
    const footerAdmin = document.getElementById('visor-voucher-admin-footer');
    const metaInfo = document.getElementById('visor-voucher-meta-info');
    if (!modalVisor || !imgVisor) return;

    pagoEnInspeccionAdmin = esPagoTupa ? pago : null;

    if (tituloVisor) {
        const canal = formatearEtiquetaMedioPago(pago.medio_pago);
        tituloVisor.innerText = esPagoTupa
            ? `[${canal}] Operación ${pago.numero_recibo} — ${pago.codigo_puesto || 'Reserva #' + pago.id_reserva}`
            : (pago.titulo_personalizado || 'Evidencia Fotográfica');
    }

    if (subFeriaVisor) {
        if (esPagoTupa && pago.nombre_feria) {
            const ordTxt = pago.ordenanza_municipal ? ` (${pago.ordenanza_municipal})` : '';
            const titTxt = pago.comerciante_nombre ? ` • Titular: ${pago.comerciante_nombre}` : '';
            subFeriaVisor.innerText = `${pago.nombre_feria}${ordTxt}${titTxt}`;
            subFeriaVisor.classList.remove('hidden');
        } else {
            subFeriaVisor.innerText = '';
            subFeriaVisor.classList.add('hidden');
        }
    }

    if (footerAdmin) {
        if (esPagoTupa) {
            footerAdmin.classList.remove('hidden');
            if (metaInfo) {
                const feriaFooter = pago.nombre_feria ? `<strong>Feria:</strong> ${escaparHtmlSeguro(pago.nombre_feria)} &bull; ` : '';
                metaInfo.innerHTML = `${feriaFooter}<strong>Operación:</strong> <code>${escaparHtmlSeguro(pago.numero_recibo)}</code> &bull; <strong>Tasa TUPA:</strong> <span style="color:#15803D;font-weight:700;">S/ ${Number(pago.monto || 45).toFixed(2)}</span>`;
            }
        } else {
            footerAdmin.classList.add('hidden');
        }
    }

    visorZoomScale = 1;
    visorPanX = 0;
    visorPanY = 0;
    visorRotacionDeg = 0;
    renderizarTransformacionVisor(false);
    imgVisor.src = sanitizarUrlImagenSegura(pago.voucher_foto_url) || '';
    modalVisor.classList.remove('hidden');
}

async function procesarConciliacionAdmin(idPago, accion, motivoObservacion = null) {
    if (!sesionActiva || !sesionActiva.token) return;
    try {
        const res = await fetch(`/api/pagos/${idPago}/conciliar`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${sesionActiva.token}`
            },
            body: JSON.stringify({
                accion,
                motivo_observacion: motivoObservacion
            })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
            mostrarNotificacion(data.error || 'No se pudo procesar el dictamen del pago.', true);
            return;
        }
        mostrarNotificacion(data.mensaje || 'Dictamen registrado exitosamente.');
        await cargarBandejaPagosAdmin();
        await cargarTableroFeriasAdmin();
        await sincronizarFiltrosYReporteAdmin();
    } catch (err) {
        mostrarNotificacion('Error al conciliar pago: ' + err.message, true);
    }
}

// ============================================================================
// HISTORIA FSAH-13 / HU-10: REPORTE ANALÍTICO CONSOLIDADO (Aldo Yanasupo)
// Ocupación de puestos, demanda eléctrica vs 15 kW, recaudación TUPA y actas
// ============================================================================
let reporteEventosInicializados = false;
let cacheFiltrosReporte = { ferias: [], vias: [], sectores: [] };

function configurarReporteConsolidadoAdmin() {
    if (reporteEventosInicializados) return;
    reporteEventosInicializados = true;

    const btnIrReporte = document.getElementById('btn-ir-reporte-consolidado');
    const selFeria = document.getElementById('rep-filtro-feria');
    const selVia = document.getElementById('rep-filtro-via');
    const selSector = document.getElementById('rep-filtro-sector');
    const btnLimpiar = document.getElementById('btn-limpiar-filtros-reporte');
    const btnActualizar = document.getElementById('btn-actualizar-reporte-admin');

    if (btnIrReporte) {
        btnIrReporte.addEventListener('click', () => {
            sincronizarFiltrosYReporteAdmin();
            const sec = document.getElementById('admin-seccion-reporte-consolidado');
            if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    }

    if (selFeria) {
        selFeria.addEventListener('change', () => {
            repoblarSelectoresDependientesReporte();
            cargarReporteConsolidadoAdmin();
        });
    }

    if (selVia) {
        selVia.addEventListener('change', () => {
            repoblarSelectoresDependientesReporte();
            cargarReporteConsolidadoAdmin();
        });
    }

    if (selSector) {
        selSector.addEventListener('change', () => {
            cargarReporteConsolidadoAdmin();
        });
    }

    if (btnLimpiar) {
        btnLimpiar.addEventListener('click', () => {
            if (selFeria) selFeria.value = 'TODAS';
            if (selVia) selVia.value = 'TODAS';
            repoblarSelectoresDependientesReporte();
            if (selSector) selSector.value = 'TODOS';
            cargarReporteConsolidadoAdmin();
        });
    }

    if (btnActualizar) {
        btnActualizar.addEventListener('click', async () => {
            await sincronizarFiltrosYReporteAdmin();
            mostrarNotificacion('Reporte analítico consolidado actualizado.');
        });
    }
}

function repoblarSelectoresDependientesReporte() {
    const selFeria = document.getElementById('rep-filtro-feria');
    const selVia = document.getElementById('rep-filtro-via');
    const selSector = document.getElementById('rep-filtro-sector');
    if (!selSector) return;

    const feriaVal = selFeria ? selFeria.value : 'TODAS';
    const viaVal = selVia ? selVia.value : 'TODAS';
    const sectorPrevio = selSector.value;

    let sectoresDisp = cacheFiltrosReporte.sectores || [];
    if (feriaVal && feriaVal !== 'TODAS') {
        sectoresDisp = sectoresDisp.filter(s => String(s.id_feria) === String(feriaVal));
    }
    if (viaVal && viaVal !== 'TODAS') {
        sectoresDisp = sectoresDisp.filter(s => String(s.id_via) === String(viaVal));
    }

    selSector.innerHTML = '<option value="TODOS">Todos los sectores comerciales</option>';
    sectoresDisp.forEach(s => {
        const opt = document.createElement('option');
        opt.value = String(s.id_sector);
        opt.innerText = `${s.nombre_sector} (${s.giro_comercial || 'General'})`;
        selSector.appendChild(opt);
    });

    if ([...selSector.options].some(o => o.value === sectorPrevio)) {
        selSector.value = sectorPrevio;
    } else {
        selSector.value = 'TODOS';
    }
}

async function sincronizarFiltrosYReporteAdmin() {
    if (!sesionActiva || !sesionActiva.token) return;
    const cardReporte = document.getElementById('admin-seccion-reporte-consolidado');

    try {
        const resFiltros = await fetch('/api/reportes/filtros', {
            headers: { 'Authorization': `Bearer ${sesionActiva.token}` }
        });

        if (resFiltros.status === 403) {
            if (cardReporte) cardReporte.classList.add('hidden');
            return;
        }
        if (cardReporte) cardReporte.classList.remove('hidden');

        const jsonFiltros = await resFiltros.json();
        if (resFiltros.ok && jsonFiltros.ok && jsonFiltros.data) {
            cacheFiltrosReporte = jsonFiltros.data;

            const selFeria = document.getElementById('rep-filtro-feria');
            const selVia = document.getElementById('rep-filtro-via');

            if (selFeria) {
                const prevFeria = selFeria.value;
                selFeria.innerHTML = '<option value="TODAS">Todas las ferias registradas</option>';
                (cacheFiltrosReporte.ferias || []).forEach(f => {
                    const opt = document.createElement('option');
                    opt.value = String(f.id_feria);
                    opt.innerText = `${f.nombre} (${f.ordenanza_municipal})`;
                    selFeria.appendChild(opt);
                });
                if ([...selFeria.options].some(o => o.value === prevFeria)) {
                    selFeria.value = prevFeria;
                }
            }

            if (selVia) {
                const prevVia = selVia.value;
                selVia.innerHTML = '<option value="TODAS">Todas las avenidas y vías</option>';
                (cacheFiltrosReporte.vias || []).forEach(v => {
                    const opt = document.createElement('option');
                    opt.value = String(v.id_via);
                    opt.innerText = `${v.nombre_via} (${v.tipo_via})`;
                    selVia.appendChild(opt);
                });
                if ([...selVia.options].some(o => o.value === prevVia)) {
                    selVia.value = prevVia;
                }
            }

            repoblarSelectoresDependientesReporte();
        }

        await cargarReporteConsolidadoAdmin();
    } catch (err) {
        console.error('Error sincronizando filtros de reporte consolidado:', err);
    }
}

async function cargarReporteConsolidadoAdmin() {
    if (!sesionActiva || !sesionActiva.token) return;

    const selFeria = document.getElementById('rep-filtro-feria');
    const selVia = document.getElementById('rep-filtro-via');
    const selSector = document.getElementById('rep-filtro-sector');

    const url = new URL('/api/reportes/consolidado', window.location.origin);
    if (selFeria && selFeria.value && selFeria.value !== 'TODAS') {
        url.searchParams.set('id_feria', selFeria.value);
    }
    if (selVia && selVia.value && selVia.value !== 'TODAS') {
        url.searchParams.set('id_via', selVia.value);
    }
    if (selSector && selSector.value && selSector.value !== 'TODOS') {
        url.searchParams.set('id_sector', selSector.value);
    }

    try {
        const res = await fetch(url.toString(), {
            headers: { 'Authorization': `Bearer ${sesionActiva.token}` }
        });
        const json = await res.json();
        if (!res.ok || !json.ok || !json.data) return;

        renderizarReporteConsolidadoUI(json.data);
    } catch (err) {
        console.error('Error cargando reporte analítico consolidado:', err);
    }
}

function renderizarReporteConsolidadoUI(reporte) {
    const r = reporte.resumen || {};
    const sectores = reporte.sectores || [];

    const elOcupPct = document.getElementById('rep-kpi-ocupacion-pct');
    const elBarOcup = document.getElementById('rep-bar-ocupacion');
    const elOcupDet = document.getElementById('rep-kpi-ocupacion-det');

    const pctOcup = Number(r.porcentaje_ocupacion || 0);
    if (elOcupPct) elOcupPct.innerText = `${pctOcup.toFixed(1)}%`;
    if (elBarOcup) elBarOcup.style.width = `${Math.min(100, Math.max(0, pctOcup))}%`;
    if (elOcupDet) {
        elOcupDet.innerText = `${r.puestos_ocupados || 0} ocupados de ${r.total_puestos || 0} puestos (${r.puestos_disponibles || 0} disp. • ${r.puestos_bloqueados || 0} bloq.)`;
    }

    const elEnergiaKw = document.getElementById('rep-kpi-energia-kw');
    const elBarEnergia = document.getElementById('rep-bar-energia');
    const elEnergiaDet = document.getElementById('rep-kpi-energia-det');

    const consKw = Number(r.potencia_consumida_kw || 0);
    const limKw = Number(r.limite_potencia_kw || 15);
    const dispKw = Number(r.potencia_disponible_kw ?? Math.max(0, limKw - consKw));
    const pctEnergia = Number(r.porcentaje_energia || 0);

    if (elEnergiaKw) elEnergiaKw.innerText = `${consKw.toFixed(2)} / ${limKw.toFixed(2)} kW`;
    if (elBarEnergia) {
        elBarEnergia.style.width = `${Math.min(100, Math.max(0, pctEnergia))}%`;
        elBarEnergia.className = `reporte-progress-fill ${pctEnergia >= 90 ? 'fill-danger' : 'fill-gold'}`;
    }
    if (elEnergiaDet) {
        elEnergiaDet.innerText = `${pctEnergia.toFixed(1)}% del límite • Disponible: ${dispKw.toFixed(2)} kW`;
    }

    const elRecaudacion = document.getElementById('rep-kpi-recaudacion');
    const elRecaudacionDet = document.getElementById('rep-kpi-recaudacion-det');
    const montoRec = Number(r.recaudacion_tupa_soles || 0);
    const montoRev = Number(r.recaudacion_en_revision_soles || 0);

    if (elRecaudacion) elRecaudacion.innerText = `S/ ${montoRec.toFixed(2)}`;
    if (elRecaudacionDet) {
        elRecaudacionDet.innerText = `${r.pagos_conciliados || 0} pagos conciliados • En revisión: S/ ${montoRev.toFixed(2)}`;
    }

    const elActas = document.getElementById('rep-kpi-actas');
    const elActasDet = document.getElementById('rep-kpi-actas-det');
    const grav = r.actas_por_gravedad || { MUY_GRAVE: 0, GRAVE: 0, LEVE: 0 };

    if (elActas) elActas.innerText = String(r.total_actas_infraccion || 0);
    if (elActasDet) {
        elActasDet.innerText = `Muy graves: ${grav.MUY_GRAVE || 0} • Graves: ${grav.GRAVE || 0} • Leves: ${grav.LEVE || 0}`;
    }

    const lblTotalSectores = document.getElementById('rep-lbl-total-sectores');
    if (lblTotalSectores) {
        lblTotalSectores.innerText = `${sectores.length} ${sectores.length === 1 ? 'sector evaluado' : 'sectores evaluados'}`;
    }

    const tbody = document.getElementById('rep-sectores-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (sectores.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" style="text-align:center; padding:24px; color:var(--muni-gray);">
                    Sin sectores con puestos delimitados para el filtro seleccionado. Todas las métricas se mantienen en 0.
                </td>
            </tr>
        `;
        return;
    }

    sectores.forEach(sec => {
        const tr = document.createElement('tr');
        const sinActividad = sec.puestos_ocupados === 0 && sec.recaudacion_tupa_soles === 0 && sec.total_actas_infraccion === 0;
        const alertaInfracciones = sec.total_actas_infraccion > 0;

        let pillHtml = '<span class="rep-pill-estado rep-pill-activo">Operativo</span>';
        if (sinActividad) {
            pillHtml = '<span class="rep-pill-estado rep-pill-sin-actividad">Sin actividad (0%)</span>';
        } else if (alertaInfracciones) {
            pillHtml = '<span class="rep-pill-estado rep-pill-alerta">Supervisión requerida</span>';
        }

        tr.innerHTML = `
            <td>
                <div style="font-weight:700; color:#122B34;">${sec.nombre_sector}</div>
                <small style="color:#5B6B73;">${sec.nombre_feria} &bull; ${sec.ordenanza_municipal}</small>
            </td>
            <td>
                <div style="font-weight:600;">${sec.ubicacion_calle || sec.nombre_via}</div>
                <small style="color:#5B6B73;">${sec.giro_comercial || 'General'}</small>
            </td>
            <td>
                <strong>${sec.puestos_ocupados}</strong> / ${sec.total_puestos}
                <small style="display:block; color:#5B6B73;">${sec.puestos_disponibles} disp. &bull; ${sec.puestos_bloqueados} bloq.</small>
            </td>
            <td><strong style="color:#183B46;">${Number(sec.porcentaje_ocupacion || 0).toFixed(1)}%</strong></td>
            <td>
                <strong style="color:#15803D;">S/ ${Number(sec.recaudacion_tupa_soles || 0).toFixed(2)}</strong>
                ${sec.recaudacion_en_revision_soles > 0 ? `<small style="display:block; color:#A68342;">Rev: S/ ${Number(sec.recaudacion_en_revision_soles).toFixed(2)}</small>` : ''}
            </td>
            <td><strong>${sec.total_actas_infraccion || 0}</strong></td>
            <td>${pillHtml}</td>
        `;
        tbody.appendChild(tr);
    });
}

// ============================================================================
// SISTEMA DE NOTIFICACIONES FLOTANTES Y MODAL DE CONFIRMACIÓN FERIASEGURA
// ============================================================================
let timerToast = null;

function escaparHtmlSeguro(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sanitizarUrlImagenSegura(url) {
    if (typeof url !== 'string') return '';
    const limpio = url.trim();
    if (!limpio) return '';
    if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s.]+$/i.test(limpio)) {
        return limpio;
    }
    if (/^(\/imagenes\/|https:\/\/)[^\s"'<>]+$/i.test(limpio) && !limpio.includes('..')) {
        return limpio;
    }
    return '';
}

function mostrarNotificacion(mensaje, esError = false) {
    if (!toastNotificacion) return;
    if (timerToast) clearTimeout(timerToast);

    toastNotificacion.style.backgroundColor = '';
    toastNotificacion.classList.remove('toast-is-error', 'toast-is-success');
    toastNotificacion.classList.add(esError ? 'toast-is-error' : 'toast-is-success');

    const titulo = esError ? 'Atención requerida' : 'Notificación del sistema';
    const iconoSvg = esError
        ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`
        : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;

    toastNotificacion.innerHTML = `
        <span class="toast-fs-icon" aria-hidden="true">${iconoSvg}</span>
        <div class="toast-fs-content">
            <strong class="toast-fs-title">${titulo}</strong>
            <span class="toast-fs-msg">${escaparHtmlSeguro(mensaje)}</span>
        </div>
        <button type="button" class="toast-fs-close" aria-label="Cerrar aviso">&times;</button>
    `;

    const btnCerrarToast = toastNotificacion.querySelector('.toast-fs-close');
    if (btnCerrarToast) {
        btnCerrarToast.onclick = () => {
            if (timerToast) clearTimeout(timerToast);
            toastNotificacion.classList.add('hidden');
        };
    }

    toastNotificacion.classList.remove('hidden');

    timerToast = setTimeout(() => {
        toastNotificacion.classList.add('hidden');
    }, 3600);
}

let resolverConfirmacionActiva = null;

function solicitarConfirmacionUI({
    titulo = '¿Confirmar esta acción?',
    chip = 'Confirmación municipal',
    mensaje = 'Verifique los datos antes de continuar.',
    textoConfirmar = 'Sí, Confirmar',
    textoCancelar = 'Cancelar',
    variante = 'danger'
} = {}) {
    const modal = document.getElementById('modal-confirmacion-fs');
    const elTitulo = document.getElementById('confirm-fs-titulo');
    const elChip = document.getElementById('confirm-fs-chip');
    const elMensaje = document.getElementById('confirm-fs-mensaje');
    const elRing = document.getElementById('confirm-fs-icon-ring');
    const btnAceptar = document.getElementById('btn-confirm-fs-aceptar');
    const lblAceptar = document.getElementById('confirm-fs-btn-label');
    const btnCancelar = document.getElementById('btn-confirm-fs-cancelar');
    const btnCerrar = document.getElementById('btn-cerrar-confirm-fs');

    if (!modal || !btnAceptar || !btnCancelar) {
        return Promise.resolve(true);
    }

    if (resolverConfirmacionActiva) {
        resolverConfirmacionActiva(false);
        resolverConfirmacionActiva = null;
    }

    if (elTitulo) elTitulo.innerText = titulo;
    if (elChip) elChip.innerText = chip;
    if (elMensaje) elMensaje.innerText = mensaje;
    if (lblAceptar) lblAceptar.innerText = textoConfirmar;
    btnCancelar.innerText = textoCancelar;

    const esWarning = variante === 'warning';
    const esLogout = variante === 'logout';
    modal.classList.toggle('is-logout-modal', esLogout);

    if (elRing) {
        elRing.className = `confirm-fs-icon-ring ${esLogout ? 'is-logout' : (esWarning ? 'is-warning' : 'is-danger')}`;
        if (esLogout) {
            elRing.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`;
        } else if (esWarning) {
            elRing.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
        } else {
            elRing.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>`;
        }
    }

    btnAceptar.className = `confirm-fs-btn-accept ${esLogout ? 'is-logout' : (esWarning ? 'is-warning' : 'is-danger')}`;
    modal.classList.remove('hidden');

    return new Promise((resolve) => {
        resolverConfirmacionActiva = resolve;

        const finalizar = (resultado) => {
            modal.classList.add('hidden');
            document.removeEventListener('keydown', onKeyDown);
            resolverConfirmacionActiva = null;
            resolve(resultado);
        };

        const onKeyDown = (ev) => {
            if (ev.key === 'Escape') finalizar(false);
        };

        btnAceptar.onclick = () => finalizar(true);
        btnCancelar.onclick = () => finalizar(false);
        if (btnCerrar) btnCerrar.onclick = () => finalizar(false);
        modal.onclick = (ev) => {
            if (ev.target === modal) finalizar(false);
        };
        document.addEventListener('keydown', onKeyDown);
        setTimeout(() => btnAceptar.focus(), 40);
    });
}

// ============================================================================
// HISTORIA FSAH-11: MÓDULO MÓVIL DE FISCALIZACIÓN EN CAMPO CON LECTOR QR
// Subgerencia de Serenazgo y Fiscalización - Jhover Erickson Vasquez Quispe
// ============================================================================

let html5QrCodeInstance = null;
let escanerFiscalizacionActivo = false;
let camaraFacingMode = 'environment';
let moduloFiscalizacionInicializado = false;

// Referencias DOM del Módulo de Fiscalización
const boxFiscalizacionMovil = document.getElementById('box-fiscalizacion-movil');
const fiscalizacionInspectorCodigo = document.getElementById('fiscalizacion-inspector-codigo');
const btnIniciarCamara = document.getElementById('btn-iniciar-camara');
const btnDetenerCamara = document.getElementById('btn-detener-camara');
const btnCambiarCamara = document.getElementById('btn-cambiar-camara');
const qrReticle = document.getElementById('qr-reticle');
const qrPlaceholder = document.getElementById('qr-placeholder');
const scannerStatusText = document.getElementById('scanner-status-text');
const fiscalizacionLoading = document.getElementById('fiscalizacion-loading');

const resultadoConforme = document.getElementById('fiscalizacion-resultado-conforme');
const conformeFotoTitular = document.getElementById('conforme-foto-titular');
const conformeTitularNombre = document.getElementById('conforme-titular-nombre');
const conformeTitularDni = document.getElementById('conforme-titular-dni');
const conformeGiroComercial = document.getElementById('conforme-giro-comercial');
const conformeSisfoh = document.getElementById('conforme-sisfoh');
const conformeCodigoPuesto = document.getElementById('conforme-codigo-puesto');
const conformeFeriaNombre = document.getElementById('conforme-feria-nombre');
const conformeOrdenanza = document.getElementById('conforme-ordenanza');
const conformeUbicacion = document.getElementById('conforme-ubicacion');
const conformeVigencia = document.getElementById('conforme-vigencia');
const conformeCargaTotalBadge = document.getElementById('conforme-carga-total-badge');
const conformeArtefactosTbody = document.getElementById('conforme-artefactos-tbody');
const conformeTotalPotenciaCell = document.getElementById('conforme-total-potencia-cell');
const btnConformeNuevoEscaneo = document.getElementById('btn-conforme-nuevo-escaneo');

const resultadoAlerta = document.getElementById('fiscalizacion-resultado-alerta');
const alertaMotivoTexto = document.getElementById('alerta-motivo-texto');
const btnAlertaReintentar = document.getElementById('btn-alerta-reintentar');

const fiscalizacionManualInput = document.getElementById('fiscalizacion-manual-input');
const btnVerificarManual = document.getElementById('btn-verificar-manual');
const btnSubirImagenQr = document.getElementById('btn-subir-imagen-qr');
const inputFiscQrArchivo = document.getElementById('input-fisc-qr-archivo');
const btnActualizarHistorialFisc = document.getElementById('btn-actualizar-historial-fisc');
const fiscalizacionHistorialTbody = document.getElementById('fiscalizacion-historial-tbody');

function inicializarModuloFiscalizacion(usuario) {
    const codigoInspector = (usuario && usuario.funcionario && usuario.funcionario.codigo_institucional)
        ? usuario.funcionario.codigo_institucional
        : ((usuario && usuario.identificador) || 'FIS-2026-05');

    if (fiscalizacionInspectorCodigo) {
        fiscalizacionInspectorCodigo.innerText = codigoInspector;
    }

    const drawerUserName = document.getElementById('fisc-drawer-user-name');
    const drawerUserCode = document.getElementById('fisc-drawer-user-code');
    if (drawerUserName && usuario) drawerUserName.innerText = usuario.nombre_completo || '-';
    if (drawerUserCode) drawerUserCode.innerText = codigoInspector;

    ocultarResultadosFiscalizacion();

    if (!moduloFiscalizacionInicializado) {
        vincularEventosFiscalizacion();
        moduloFiscalizacionInicializado = true;
    }

    cambiarVistaFiscalizador('escaner');
    cargarHistorialFiscalizacion();
    inicializarModuloActasInfraccion(usuario);
}

function cambiarVistaFiscalizador(vista) {
    const vistas = ['actas', 'escaner', 'bitacora'];
    const vistaObjetivo = vistas.includes(vista) ? vista : 'actas';

    if (vistaObjetivo !== 'escaner') {
        detenerEscanerFiscalizacion();
    }

    vistas.forEach(v => {
        const pane = document.getElementById(`fisc-view-${v}`);
        if (pane) pane.classList.toggle('hidden', v !== vistaObjetivo);
    });

    document.querySelectorAll('.fisc-view-tab').forEach(tab => {
        const activo = tab.dataset.fiscView === vistaObjetivo;
        tab.classList.toggle('active', activo);
        tab.setAttribute('aria-selected', activo ? 'true' : 'false');
    });

    document.querySelectorAll('.fisc-drawer-link').forEach(link => {
        link.classList.toggle('active', link.dataset.fiscView === vistaObjetivo);
    });

    cerrarDrawerFiscalizador();
}

function abrirDrawerFiscalizador() {
    const drawer = document.getElementById('fisc-mobile-drawer');
    const backdrop = document.getElementById('fisc-mobile-backdrop');
    const btnMenu = document.getElementById('btn-fisc-mobile-menu');
    if (drawer) drawer.classList.remove('hidden');
    if (backdrop) backdrop.classList.remove('hidden');
    if (btnMenu) btnMenu.setAttribute('aria-expanded', 'true');
}

function cerrarDrawerFiscalizador() {
    const drawer = document.getElementById('fisc-mobile-drawer');
    const backdrop = document.getElementById('fisc-mobile-backdrop');
    const btnMenu = document.getElementById('btn-fisc-mobile-menu');
    if (drawer) drawer.classList.add('hidden');
    if (backdrop) backdrop.classList.add('hidden');
    if (btnMenu) btnMenu.setAttribute('aria-expanded', 'false');
}

function vincularEventosFiscalizacion() {
    document.querySelectorAll('.fisc-view-tab, .fisc-drawer-link').forEach(btn => {
        btn.addEventListener('click', () => {
            if (btn.dataset.fiscView) {
                cambiarVistaFiscalizador(btn.dataset.fiscView);
            }
        });
    });

    const btnMobileMenu = document.getElementById('btn-fisc-mobile-menu');
    const btnMobileProfile = document.getElementById('btn-fisc-mobile-profile');
    const btnDrawerClose = document.getElementById('btn-fisc-drawer-close');
    const drawerBackdrop = document.getElementById('fisc-mobile-backdrop');
    const btnDrawerLogout = document.getElementById('btn-fisc-drawer-logout');

    if (btnMobileMenu) btnMobileMenu.addEventListener('click', abrirDrawerFiscalizador);
    if (btnMobileProfile) btnMobileProfile.addEventListener('click', abrirDrawerFiscalizador);
    if (btnDrawerClose) btnDrawerClose.addEventListener('click', cerrarDrawerFiscalizador);
    if (drawerBackdrop) drawerBackdrop.addEventListener('click', cerrarDrawerFiscalizador);
    if (btnDrawerLogout) {
        btnDrawerLogout.addEventListener('click', () => {
            cerrarDrawerFiscalizador();
            confirmarCerrarSesion();
        });
    }

    document.querySelectorAll('.fisc-mobile-collapse-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const targetId = btn.dataset.collapseTarget;
            const card = targetId ? document.getElementById(targetId) : null;
            if (!card) return;
            const collapsed = card.classList.toggle('is-mobile-collapsed');
            btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        });
    });

    const btnConformeIrActa = document.getElementById('btn-conforme-ir-acta');
    if (btnConformeIrActa) {
        btnConformeIrActa.addEventListener('click', () => cambiarVistaFiscalizador('actas'));
    }

    const btnAlertaIrActa = document.getElementById('btn-alerta-ir-acta');
    if (btnAlertaIrActa) {
        btnAlertaIrActa.addEventListener('click', () => cambiarVistaFiscalizador('actas'));
    }
    if (btnIniciarCamara) {
        btnIniciarCamara.addEventListener('click', iniciarCamaraFiscalizacion);
    }
    if (btnDetenerCamara) {
        btnDetenerCamara.addEventListener('click', detenerEscanerFiscalizacion);
    }
    if (btnCambiarCamara) {
        btnCambiarCamara.addEventListener('click', alternarCamaraFiscalizacion);
    }
    if (btnVerificarManual) {
        btnVerificarManual.addEventListener('click', () => {
            const raw = fiscalizacionManualInput ? fiscalizacionManualInput.value.trim() : '';
            if (!raw) {
                mostrarNotificacion('Pegue el contenido firmado del código QR para validarlo.', true);
                return;
            }
            procesarVerificacionQR(raw);
        });
    }

    if (btnSubirImagenQr && inputFiscQrArchivo) {
        btnSubirImagenQr.addEventListener('click', () => inputFiscQrArchivo.click());
        inputFiscQrArchivo.addEventListener('change', async (e) => {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
                mostrarNotificacion('Suba una captura de pantalla o fotografía del código QR (JPG, PNG o WebP), no el archivo PDF.', true);
                inputFiscQrArchivo.value = '';
                return;
            }
            let decodedText = null;
            try {
                // 1. Intentar primero con jsQR (decodificador directo de píxeles, el más preciso para capturas PNG/JPG)
                if (typeof window.jsQR === 'function') {
                    try {
                        const bmp = await createImageBitmap(file);
                        const canvas = document.createElement('canvas');
                        canvas.width = bmp.width;
                        canvas.height = bmp.height;
                        const ctx = canvas.getContext('2d');
                        ctx.drawImage(bmp, 0, 0);
                        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                        const code = window.jsQR(imgData.data, canvas.width, canvas.height, { inversionAttempts: 'attemptBoth' });
                        if (code && code.data) {
                            decodedText = code.data;
                        }
                    } catch (_) {
                        // Continuar con BarcodeDetector / Html5Qrcode
                    }
                }

                // 2. Fallback con BarcodeDetector nativo
                if (!decodedText && 'BarcodeDetector' in window) {
                    try {
                        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
                        const bitmap = await createImageBitmap(file);
                        const barcodes = await detector.detect(bitmap);
                        if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
                            decodedText = barcodes[0].rawValue;
                        }
                    } catch (_) {
                        // Fallback a Html5Qrcode
                    }
                }

                // 2. Fallback con Html5Qrcode (intentando imagen original y luego con borde blanco quiet-zone)
                if (!decodedText) {
                    if (typeof Html5Qrcode === 'undefined') {
                        mostrarNotificacion('El lector óptico QR no se encuentra cargado.', true);
                        return;
                    }
                    const lectorArchivo = new Html5Qrcode('qr-file-reader-temp');
                    try {
                        decodedText = await lectorArchivo.scanFile(file, false);
                    } catch (_) {
                        // Agregar borde blanco (quiet zone) y escalar para mejorar lectura de QR densos
                        const bmp = await createImageBitmap(file);
                        const pad = 48;
                        const scale = Math.max(1, 600 / Math.max(bmp.width, bmp.height));
                        const w = Math.round(bmp.width * scale);
                        const h = Math.round(bmp.height * scale);
                        const canvas = document.createElement('canvas');
                        canvas.width = w + pad * 2;
                        canvas.height = h + pad * 2;
                        const ctx = canvas.getContext('2d');
                        ctx.fillStyle = '#FFFFFF';
                        ctx.fillRect(0, 0, canvas.width, canvas.height);
                        ctx.imageSmoothingEnabled = false;
                        ctx.drawImage(bmp, pad, pad, w, h);
                        const paddedBlob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
                        const paddedFile = new File([paddedBlob], 'qr_padded.png', { type: 'image/png' });
                        decodedText = await lectorArchivo.scanFile(paddedFile, false);
                    }
                }
            } catch (errDecode) {
                console.error('Error decodificando QR:', errDecode);
                mostrarNotificacion('No se detectó un código QR legible en la imagen seleccionada. Recorte únicamente el recuadro del QR con buena nitidez.', true);
                inputFiscQrArchivo.value = '';
                return;
            }

            try {
                await procesarVerificacionQR(decodedText);
            } catch (errVerify) {
                mostrarNotificacion(errVerify.message || 'Error al verificar el código QR en el servidor.', true);
            } finally {
                inputFiscQrArchivo.value = '';
            }
        });
    }

    // Botones de reintentar / nuevo escaneo
    if (btnConformeNuevoEscaneo) {
        btnConformeNuevoEscaneo.addEventListener('click', () => {
            ocultarResultadosFiscalizacion();
            const panel = document.getElementById('fiscalizacion-panel-escaneo');
            if (panel) panel.scrollIntoView({ behavior: 'smooth' });
        });
    }
    if (btnAlertaReintentar) {
        btnAlertaReintentar.addEventListener('click', () => {
            ocultarResultadosFiscalizacion();
            const panel = document.getElementById('fiscalizacion-panel-escaneo');
            if (panel) panel.scrollIntoView({ behavior: 'smooth' });
        });
    }

    if (btnActualizarHistorialFisc) {
        btnActualizarHistorialFisc.addEventListener('click', cargarHistorialFiscalizacion);
    }
}

async function iniciarCamaraFiscalizacion() {
    if (typeof Html5Qrcode === 'undefined') {
        mostrarNotificacion('El módulo de cámara QR no está cargado.', true);
        return;
    }

    try {
        if (scannerStatusText) scannerStatusText.innerText = 'Iniciando sensor óptico de cámara...';
        if (qrPlaceholder) qrPlaceholder.classList.add('hidden');
        if (qrReticle) qrReticle.classList.remove('hidden');

        if (btnIniciarCamara) btnIniciarCamara.classList.add('hidden');
        if (btnDetenerCamara) btnDetenerCamara.classList.remove('hidden');
        if (btnCambiarCamara) btnCambiarCamara.classList.remove('hidden');

        if (!html5QrCodeInstance) {
            html5QrCodeInstance = new Html5Qrcode('qr-reader');
        }

        const config = {
            fps: 10,
            qrbox: { width: 240, height: 240 },
            aspectRatio: 1.0
        };

        const cameraConfig = { facingMode: camaraFacingMode };

        await html5QrCodeInstance.start(
            cameraConfig,
            config,
            (decodedText) => {
                if (navigator.vibrate) {
                    try { navigator.vibrate([100, 50, 100]); } catch (_) { }
                }
                detenerEscanerFiscalizacion();
                procesarVerificacionQR(decodedText);
            },
            () => { }
        );

        escanerFiscalizacionActivo = true;
        if (scannerStatusText) scannerStatusText.innerText = 'Escaneando... Apunte al código QR oficial del puesto.';
    } catch (err) {
        console.warn('Fallo al iniciar cámara en modo principal:', err);
        try {
            await html5QrCodeInstance.start(
                { facingMode: 'user' },
                { fps: 10, qrbox: { width: 240, height: 240 } },
                (decodedText) => {
                    detenerEscanerFiscalizacion();
                    procesarVerificacionQR(decodedText);
                },
                () => { }
            );
            escanerFiscalizacionActivo = true;
            if (scannerStatusText) scannerStatusText.innerText = 'Escaneando con cámara secundaria...';
        } catch (errSecundario) {
            detenerEscanerFiscalizacion();
            if (scannerStatusText) {
                scannerStatusText.innerText = 'No se pudo acceder a la cámara. Puede verificar subiendo una imagen o captura del código QR.';
            }
            mostrarNotificacion('Cámara no disponible. Utilice la opción de lectura desde imagen QR.', true);
        }
    }
}

async function detenerEscanerFiscalizacion() {
    if (html5QrCodeInstance && escanerFiscalizacionActivo) {
        try {
            await html5QrCodeInstance.stop();
        } catch (_) { }
        escanerFiscalizacionActivo = false;
    }

    if (qrReticle) qrReticle.classList.add('hidden');
    if (qrPlaceholder) qrPlaceholder.classList.remove('hidden');
    if (btnIniciarCamara) btnIniciarCamara.classList.remove('hidden');
    if (btnDetenerCamara) btnDetenerCamara.classList.add('hidden');
    if (btnCambiarCamara) btnCambiarCamara.classList.add('hidden');
    if (scannerStatusText) scannerStatusText.innerText = 'Cámara en espera. Presione "Iniciar Cámara QR".';
}

async function alternarCamaraFiscalizacion() {
    camaraFacingMode = (camaraFacingMode === 'environment') ? 'user' : 'environment';
    await detenerEscanerFiscalizacion();
    await iniciarCamaraFiscalizacion();
}

function ocultarResultadosFiscalizacion() {
    if (resultadoConforme) resultadoConforme.classList.add('hidden');
    if (resultadoAlerta) resultadoAlerta.classList.add('hidden');
}

async function procesarVerificacionQR(qrInput) {
    if (!qrInput) return;

    ocultarResultadosFiscalizacion();
    if (fiscalizacionLoading) fiscalizacionLoading.classList.remove('hidden');

    try {
        const token = (sesionActiva && sesionActiva.token) ? sesionActiva.token : '';
        const res = await fetch('/api/fiscalizacion/verificar-qr', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ qr_string: qrInput })
        });

        const data = await res.json();
        if (fiscalizacionLoading) fiscalizacionLoading.classList.add('hidden');

        // CRITERIO 1: Comerciante Conforme (AUTORIZADO)
        if (data.ok && data.autorizado && data.estado === 'AUTORIZADO' && data.datos) {
            renderizarResultadoConforme(data.datos);
        } else {
            // CRITERIO 2: Código QR Falso o Adulterado (NO_AUTORIZADO)
            const motivo = data.motivo || 'El código QR carece de firma digital auténtica, pertenece a una postulación sin pago TUPA validado o no existe en los registros oficiales.';
            renderizarResultadoAlerta(data.mensaje || 'AUTORIZACIÓN NO VÁLIDA O INEXISTENTE', motivo);
        }

        cargarHistorialFiscalizacion();
    } catch (err) {
        if (fiscalizacionLoading) fiscalizacionLoading.classList.add('hidden');
        renderizarResultadoAlerta(
            'AUTORIZACIÓN NO VÁLIDA O INEXISTENTE',
            'No fue posible consultar el servidor municipal de fiscalización o la credencial es inválida.'
        );
    }
}

function renderizarResultadoConforme(datos) {
    ocultarResultadosFiscalizacion();
    if (!resultadoConforme) return;

    const com = datos.comerciante || {};
    const puesto = datos.puesto || {};
    const artefactos = datos.artefactos_electricos || [];

    // 1. Fotografía y Datos del Titular
    if (conformeFotoTitular) {
        conformeFotoTitular.src = com.foto_url || '/imagenes/default-avatar.svg';
    }
    if (conformeTitularNombre) conformeTitularNombre.innerText = com.titular || '-';
    if (conformeTitularDni) conformeTitularDni.innerText = com.dni || '-';
    if (conformeGiroComercial) conformeGiroComercial.innerText = com.giro_comercial || 'GENERAL';

    // 2. Ficha de Puesto
    if (conformeCodigoPuesto) conformeCodigoPuesto.innerText = puesto.codigo_puesto || '-';
    if (conformeFeriaNombre) conformeFeriaNombre.innerText = puesto.nombre_feria || '-';
    if (conformeOrdenanza) conformeOrdenanza.innerText = puesto.ordenanza_municipal || '-';
    if (conformeUbicacion) conformeUbicacion.innerText = `${puesto.nombre_sector || ''} - ${puesto.ubicacion_calle || ''}`.trim();

    if (conformeVigencia && datos.vigencia) {
        conformeVigencia.innerText = `${datos.vigencia.fecha_inicio} al ${datos.vigencia.fecha_fin}`;
    }

    // 3. Artefactos Eléctricos y Carga CENEPRED
    if (conformeCargaTotalBadge) {
        conformeCargaTotalBadge.innerText = `Total: ${datos.total_potencia_w || 0} W`;
    }
    if (conformeTotalPotenciaCell) {
        conformeTotalPotenciaCell.innerText = `${datos.total_potencia_w || 0} W`;
    }

    if (conformeArtefactosTbody) {
        conformeArtefactosTbody.innerHTML = '';
        if (artefactos.length === 0) {
            conformeArtefactosTbody.innerHTML = '<tr><td colspan="4" class="text-center" style="color:var(--muni-gray);">Sin artefactos eléctricos declarados para este casillero.</td></tr>';
        } else {
            artefactos.forEach(item => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td><strong>${escaparHtmlSeguro(item.nombre_equipo)}</strong></td>
                    <td class="text-center">${escaparHtmlSeguro(item.cantidad)}</td>
                    <td class="text-right">${escaparHtmlSeguro(item.potencia_nominal_w)} W</td>
                    <td class="text-right"><strong>${escaparHtmlSeguro(item.potencia_subtotal_w)} W</strong></td>
                `;
                conformeArtefactosTbody.appendChild(tr);
            });
        }
    }

    resultadoConforme.classList.remove('hidden');
    resultadoConforme.scrollIntoView({ behavior: 'smooth', block: 'start' });

    // Preseleccionar feria y puesto escaneado en el formulario de actas si aplica
    if (puesto.id_puesto) {
        const feriaMatch = feriasFiscCache.find(f =>
            (puesto.id_feria && f.id_feria === puesto.id_feria) ||
            (puesto.nombre_feria && f.nombre === puesto.nombre_feria)
        );
        const selectFeriaActa = document.getElementById('select-fisc-feria');
        if (feriaMatch && selectFeriaActa) {
            selectFeriaActa.value = String(feriaMatch.id_feria);
            cargarPuestosPorFeriaFiscalizacion(feriaMatch.id_feria, puesto.id_puesto);
        }
    }
}

function renderizarResultadoAlerta(mensajeTitulo, motivoDetalle) {
    ocultarResultadosFiscalizacion();
    if (!resultadoAlerta) return;

    if (alertaMotivoTexto) {
        alertaMotivoTexto.innerText = motivoDetalle || 'El código QR presentado carece de firma digital auténtica, pertenece a una postulación sin pago TUPA validado o no existe en los registros oficiales.';
    }

    resultadoAlerta.classList.remove('hidden');
    resultadoAlerta.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function cargarHistorialFiscalizacion() {
    if (!fiscalizacionHistorialTbody) return;

    try {
        const token = (sesionActiva && sesionActiva.token) ? sesionActiva.token : '';
        const res = await fetch('/api/fiscalizacion/historial', {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        const data = await res.json();
        if (!data.ok || !Array.isArray(data.data) || data.data.length === 0) {
            fiscalizacionHistorialTbody.innerHTML = '<tr><td colspan="4" class="text-center" style="color:var(--muni-gray);">Sin intervenciones registradas en la jornada actual.</td></tr>';
            return;
        }

        fiscalizacionHistorialTbody.innerHTML = '';
        data.data.forEach(item => {
            const tr = document.createElement('tr');
            const hora = new Date(item.fecha_hora).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
            const esConforme = item.accion.includes('CONFORME');

            tr.innerHTML = `
                <td><code>${escaparHtmlSeguro(hora)}</code></td>
                <td><strong>${escaparHtmlSeguro(item.accion)}</strong></td>
                <td>${escaparHtmlSeguro(item.detalle)}</td>
                <td>
                    <span class="${esConforme ? 'badge-hist-conforme' : 'badge-hist-alerta'}">
                        ${esConforme ? 'CONFORME' : 'ALERTA'}
                    </span>
                </td>
            `;
            fiscalizacionHistorialTbody.appendChild(tr);
        });
    } catch (_) {
        fiscalizacionHistorialTbody.innerHTML = '<tr><td colspan="4" class="text-center" style="color:var(--muni-gray);">Bitácora offline.</td></tr>';
    }
}

// ============================================================================
// HISTORIA HU-09 / FSAH-12: REGISTRO MÓVIL DE ACTAS DE INFRACCIÓN (Erik Ayala)
// ============================================================================

let catalogoInfraccionesCache = [];
let feriasFiscCache = [];
let puestosFiscCache = [];
let fotoEvidenciaActual = null;
let actasFiscCargadas = [];
let moduloActasInicializado = false;

function inicializarModuloActasInfraccion(usuario) {
    if (!moduloActasInicializado) {
        configurarEventosActasFiscalizacion();
        moduloActasInicializado = true;
    }

    cargarCatalogoInfracciones();
    cargarFeriasParaFiscalizacion();
    cargarHistorialActas();
}

function limpiarFormularioActaInfraccion() {
    fotoEvidenciaActual = null;
    const selectFeria = document.getElementById('select-fisc-feria');
    const selectPuesto = document.getElementById('select-fisc-puesto');
    const selectTip = document.getElementById('select-fisc-tipificacion');
    const inputObs = document.getElementById('input-fisc-observacion');
    const expBox = document.getElementById('fisc-expediente-preview');
    const tipInfoBox = document.getElementById('fisc-tipificacion-info');
    const errTip = document.getElementById('error-fisc-tipificacion');
    const alertaBox = document.getElementById('alerta-acta-infraccion');
    const previewContainer = document.getElementById('photo-preview-container');
    const photoPrompt = document.getElementById('photo-prompt');
    const fileInput = document.getElementById('input-fisc-foto');
    const fileInputArchivo = document.getElementById('input-fisc-foto-archivo');

    if (selectFeria) { selectFeria.value = ''; selectFeria.style.borderColor = ''; }
    if (selectPuesto) {
        selectPuesto.innerHTML = '<option value="">-- Primero seleccione una feria --</option>';
        selectPuesto.value = '';
        selectPuesto.disabled = true;
        selectPuesto.style.borderColor = '';
    }
    puestosFiscCache = [];
    if (selectTip) { selectTip.value = ''; selectTip.style.borderColor = ''; }
    if (inputObs) {
        inputObs.value = '';
        inputObs.placeholder = 'Ej.: Se constató invasión del corredor peatonal de evacuación con mercadería fuera del casillero autorizado de 2.00 × 2.00 m...';
    }
    if (expBox) expBox.classList.add('hidden');
    if (tipInfoBox) tipInfoBox.classList.add('hidden');
    if (errTip) errTip.classList.add('hidden');
    if (alertaBox) alertaBox.classList.add('hidden');
    if (previewContainer) previewContainer.classList.add('hidden');
    if (photoPrompt) photoPrompt.classList.remove('hidden');
    if (fileInput) fileInput.value = '';
    if (fileInputArchivo) fileInputArchivo.value = '';
}

function cargarCatalogoInfracciones() {
    const selectTip = document.getElementById('select-fisc-tipificacion');
    if (!selectTip) return;

    fetch('/api/infracciones/catalogo')
        .then(r => r.json())
        .then(d => {
            if (d.ok && Array.isArray(d.data)) {
                catalogoInfraccionesCache = d.data.filter(inf => inf.tipo_infraccion !== 'SOBRECARGA_ELECTRICA');
                selectTip.innerHTML = '<option value="">-- Seleccione infracción tipificada --</option>';
                catalogoInfraccionesCache.forEach(inf => {
                    const opt = document.createElement('option');
                    opt.value = inf.tipo_infraccion;
                    opt.innerText = `[${inf.gravedad.replace('_', ' ')}] ${inf.nombre || inf.tipo_infraccion}`;
                    selectTip.appendChild(opt);
                });
            }
        })
        .catch(err => console.error('Error al cargar catálogo de infracciones:', err));
}

function cargarFeriasParaFiscalizacion() {
    const selectFeria = document.getElementById('select-fisc-feria');
    if (!selectFeria) return;

    const valorPrevio = selectFeria.value;
    fetch('/api/catastro/ferias')
        .then(r => r.json())
        .then(d => {
            if (d.ok && Array.isArray(d.data)) {
                feriasFiscCache = d.data;
                selectFeria.innerHTML = '<option value="">-- Seleccionar feria municipal --</option>';
                feriasFiscCache.forEach(f => {
                    const opt = document.createElement('option');
                    opt.value = f.id_feria;
                    opt.innerText = `${f.nombre} (${f.ordenanza_municipal || 'Sin ordenanza'})`;
                    selectFeria.appendChild(opt);
                });
                if (valorPrevio && feriasFiscCache.some(f => String(f.id_feria) === String(valorPrevio))) {
                    selectFeria.value = valorPrevio;
                }
            }
        })
        .catch(err => console.error('Error al cargar ferias para fiscalización:', err));
}

function cargarPuestosPorFeriaFiscalizacion(idFeria, idPuestoPreseleccionar = null) {
    const selectPuesto = document.getElementById('select-fisc-puesto');
    const expBox = document.getElementById('fisc-expediente-preview');
    if (!selectPuesto) return;

    if (!idFeria) {
        puestosFiscCache = [];
        selectPuesto.innerHTML = '<option value="">-- Primero seleccione una feria --</option>';
        selectPuesto.value = '';
        selectPuesto.disabled = true;
        if (expBox) expBox.classList.add('hidden');
        return;
    }

    const valorPrevio = idPuestoPreseleccionar ? String(idPuestoPreseleccionar) : selectPuesto.value;
    selectPuesto.disabled = true;
    selectPuesto.innerHTML = '<option value="">Cargando puestos de la feria...</option>';

    fetch(`/api/catastro/ferias/${idFeria}`)
        .then(r => r.json())
        .then(d => {
            if (d.ok && d.data && Array.isArray(d.data.puestos)) {
                puestosFiscCache = d.data.puestos.filter(
                    p => p.tipo_espacio !== 'INTERSECCION' && p.tipo_espacio !== 'DEFENSA_CIVIL'
                );
                if (puestosFiscCache.length === 0) {
                    selectPuesto.innerHTML = '<option value="">-- Esta feria no tiene puestos registrados --</option>';
                    selectPuesto.disabled = true;
                    return;
                }
                selectPuesto.innerHTML = '<option value="">-- Seleccionar puesto ferial --</option>';
                puestosFiscCache.forEach(p => {
                    const opt = document.createElement('option');
                    opt.value = p.id_puesto;
                    opt.innerText = `Puesto ${p.codigo_puesto} (${p.ancho_m}x${p.largo_m}m) - Estado: ${p.estado}`;
                    selectPuesto.appendChild(opt);
                });
                selectPuesto.disabled = false;
                if (valorPrevio && puestosFiscCache.some(p => String(p.id_puesto) === valorPrevio)) {
                    selectPuesto.value = valorPrevio;
                    selectPuesto.dispatchEvent(new Event('change'));
                } else if (expBox) {
                    expBox.classList.add('hidden');
                }
            }
        })
        .catch(err => {
            console.error('Error al cargar puestos de la feria:', err);
            selectPuesto.innerHTML = '<option value="">-- Error al cargar puestos --</option>';
        });
}

function configurarEventosActasFiscalizacion() {
    const selectTip = document.getElementById('select-fisc-tipificacion');
    const tipInfoBox = document.getElementById('fisc-tipificacion-info');
    const tipGravedadBadge = document.getElementById('tip-gravedad-badge');
    const tipBaseLegal = document.getElementById('tip-base-legal-txt');
    const tipDesc = document.getElementById('tip-desc-txt');
    const errTip = document.getElementById('error-fisc-tipificacion');

    if (selectTip) {
        selectTip.addEventListener('change', () => {
            const tipoSeleccionado = selectTip.value;
            const inputObs = document.getElementById('input-fisc-observacion');
            if (errTip) errTip.classList.add('hidden');
            selectTip.style.borderColor = '';

            if (inputObs) {
                inputObs.placeholder = (tipoSeleccionado === 'OTROS')
                    ? 'Especifique detalladamente la infracción constatada en campo (obligatorio para Otros)...'
                    : 'Ej.: Se constató invasión del corredor peatonal de evacuación con mercadería fuera del casillero autorizado de 2.00 × 2.00 m...';
            }

            if (!tipoSeleccionado) {
                if (tipInfoBox) tipInfoBox.classList.add('hidden');
                return;
            }

            const inf = catalogoInfraccionesCache.find(i => i.tipo_infraccion === tipoSeleccionado);
            if (inf && tipInfoBox) {
                tipInfoBox.classList.remove('hidden');
                if (tipGravedadBadge) {
                    tipGravedadBadge.innerText = inf.gravedad.replace('_', ' ');
                    tipGravedadBadge.className = 'tip-gravedad-tag';
                    if (inf.gravedad === 'GRAVE') tipGravedadBadge.classList.add('gravedad-grave');
                    else if (inf.gravedad === 'LEVE') tipGravedadBadge.classList.add('gravedad-leve');
                }
                if (tipBaseLegal) tipBaseLegal.innerText = `Base Legal: ${inf.base_legal}`;
                if (tipDesc) tipDesc.innerText = inf.descripcion;
                const inputMontoMulta = document.getElementById('input-fisc-monto-multa');
                if (inputMontoMulta) {
                    const sugerido = inf.gravedad === 'MUY_GRAVE' ? '300.00' : (inf.gravedad === 'GRAVE' ? '150.00' : '50.00');
                    inputMontoMulta.value = sugerido;
                }
            }
        });
    }

    const selectPuesto = document.getElementById('select-fisc-puesto');
    const expBox = document.getElementById('fisc-expediente-preview');
    const expNombre = document.getElementById('exp-titular-nombre');
    const expDni = document.getElementById('exp-titular-dni');
    const expGiro = document.getElementById('exp-titular-giro');
    const expEstado = document.getElementById('exp-puesto-estado');
    const expCarga = document.getElementById('exp-puesto-carga');

    if (selectPuesto) {
        selectPuesto.addEventListener('change', () => {
            const idPuesto = parseInt(selectPuesto.value, 10);
            if (!idPuesto) {
                if (expBox) expBox.classList.add('hidden');
                return;
            }

            const puesto = puestosFiscCache.find(p => p.id_puesto === idPuesto);
            if (puesto && expBox) {
                expBox.classList.remove('hidden');
                if (expEstado) {
                    expEstado.innerText = puesto.estado;
                    expEstado.className = 'tag-status-mini';
                }

                const token = (sesionActiva && sesionActiva.token) ? sesionActiva.token : '';
                fetch(`/api/infracciones/puesto/${idPuesto}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                })
                    .then(r => r.json())
                    .then(d => {
                        if (d.ok && d.titular_actual) {
                            if (expNombre) expNombre.innerText = d.titular_actual.nombre_completo;
                            if (expDni) expDni.innerText = d.titular_actual.dni || '-';
                            if (expGiro) expGiro.innerText = d.titular_actual.giro_comercial || 'GENERAL';
                            if (expEstado) expEstado.innerText = d.titular_actual.estado_reserva || puesto.estado;
                            if (expCarga) expCarga.innerText = `${d.titular_actual.total_potencia_w || 0} W`;
                        } else {
                            const actasPuesto = (d.ok && Array.isArray(d.data)) ? d.data : [];
                            const ultimaActa = actasPuesto[actasPuesto.length - 1];
                            if (ultimaActa && ultimaActa.comerciante_nombre) {
                                if (expNombre) expNombre.innerText = ultimaActa.comerciante_nombre;
                                if (expDni) expDni.innerText = ultimaActa.comerciante_dni || '-';
                                if (expGiro) expGiro.innerText = ultimaActa.giro_comercial || '-';
                            } else {
                                if (expNombre) expNombre.innerText = 'Sin adjudicatario registrado';
                                if (expDni) expDni.innerText = '-';
                                if (expGiro) expGiro.innerText = 'Ocupación no formalizada';
                            }
                            if (expCarga) expCarga.innerText = '0 W';
                        }
                    })
                    .catch(() => {
                    if (elNombreRes) elNombreRes.innerText = 'Reserva activa en el puesto';
                });
            }
        });
    }

    const selectFeria = document.getElementById('select-fisc-feria');
    if (selectFeria) {
        selectFeria.addEventListener('change', () => {
            selectFeria.style.borderColor = '';
            cargarPuestosPorFeriaFiscalizacion(selectFeria.value);
        });
    }

    const btnRefrescarPuestos = document.getElementById('btn-fisc-refrescar-puestos');
    if (btnRefrescarPuestos) {
        btnRefrescarPuestos.addEventListener('click', () => {
            cargarFeriasParaFiscalizacion();
            if (selectFeria && selectFeria.value) {
                cargarPuestosPorFeriaFiscalizacion(selectFeria.value);
            }
            mostrarNotificacion('Lista de ferias y puestos actualizada.');
        });
    }

    // Manejo de Cámara y Evidencia Fotográfica
    const dropzone = document.getElementById('fisc-photo-dropzone');
    const fileInput = document.getElementById('input-fisc-foto');
    const fileInputArchivo = document.getElementById('input-fisc-foto-archivo');
    const btnCapturarFoto = document.getElementById('btn-fisc-capturar-foto');
    const btnAdjuntarFoto = document.getElementById('btn-fisc-adjuntar-foto');
    const photoPrompt = document.getElementById('photo-prompt');
    const previewContainer = document.getElementById('photo-preview-container');
    const imgPreview = document.getElementById('img-fisc-preview');
    const btnRemoverFoto = document.getElementById('btn-remover-foto');

    function procesarArchivoEvidencia(file) {
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            mostrarAlertaFisc('El archivo seleccionado debe ser una fotografía válida.', 'error');
            return;
        }
        const reader = new FileReader();
        reader.onload = (e) => {
            fotoEvidenciaActual = e.target.result;
            if (imgPreview) imgPreview.src = fotoEvidenciaActual;
            if (photoPrompt) photoPrompt.classList.add('hidden');
            if (previewContainer) previewContainer.classList.remove('hidden');
        };
        reader.readAsDataURL(file);
    }

    if (btnCapturarFoto && fileInput) {
        btnCapturarFoto.addEventListener('click', (e) => {
            e.stopPropagation();
            fileInput.click();
        });
    }

    if (btnAdjuntarFoto && fileInputArchivo) {
        btnAdjuntarFoto.addEventListener('click', (e) => {
            e.stopPropagation();
            fileInputArchivo.click();
        });
    }

    if (dropzone && fileInput) {
        dropzone.addEventListener('click', (e) => {
            if (e.target.closest('#btn-remover-foto') || e.target.closest('#btn-fisc-capturar-foto') || e.target.closest('#btn-fisc-adjuntar-foto')) return;
            fileInput.click();
        });

        fileInput.addEventListener('change', () => {
            procesarArchivoEvidencia(fileInput.files && fileInput.files[0]);
        });
    }

    if (fileInputArchivo) {
        fileInputArchivo.addEventListener('change', () => {
            procesarArchivoEvidencia(fileInputArchivo.files && fileInputArchivo.files[0]);
        });
    }

    if (btnRemoverFoto) {
        btnRemoverFoto.addEventListener('click', (e) => {
            e.stopPropagation();
            fotoEvidenciaActual = null;
            if (fileInput) fileInput.value = '';
            if (fileInputArchivo) fileInputArchivo.value = '';
            if (imgPreview) imgPreview.src = '';
            if (previewContainer) previewContainer.classList.add('hidden');
            if (photoPrompt) photoPrompt.classList.remove('hidden');
        });
    }

    const btnGuardarActa = document.getElementById('btn-guardar-acta-infraccion');
    if (btnGuardarActa) {
        btnGuardarActa.addEventListener('click', ejecutarLevantamientoActa);
    }
}

function ejecutarLevantamientoActa() {
    if (!sesionActiva || !sesionActiva.token) {
        mostrarNotificacion('Sesión expirada. Vuelva a iniciar sesión.', true);
        return;
    }

    const selectPuesto = document.getElementById('select-fisc-puesto');
    const selectTip = document.getElementById('select-fisc-tipificacion');
    const inputObs = document.getElementById('input-fisc-observacion');
    const errTip = document.getElementById('error-fisc-tipificacion');
    const alertaBox = document.getElementById('alerta-acta-infraccion');
    const btnGuardar = document.getElementById('btn-guardar-acta-infraccion');

    if (errTip) errTip.classList.add('hidden');
    if (alertaBox) alertaBox.classList.add('hidden');

    // CRITERIO 2: Validación obligatoria de tipificación según Ordenanza Municipal
    const tipoInfraccion = selectTip ? selectTip.value.trim() : '';
    if (!tipoInfraccion) {
        if (errTip) {
            errTip.innerText = 'Debe seleccionar una infracción tipificada conforme a la ordenanza municipal.';
            errTip.classList.remove('hidden');
        }
        if (selectTip) {
            selectTip.style.borderColor = '#9E3B3B';
            selectTip.focus();
        }
        mostrarNotificacion('Debe tipificar la infracción conforme a la ordenanza municipal.', true);
        return;
    }

    const selectFeria = document.getElementById('select-fisc-feria');
    if (selectFeria && !selectFeria.value) {
        mostrarAlertaFisc('Debe seleccionar primero la feria municipal del puesto intervenido.', 'error');
        selectFeria.focus();
        return;
    }

    const idPuesto = selectPuesto ? selectPuesto.value : '';
    if (!idPuesto) {
        mostrarAlertaFisc('Debe seleccionar el puesto intervenido para levantar el acta.', 'error');
        if (selectPuesto) selectPuesto.focus();
        return;
    }

    const observacion = inputObs ? inputObs.value.trim() : '';
    if (!observacion || observacion.length < 5) {
        mostrarAlertaFisc('Debe ingresar una observación detallada del hecho constatado en campo (mínimo 5 caracteres).', 'error');
        if (inputObs) inputObs.focus();
        return;
    }

    const inputMonto = document.getElementById('input-fisc-monto-multa');
    const montoMulta = inputMonto ? parseFloat(inputMonto.value) : 50;
    if (!Number.isFinite(montoMulta) || montoMulta <= 0) {
        mostrarAlertaFisc('Ingrese un monto de sanción válido mayor a S/ 0.00.', 'error');
        if (inputMonto) inputMonto.focus();
        return;
    }

    if (btnGuardar) {
        btnGuardar.disabled = true;
        btnGuardar.innerHTML = '<span>Emitiendo Acta Oficial...</span>';
    }

    const payload = {
        id_puesto: parseInt(idPuesto, 10),
        tipo_infraccion: tipoInfraccion,
        observacion: observacion,
        monto_multa: montoMulta,
        foto_evidencia_url: fotoEvidenciaActual
    };

    fetch('/api/infracciones/actas', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${sesionActiva.token}`
        },
        body: JSON.stringify(payload)
    })
        .then(r => r.json().then(data => ({ status: r.status, data })))
        .then(res => {
            if (btnGuardar) {
                btnGuardar.disabled = false;
                btnGuardar.innerHTML = `<svg class="ui-icon" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><polyline points="9 15 12 18 16 14"/></svg><span class="btn-txt-desktop">Guardar y Emitir Acta de Infracción</span><span class="btn-txt-mobile">Guardar y Emitir Acta</span>`;
            }

            if (res.status === 201 && (res.data.ok || res.data.exito)) {
                const acta = res.data.data;
                mostrarAlertaFisc(res.data.mensaje, 'success');
                mostrarNotificacion(`Acta ${acta.numero_acta} emitida y vinculada al expediente.`);

                if (inputObs) inputObs.value = '';
                if (selectTip) { selectTip.value = ''; selectTip.style.borderColor = ''; }
                const tipInfoBox = document.getElementById('fisc-tipificacion-info');
                if (tipInfoBox) tipInfoBox.classList.add('hidden');

                fotoEvidenciaActual = null;
                const previewContainer = document.getElementById('photo-preview-container');
                const photoPrompt = document.getElementById('photo-prompt');
                const fileInput = document.getElementById('input-fisc-foto');
                const fileInputArchivo = document.getElementById('input-fisc-foto-archivo');
                if (previewContainer) previewContainer.classList.add('hidden');
                if (photoPrompt) photoPrompt.classList.remove('hidden');
                if (fileInput) fileInput.value = '';
                if (fileInputArchivo) fileInputArchivo.value = '';

                agregarActaATimeline(acta, true);
                actualizarContadorActas();
                cargarHistorialFiscalizacion();
            } else {
                const errMsg = res.data.error || res.data.mensaje || 'No se pudo registrar el acta de infracción.';
                mostrarAlertaFisc(errMsg, 'error');
                mostrarNotificacion(errMsg, true);
                if ((res.data.codigo === 'TIPIFICACION_REQUERIDA' || res.data.codigo === 'TIPIFICACION_INVALIDA') && errTip) {
                    errTip.innerText = errMsg;
                    errTip.classList.remove('hidden');
                }
            }
        })
        .catch(err => {
            if (btnGuardar) {
                btnGuardar.disabled = false;
                btnGuardar.innerHTML = `<svg class="ui-icon" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><polyline points="9 15 12 18 16 14"/></svg><span class="btn-txt-desktop">Guardar y Emitir Acta de Infracción</span><span class="btn-txt-mobile">Guardar y Emitir Acta</span>`;
            }
            mostrarAlertaFisc('Error de red al conectar con el servidor: ' + err.message, 'error');
        });
}

function mostrarAlertaFisc(mensaje, tipo) {
    const alertaBox = document.getElementById('alerta-acta-infraccion');
    if (!alertaBox) return;
    alertaBox.innerText = mensaje;
    alertaBox.className = `fisc-alert-box ${tipo}`;
    alertaBox.classList.remove('hidden');
}

function cargarHistorialActas() {
    const token = (sesionActiva && sesionActiva.token) ? sesionActiva.token : '';
    fetch('/api/infracciones/todas', {
        headers: { 'Authorization': `Bearer ${token}` }
    })
        .then(r => r.json())
        .then(d => {
            if (d.ok && Array.isArray(d.data)) {
                actasFiscCargadas = d.data;
                renderizarHistorialActas(actasFiscCargadas);
            }
        })
        .catch(err => console.error('Error al cargar historial de actas:', err));
}

function renderizarHistorialActas(actas) {
    const timeline = document.getElementById('fisc-actas-lista');
    const emptyState = document.getElementById('fisc-actas-vacio');
    if (!timeline) return;

    timeline.innerHTML = '';
    if (!actas || actas.length === 0) {
        if (emptyState) emptyState.classList.remove('hidden');
        actualizarContadorActas();
        return;
    }

    if (emptyState) emptyState.classList.add('hidden');
    actas.forEach(acta => {
        agregarActaATimeline(acta, false);
    });
    actualizarContadorActas();
}

function agregarActaATimeline(acta, alInicio = true) {
    const timeline = document.getElementById('fisc-actas-lista');
    const emptyState = document.getElementById('fisc-actas-vacio');
    if (!timeline) return;

    if (emptyState) emptyState.classList.add('hidden');

    const card = document.createElement('div');
    const gravedadClase = acta.gravedad === 'GRAVE' ? 'gravedad-grave' : (acta.gravedad === 'LEVE' ? 'gravedad-leve' : '');
    card.className = `acta-ticket-card ${gravedadClase}`;

    const fechaStr = new Date(acta.fecha_hora).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }) + ' - ' + new Date(acta.fecha_hora).toLocaleDateString('es-PE');

    let fotoHtml = '';
    const fotoSegura = sanitizarUrlImagenSegura(acta.foto_evidencia_url);
    if (fotoSegura) {
        fotoHtml = `
            <div class="acta-foto-thumb-box">
                <img src="${escaparHtmlSeguro(fotoSegura)}" alt="Evidencia Acta ${escaparHtmlSeguro(acta.numero_acta)}" class="acta-foto-thumb">
            </div>
        `;
    }

    card.innerHTML = `
        <div class="acta-card-top">
            <span class="acta-numero-tag">${escaparHtmlSeguro(acta.numero_acta)}</span>
            <span class="acta-fecha-tag">${escaparHtmlSeguro(fechaStr)}</span>
        </div>
        <div class="acta-falta-badge ${acta.gravedad === 'GRAVE' ? 'falta-grave' : ''}">
            [${escaparHtmlSeguro(String(acta.gravedad || '').replace('_', ' '))}] ${escaparHtmlSeguro(acta.infraccion_nombre || acta.tipo_infraccion)} &bull; Multa: S/ ${escaparHtmlSeguro(Number(acta.monto_multa || 50).toFixed(2))}
        </div>
        <div class="acta-puesto-info">
            <strong>Puesto:</strong> ${escaparHtmlSeguro(acta.codigo_puesto || `P-${acta.id_puesto}`)} &bull;
            <strong>Titular:</strong> ${escaparHtmlSeguro(acta.comerciante_nombre || 'No registrado')}
            ${acta.comerciante_dni ? `(DNI: ${escaparHtmlSeguro(acta.comerciante_dni)})` : ''}
            &bull; <strong>Emitida por:</strong> ${escaparHtmlSeguro(acta.fiscalizador_nombre || acta.fiscalizador_codigo || 'Fiscalizador')}
            &bull; <strong>Estado:</strong> ${escaparHtmlSeguro(acta.estado_sancion || 'PENDIENTE_PAGO')}
        </div>
        <p class="acta-obs-text">"${escaparHtmlSeguro(acta.observacion)}"</p>
        ${fotoHtml}
    `;

    const thumbImg = card.querySelector('.acta-foto-thumb');
    if (thumbImg) {
        thumbImg.onclick = () => {
            abrirVisorVoucherAdmin({
                voucher_foto_url: acta.foto_evidencia_url,
                titulo_personalizado: `Evidencia Fotográfica — ${acta.numero_acta}`
            }, false);
        };
    }

    if (alInicio && timeline.firstChild) {
        timeline.insertBefore(card, timeline.firstChild);
    } else {
        timeline.appendChild(card);
    }
}

function actualizarContadorActas() {
    const timeline = document.getElementById('fisc-actas-lista');
    const badgeCount = document.getElementById('lbl-total-actas-contador');
    const lblProx = document.getElementById('lbl-proximo-correlativo');
    if (!timeline) return;

    const count = timeline.querySelectorAll('.acta-ticket-card').length;
    if (badgeCount) badgeCount.innerText = `${count} ${count === 1 ? 'Acta' : 'Actas'}`;
    if (lblProx) lblProx.innerText = `ACTA-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;
}

// ============================================================================
// BANNER DE COOKIES (LEY N° 29733) Y LIBRO DE RECLAMACIONES (D.S. 007-2020-PCM)
// ============================================================================
function inicializarBannerCookies() {
    const banner = document.getElementById('fs-cookie-banner');
    if (!banner) return;
    if (!localStorage.getItem('fsah_cookies_consent')) {
        banner.classList.remove('hidden');
    }
    const aceptar = (nivel) => {
        localStorage.setItem('fsah_cookies_consent', JSON.stringify({ nivel, fecha: new Date().toISOString() }));
        banner.classList.add('hidden');
    };
    const btnOk = document.getElementById('btn-cookie-aceptar');
    const btnMin = document.getElementById('btn-cookie-esenciales');
    if (btnOk) btnOk.addEventListener('click', () => aceptar('TODAS'));
    if (btnMin) btnMin.addEventListener('click', () => aceptar('ESENCIALES'));
}

async function cargarBandejaReclamosUI() {
    const listaEl = document.getElementById('lista-bandeja-reclamos');
    if (!listaEl || !sesionActiva || !sesionActiva.token) return;
    listaEl.innerHTML = '<p style="text-align:center; color:#64748b; padding:16px;">Cargando hojas de reclamación...</p>';

    try {
        const res = await fetch('/api/reclamos', {
            headers: { 'Authorization': `Bearer ${sesionActiva.token}` }
        });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || 'No se pudo cargar la bandeja.');

        const items = json.data || [];
        if (items.length === 0) {
            listaEl.innerHTML = '<p style="text-align:center; color:#64748b; padding:20px;">No hay hojas de reclamación registradas todavía.</p>';
            return;
        }

        const esGestor = sesionActiva.usuario && (sesionActiva.usuario.rol === 'SUPERADMIN' || sesionActiva.usuario.rol === 'ADMIN_MUNICIPAL');
        listaEl.innerHTML = '';
        items.forEach(r => {
            const card = document.createElement('div');
            card.className = 'reclamo-card-item';
            const fecha = new Date(r.fecha_registro).toLocaleString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
            const esAtendido = r.estado === 'ATENDIDO';

            card.innerHTML = `
                <div class="reclamo-card-head">
                    <div>
                        <strong>${escaparHtmlSeguro(r.codigo_reclamo)}</strong>
                        <span class="reclamo-tipo-pill">${escaparHtmlSeguro(r.tipo)}</span>
                        <span class="reclamo-mod-pill">${escaparHtmlSeguro(r.modulo_afectado)}</span>
                    </div>
                    <span class="reclamo-estado-pill ${esAtendido ? 'rec-ok' : 'rec-pend'}">${escaparHtmlSeguro(r.estado)}</span>
                </div>
                <div class="reclamo-card-meta">
                    <strong>${escaparHtmlSeguro(r.nombre_completo)}</strong> &bull; DNI: <code>${escaparHtmlSeguro(r.dni)}</code> &bull; Contacto: ${escaparHtmlSeguro(r.contacto)} &bull; ${fecha}
                </div>
                <p class="reclamo-card-detalle">${escaparHtmlSeguro(r.detalle)}</p>
                ${esAtendido
                    ? `<div class="reclamo-respuesta-box"><strong>Respuesta Municipal (${escaparHtmlSeguro(r.atendido_por || 'MPH')}):</strong> ${escaparHtmlSeguro(r.respuesta_municipal)}</div>`
                    : (esGestor
                        ? `<div class="reclamo-responder-row">
                               <input type="text" class="input-resp-reclamo" placeholder="Escriba la respuesta oficial municipal para cerrar esta hoja..." data-rec-id="${r.id_reclamo}">
                               <button type="button" class="btn-responder-reclamo" data-rec-id="${r.id_reclamo}">Atender y Responder</button>
                           </div>`
                        : '<small style="color:#94a3b8;">En espera de atención y respuesta municipal.</small>'
                    )
                }
            `;
            listaEl.appendChild(card);
        });

        listaEl.querySelectorAll('.btn-responder-reclamo').forEach(btn => {
            btn.addEventListener('click', async () => {
                const idRec = Number(btn.getAttribute('data-rec-id'));
                const input = listaEl.querySelector(`.input-resp-reclamo[data-rec-id="${idRec}"]`);
                const respuesta_municipal = input ? input.value.trim() : '';
                if (respuesta_municipal.length < 5) {
                    mostrarNotificacion('Escriba una respuesta municipal de al menos 5 caracteres.', true);
                    return;
                }
                btn.disabled = true;
                try {
                    const resPut = await fetch(`/api/reclamos/${idRec}/responder`, {
                        method: 'PUT',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${sesionActiva.token}`
                        },
                        body: JSON.stringify({ respuesta_municipal })
                    });
                    const jsonPut = await resPut.json();
                    if (!resPut.ok || !jsonPut.ok) throw new Error(jsonPut.error || 'No se pudo responder.');
                    mostrarNotificacion(jsonPut.mensaje || 'Reclamo atendido y registrado en auditoría.');
                    await cargarBandejaReclamosUI();
                } catch (err) {
                    mostrarNotificacion(err.message, true);
                } finally {
                    btn.disabled = false;
                }
            });
        });
    } catch (err) {
        listaEl.innerHTML = `<p style="color:#B91C1C; padding:12px;">${escaparHtmlSeguro(err.message)}</p>`;
    }
}

function inicializarLibroReclamaciones() {
    const modal = document.getElementById('modal-libro-reclamaciones');
    const form = document.getElementById('form-libro-reclamaciones');
    const panelBandeja = document.getElementById('panel-bandeja-reclamos');
    const tabNuevo = document.getElementById('tab-btn-reclamo-nuevo');
    const tabBandeja = document.getElementById('tab-btn-reclamo-bandeja');
    const confBox = document.getElementById('rec-confirmacion-box');
    const confTxt = document.getElementById('rec-confirmacion-texto');
    if (!modal || !form) return;

    const cambiarTab = (cual) => {
        const verBandeja = cual === 'bandeja' && Boolean(sesionActiva && sesionActiva.token);
        if (tabNuevo) tabNuevo.classList.toggle('active', !verBandeja);
        if (tabBandeja) tabBandeja.classList.toggle('active', verBandeja);
        form.classList.toggle('hidden', verBandeja);
        if (panelBandeja) panelBandeja.classList.toggle('hidden', !verBandeja);
        if (verBandeja) cargarBandejaReclamosUI();
    };

    const abrirModal = (tabPreferido = 'nuevo') => {
        if (confBox) confBox.classList.add('hidden');
        const tieneSesion = Boolean(sesionActiva && sesionActiva.token);
        if (tabBandeja) tabBandeja.classList.toggle('hidden', !tieneSesion);

        if (tieneSesion && sesionActiva.usuario) {
            const ident = String(sesionActiva.usuario.identificador || '');
            if (/^\d{8}$/.test(ident)) document.getElementById('rec-dni').value = ident;
            if (sesionActiva.usuario.nombre_completo) document.getElementById('rec-nombre').value = sesionActiva.usuario.nombre_completo;
        }
        cambiarTab(tabPreferido);
        modal.classList.remove('hidden');
    };

    const cerrarModal = () => modal.classList.add('hidden');

    document.querySelectorAll('.btn-abrir-libro-reclamaciones').forEach(btn => {
        btn.addEventListener('click', () => {
            const pref = btn.getAttribute('data-reclamos-tab') || 'nuevo';
            abrirModal(pref);
        });
    });

    if (tabNuevo) tabNuevo.addEventListener('click', () => cambiarTab('nuevo'));
    if (tabBandeja) tabBandeja.addEventListener('click', () => cambiarTab('bandeja'));
    document.getElementById('btn-cerrar-modal-reclamos')?.addEventListener('click', cerrarModal);
    document.getElementById('btn-cancelar-reclamo')?.addEventListener('click', cerrarModal);
    document.getElementById('btn-refrescar-reclamos')?.addEventListener('click', cargarBandejaReclamosUI);
    modal.addEventListener('click', (e) => { if (e.target === modal) cerrarModal(); });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btnEnviar = document.getElementById('btn-enviar-reclamo');
        if (btnEnviar) btnEnviar.disabled = true;
        try {
            const res = await fetch('/api/reclamos', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    dni: document.getElementById('rec-dni').value.trim(),
                    nombre_completo: document.getElementById('rec-nombre').value.trim(),
                    contacto: document.getElementById('rec-contacto').value.trim(),
                    tipo: document.getElementById('rec-tipo').value,
                    modulo_afectado: document.getElementById('rec-modulo').value,
                    detalle: document.getElementById('rec-detalle').value.trim()
                })
            });
            const json = await res.json();
            if (!res.ok || !json.ok) throw new Error(json.error || 'No se pudo registrar la hoja de reclamación.');

            if (confTxt) {
                confTxt.innerHTML = `<strong>${escaparHtmlSeguro(json.data.codigo_reclamo)}</strong> registrada exitosamente y auditada en el sistema municipal.`;
            }
            if (confBox) confBox.classList.remove('hidden');
            document.getElementById('rec-detalle').value = '';
            mostrarNotificacion(`Hoja de Reclamación ${json.data.codigo_reclamo} registrada.`);
        } catch (err) {
            mostrarNotificacion(err.message, true);
        } finally {
            if (btnEnviar) btnEnviar.disabled = false;
        }
    });
}

document.addEventListener('DOMContentLoaded', () => {
    inicializarBannerCookies();
    inicializarLibroReclamaciones();
    inicializarMenuUsuarioYPerfil();
    inicializarTabsComerciante();
});

function inicializarTabsComerciante() {
    const tabs = document.querySelectorAll('.com-view-tab[data-com-tab]');
    if (!tabs.length) return;

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const cual = tab.getAttribute('data-com-tab');
            if (cual === 'reclamos') {
                const btnRec = document.querySelector('.btn-abrir-libro-reclamaciones');
                if (btnRec) btnRec.click();
                return;
            }

            tabs.forEach(t => t.classList.toggle('active', t === tab));

            if (cual === 'ferias') {
                const vistaCat = document.getElementById('comerciante-view-catalogo');
                const vistaMapa = document.getElementById('comerciante-view-mapa');
                if (vistaCat) vistaCat.classList.remove('hidden');
                if (vistaMapa) vistaMapa.classList.add('hidden');
                if (typeof cargarFeriasDisponiblesComerciante === 'function') {
                    cargarFeriasDisponiblesComerciante();
                }
            } else if (cual === 'reserva') {
                const bannerExito = document.getElementById('banner-exito-reserva-cat');
                const bannerActiva = document.getElementById('banner-reserva-activa-comerciante');
                if (reservaActivaComercianteCache) {
                    const objetivo = (bannerExito && !bannerExito.classList.contains('hidden'))
                        ? bannerExito
                        : bannerActiva;
                    if (objetivo && !objetivo.classList.contains('hidden')) {
                        objetivo.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    } else if (typeof abrirModalPagoTupa === 'function') {
                        abrirModalPagoTupa();
                    }
                } else {
                    mostrarNotificacion('Aún no tienes una reserva activa. Selecciona una feria en "Ferias y Mapa" para elegir tu puesto.');
                }
            }
        });
    });
}

// ============================================================================
// MENÚ DE 3 RAYITAS EN CABECERA (SOLO AL CLIC) Y MODAL "MI PERFIL"
// ============================================================================
function inicializarMenuUsuarioYPerfil() {
    const btnHam = document.getElementById('btn-menu-usuario-header');
    const panel = document.getElementById('menu-desplegable-usuario');
    const btnPerfil = document.getElementById('btn-abrir-mi-perfil');
    const modalPerfil = document.getElementById('modal-mi-perfil');
    const formPerfil = document.getElementById('form-mi-perfil');

    const cerrarMenu = () => {
        if (panel) panel.classList.add('hidden');
        if (btnHam) btnHam.setAttribute('aria-expanded', 'false');
    };

    if (btnHam && panel) {
        btnHam.addEventListener('click', (e) => {
            e.stopPropagation();
            const abierto = !panel.classList.contains('hidden');
            if (abierto) {
                cerrarMenu();
            } else {
                panel.classList.remove('hidden');
                btnHam.setAttribute('aria-expanded', 'true');
            }
        });

        document.addEventListener('click', (e) => {
            if (!panel.classList.contains('hidden') && !panel.contains(e.target) && !btnHam.contains(e.target)) {
                cerrarMenu();
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                cerrarMenu();
                if (modalPerfil) modalPerfil.classList.add('hidden');
            }
        });
    }

    const btnLogout = document.getElementById('btn-cerrar-sesion');
    if (btnLogout) {
        btnLogout.addEventListener('click', () => cerrarMenu());
    }

    const cerrarModalPerfil = () => {
        if (modalPerfil) modalPerfil.classList.add('hidden');
    };

    document.getElementById('btn-cerrar-modal-perfil')?.addEventListener('click', cerrarModalPerfil);
    document.getElementById('btn-cancelar-perfil')?.addEventListener('click', cerrarModalPerfil);
    if (modalPerfil) {
        modalPerfil.addEventListener('click', (e) => {
            if (e.target === modalPerfil) cerrarModalPerfil();
        });
    }

    if (btnPerfil && modalPerfil) {
        btnPerfil.addEventListener('click', async () => {
            cerrarMenu();
            if (!sesionActiva || !sesionActiva.token) return;
            try {
                const res = await fetch('/api/perfil/me', {
                    headers: { 'Authorization': `Bearer ${sesionActiva.token}` }
                });
                const json = await res.json();
                if (!res.ok || !json.ok) throw new Error(json.error || 'No se pudo cargar su perfil.');

                const p = json.data;
                document.getElementById('perfil-identificador').value = p.identificador || '';
                document.getElementById('perfil-rol').value = p.rol || '';
                document.getElementById('perfil-nombres').value = p.nombres || '';
                document.getElementById('perfil-apellidos').value = p.apellidos || '';
                document.getElementById('perfil-email').value = p.email || '';
                document.getElementById('perfil-pass-actual').value = '';
                document.getElementById('perfil-pass-nueva').value = '';
                const errPassOpen = document.getElementById('perfil-pass-error');
                if (errPassOpen) {
                    errPassOpen.innerText = '';
                    errPassOpen.classList.add('hidden');
                }
                document.getElementById('perfil-pass-actual')?.classList.remove('input-error-inline');

                const boxCom = document.getElementById('perfil-campos-comerciante');
                const boxFunc = document.getElementById('perfil-campos-funcionario');
                const esCom = p.id_rol === 4 || p.rol === 'COMERCIANTE';
                const esFunc = p.id_rol === 2 || p.id_rol === 3 || p.rol === 'ADMIN_MUNICIPAL' || p.rol === 'FISCALIZADOR';

                if (boxCom) boxCom.classList.toggle('hidden', !esCom);
                if (boxFunc) boxFunc.classList.toggle('hidden', !esFunc);

                if (esCom) {
                    document.getElementById('perfil-telefono').value = p.telefono || '';
                    document.getElementById('perfil-direccion').value = p.direccion || '';
                    const selGiro = document.getElementById('perfil-giro');
                    if (selGiro && p.giro_comercial) selGiro.value = p.giro_comercial;
                }
                if (esFunc) {
                    document.getElementById('perfil-area').value = p.area_municipal || '';
                    document.getElementById('perfil-cargo').value = p.cargo || '';
                }

                modalPerfil.classList.remove('hidden');
            } catch (err) {
                mostrarNotificacion(err.message, true);
            }
        });
    }

    if (formPerfil) {
        formPerfil.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!sesionActiva || !sesionActiva.token) return;
            const btnGuardar = document.getElementById('btn-guardar-perfil');
            const errPassEl = document.getElementById('perfil-pass-error');
            const inputPassActual = document.getElementById('perfil-pass-actual');
            if (errPassEl) {
                errPassEl.innerText = '';
                errPassEl.classList.add('hidden');
            }
            if (inputPassActual) inputPassActual.classList.remove('input-error-inline');
            if (btnGuardar) btnGuardar.disabled = true;

            try {
                const payload = {
                    nombres: document.getElementById('perfil-nombres').value.trim(),
                    apellidos: document.getElementById('perfil-apellidos').value.trim(),
                    email: document.getElementById('perfil-email').value.trim(),
                    telefono: document.getElementById('perfil-telefono')?.value.trim() || '',
                    direccion: document.getElementById('perfil-direccion')?.value.trim() || '',
                    giro_comercial: document.getElementById('perfil-giro')?.value || '',
                    area_municipal: document.getElementById('perfil-area')?.value.trim() || '',
                    cargo: document.getElementById('perfil-cargo')?.value.trim() || '',
                    password_actual: document.getElementById('perfil-pass-actual').value,
                    nueva_password: document.getElementById('perfil-pass-nueva').value
                };

                const res = await fetch('/api/perfil/me', {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${sesionActiva.token}`
                    },
                    body: JSON.stringify(payload)
                });
                const json = await res.json();
                if (!res.ok || !json.ok) throw new Error(json.error || 'No se pudo actualizar el perfil.');

                // Actualizar nombre en sesión y cabecera inmediatamente
                if (json.data && json.data.nombre_completo) {
                    sesionActiva.usuario.nombre_completo = json.data.nombre_completo;
                    if (sessionUserName) sessionUserName.innerText = json.data.nombre_completo;
                    try {
                        const saved = JSON.parse(localStorage.getItem('fsah_auth_session') || 'null');
                        if (saved && saved.usuario) {
                            saved.usuario.nombre_completo = json.data.nombre_completo;
                            localStorage.setItem('fsah_auth_session', JSON.stringify(saved));
                        }
                    } catch { /* noop */ }
                }

                mostrarNotificacion(json.mensaje || 'Perfil actualizado correctamente.');
                cerrarModalPerfil();
            } catch (err) {
                const msg = err.message || 'Error al actualizar el perfil.';
                if (msg.toLowerCase().includes('contraseña')) {
                    const errPass = document.getElementById('perfil-pass-error');
                    const inpPass = document.getElementById('perfil-pass-actual');
                    if (errPass) {
                        errPass.innerText = msg;
                        errPass.classList.remove('hidden');
                    }
                    if (inpPass) {
                        inpPass.classList.add('input-error-inline');
                        inpPass.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                } else {
                    mostrarNotificacion(msg, true);
                }
            } finally {
                if (btnGuardar) btnGuardar.disabled = false;
            }
        });
    }
}
