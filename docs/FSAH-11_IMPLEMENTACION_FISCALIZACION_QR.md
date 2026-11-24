# DOCUMENTO TÉCNICO DE IMPLEMENTACIÓN: HISTORIA FSAH-11 (HU-08)

**Módulo Móvil de Fiscalización en Campo con Lector QR**
*Sistema FeriaSegura - Municipalidad Provincial de Huamanga*
*Responsable de Implementación: Jhover Erickson Vasquez Quispe*
*Rama Git: feature/FSAH-11-fiscalizacion-movil*

---

## 1. RESUMEN EJECUTIVO

La historia de usuario **FSAH-11 (HU-08 en Backlog)** dota a los inspectores de la Subgerencia de Serenazgo y Fiscalización de una herramienta móvil moderna para verificar en vía pública las credenciales oficiales emitidas por la Municipalidad Provincial de Huamanga.

El sistema garantiza que ningún comerciante informal o adulterador pueda operar utilizando credenciales falsas o fotocopias, implementando una doble validación:
1. **Validación Criptográfica Local**: Firma digital HMAC-SHA256 anti-clonación.
2. **Validación de Estado Real en Base de Datos**: Consulta transaccional que valida que la postulación cuente con pago TUPA efectivamente validado (`AUTORIZADO`), que el DNI corresponda al titular adjudicatario y que la autorización esté dentro del período de vigencia reglamentario.

---

## 2. CRITERIOS DE ACEPTACIÓN CUMPLIDOS

### Criterio de Aceptación 1: CA 1 - Comerciante Conforme
- **Condición**: El inspector enfoca la cámara de su smartphone sobre el código QR oficial de un puesto autorizado.
- **Acción del Sistema**:
  - Decodifica el token QR y valida la firma digital HMAC-SHA256 con la clave secreta institucional.
  - Verifica el estado transaccional en el servidor: la reserva debe encontrarse en estado `AUTORIZADO`.
  - Cruza la información del DNI y código de puesto con la base de datos ferial.
- **Resultado en Pantalla**:
  - Marco visual verde semántico con clase `.resultado-conforme` (`border: 3px solid #15803D`).
  - Distintivo con estado exacto: **`AUTORIZADO`**.
  - Fotografía oficial del comerciante titular empadronado.
  - Documento de Identidad (DNI) y Nombre completo del titular.
  - Giro comercial autorizado (ej. Artesanías, Gastronomía, Textiles).
  - Código y dimensiones reglamentarias del puesto (2.00 m × 2.00 m / 4.00 m²).
  - Tabla detallada de artefactos eléctricos declarados (`artefactos_electricos`), indicando cantidad, potencia nominal unitaria, subtotal en Watts y la potencia total acumulada frente al tope de 15.00 kW del sector (Norma Técnica CENEPRED).
  - Botón de acción táctil: `ESCANEAR OTRO PUESTO`.

### Criterio de Aceptación 2: CA 2 - Código QR Falso o Adulterado
- **Condición**: El inspector escanea un código QR inexistente, con firma digital adulterada, con datos suplantados (DNI o puesto alterado), con autorización vencida o correspondiente a una postulación no aprobada (`PENDIENTE_PAGO`, `PAGO_EN_REVISION`, `CANCELADA`).
- **Acción del Sistema**:
  - El endpoint de verificación deniega la autorización.
  - Se registra el incidente en la bitácora de auditoría (`auditoria_seguridad`) con el usuario fiscalizador, puesto, IP y motivo.
- **Resultado en Pantalla**:
  - Alerta visual con marco rojo semántico con clase `.resultado-no-valido` (`border: 3px solid #9E3B3B`).
  - Encabezado con mensaje exacto exigido por Jira:
    **`AUTORIZACIÓN NO VÁLIDA O INEXISTENTE`**
  - Icono SVG monocromo de advertencia institucional (sin emojis).
  - Dictamen técnico del motivo de rechazo (firma alterada, pago no validado, registro no encontrado).
  - Instrucciones del protocolo de intervención en vía pública.
  - Botón táctil para reintentar: `ESCANEAR NUEVAMENTE`.
  - **Seguridad y Privacidad**: Cero exposición de datos personales o sensibles del titular o del puesto.

---

## 3. ARQUITECTURA TÉCNICA E INTEGRACIÓN

### 3.1 Servicio Backend (`src/services/fiscalizacionService.js`)
- `parsearPayloadQR(qrInput)`: Parsea cadenas JSON, Base64 o payloads estructurados.
- `obtenerArtefactosPorReserva(idReserva)`: Consulta la tabla intermedia normalizada `reserva_artefactos` y calcula subtotales y carga total acumulada en Watts.
- `verificarAutorizacionQR(qrInput, contexto)`:
  - Valida firma HMAC-SHA256 mediante `credencialService.verificarFirmaQR`.
  - Consulta y valida estado de la reserva (`AUTORIZADO`).
  - Valida coincidencia estricta de DNI y código de puesto.
  - Valida fechas de inicio y fin de la feria reguladora.
  - Enriquece la respuesta con datos del titular, fotografía y catálogo eléctrico.
  - Registra eventos de auditoría inmutable (`auditoriaService.registrarEvento`).

### 3.2 Endpoints en `server.js`
- `POST /api/fiscalizacion/verificar-qr`:
  - Protegido por middleware de seguridad ACL: `requerirPermiso('QR_ESCANEAR_MOVIL')`.
  - Requiere token Bearer con rol `FISCALIZADOR` (id_rol: 3) o usuario con permiso explícito activo en la Matriz ACL.
  - Retorna estado 200 con estructura conforme o de alerta según los criterios de aceptación.
- `GET /api/fiscalizacion/historial`:
  - Protegido por `requerirPermiso('QR_ESCANEAR_MOVIL')`.
  - Retorna las últimas 20 intervenciones de fiscalización realizadas en campo por el inspector autenticado.
- `POST /api/credenciales/verificar-qr`:
  - Mantenido para retrocompatibilidad con la historia FSAH-10.

### 3.3 Frontend Móvil (`public/`)
- **Librería de Escaneo Óptico**: `html5-qrcode` v2.3.8 vendoreada localmente en `public/vendor/html5-qrcode.min.js`.
- **Estructura HTML (`public/index.html`)**:
  - Contenedor `#box-fiscalizacion-movil` integrado dinámicamente dentro de `#seccion-operativa`.
  - Visor de cámara `#qr-reader` con retícula visual de encuadre `#qr-reticle` y animación scanline.
  - Tarjeta de resultado conforme `#fiscalizacion-resultado-conforme` (CA 1).
  - Tarjeta de alerta de seguridad `#fiscalizacion-resultado-alerta` (CA 2).
  - Simulador de campo integrado con presets para pruebas en escritorio o sin hardware de cámara.
  - Tabla de bitácora de inspecciones recientes.
- **Estilos CSS (`public/styles.css`)**:
  - Respeto irrestricto al Sistema de Diseño (`DESIGN_SYSTEM.md`): Paleta 60-30-10 (`#F4F2EC`, `#183B46`, `#C5A15D`).
  - Cero emojis: Toda la iconografía utiliza componentes SVG monocromáticos con trazos limpios.
  - Cumplimiento de accesibilidad táctil para celulares: Todos los botones de acción poseen altura mínima de 44 px (`min-height: 44px`).
  - Marcos semánticos normados: 3px verde `#15803D` para CA 1 y 3px rojo `#9E3B3B` para CA 2.
- **Controlador JavaScript (`public/app.js`)**:
  - Inicialización automática al iniciar sesión como `FISCALIZADOR` o al contar con el permiso `QR_ESCANEAR_MOVIL`.
  - Gestión del ciclo de vida de la cámara: solicitud de permisos, selección de cámara trasera (`environment`) con fallback a frontal (`user`), detención segura al cerrar sesión para evitar consumo de batería.
  - Comunicación asíncrona con el backend mediante `fetch` autenticado.

---

## 4. MATRIZ DE PRUEBAS AUTOMATIZADAS

| Suite de Pruebas | Archivo | Tipo | Pruebas | Resultado |
| :--- | :--- | :---: | :---: | :---: |
| Fiscalización QR (CA 1 y CA 2) | `tests/fiscalizacionService.test.js` | Jest Unitario | 13 | Aprobadas (100%) |
| Integración HTTP Endpoints | `tests/integration/fiscalizacionIntegration.test.js` | Jest Integración | 7 | Aprobadas (100%) |
| Emisión y Firma Digital QR (FSAH-10) | `tests/credencialIntegration.test.js` | Jest Integración | 5 | Aprobadas (100%) |
| Suite General de Servicios | `tests/*.test.js` | Jest Unitario | 59 | Aprobadas (100%) |
| Seguridad ACL, Catastro y Reservas | `pruebas.js` | Node Asserts | 23 | Aprobadas (100%) |
| Integración de Comerciantes | `tests/integration/*.js` | Jest Integración | 33 | Aprobadas (100%) |
| Esquema SQL en PostgreSQL Real | `database/tests/03_empadronamiento_test.sql` | SQL Real (Docker) | 14 | Aprobadas (100%) |

**Totales consolidados del proyecto**:
- **135 pruebas automatizadas JavaScript** (95 unitarias + 40 de integración).
- **14 pruebas SQL reales** en PostgreSQL contenedor `feriasegura_pg_test`.
- **0 fallos** en todas las suites.
- **0 advertencias de formato o espacios en blanco** (`git diff --check`).
- **0 emojis** en el código fuente, registros de consola y respuestas de API.
