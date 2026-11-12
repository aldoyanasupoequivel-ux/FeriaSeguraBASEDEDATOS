# CATÁLOGO OFICIAL DE ÉPICAS E HISTORIAS DE USUARIO
## Proyecto: FeriaSegura Huamanga (FSH)
**Curso:** Construcción y Evaluación de Software (2026-II)  
**Entidad Beneficiaria:** Municipalidad Provincial de Huamanga  
**Equipo:**
* **Aldo Marcos Yanasupo Esquivel** (Product Owner / Dev 1)
* **Jhover Erickson Vasquez Quispe** (Scrum Master / Dev 2)
* **Edson Nain Huaman Huacre** (Developer / Dev 3)
* **Erik Hernando Ayala Cisneros** (Developer / Dev 4)

---

## 🗺️ TABLA GENERAL DE ÉPICAS (EP-01 al EP-03)

| Código | Nombre de la Épica | Descripción Técnica |
| :---: | :--- | :--- |
| **`EP-01`** | **Catastro y Zonificación de Vías** | Delimitación de ferias, avenidas, sectores y catastro de puestos reglamentarios de 2.00 m x 2.00 m con corredores de evacuación de 3.00 m según CENEPRED. |
| **`EP-02`** | **Empadronamiento, Reservas y Control Eléctrico** | Registro único de comerciantes por DNI, asignación concurrente y atómica (1 puesto por DNI) y balance de carga con tope de 15 kW por sector de Defensa Civil. |
| **`EP-03`** | **Formalización, Fiscalización QR y Seguridad ACL** | Matriz dinámica de control de acceso (ACL), validación de tasas TUPA, emisión de credenciales oficiales en PDF con QR firmado y app móvil de fiscalización en campo. |

---

## 📋 TABLA MAESTRA DE HISTORIAS DE USUARIO (HU-01 al HU-10)

| Código | Título de la Historia de Usuario | Puntos | Épica | Responsable | Fase / Sprint |
| :---: | :--- | :---: | :---: | :---: | :---: |
| **`HU-01`** | **Autenticación unificada (DNI/Código) y Matriz Dinámica ACL** | **5** | `EP-03` | Aldo Yanasupo | **Sprint 1 (Activo)** |
| **`HU-02`** | **Catastro de vías y puestos reglamentarios (2x2 m)** | **5** | `EP-01` | Edson Huaman | **Sprint 1 (Activo)** |
| **`HU-03`** | **Empadronamiento digital de comerciantes con DNI único** | **3** | `EP-02` | Jhover Vasquez | **Sprint 1 (Activo)** |
| **`HU-04`** | **Reserva concurrente de puestos y anti-acaparamiento (1 x DNI)** | **5** | `EP-02` | Erik Ayala | **Sprint 1 (Activo)** |
| **`HU-05`** | **Control de sobrecarga eléctrica (Tope 15 kW por sector)** | **3** | `EP-02` | Erik Ayala | **Sprint 2 (Backlog)** |
| **`HU-06`** | **Carga y validación de pagos de tasa TUPA** | **3** | `EP-03` | Edson Huaman | **Sprint 2 (Backlog)** |
| **`HU-07`** | **Emisión de Ficha Municipal oficial con Código QR en PDF** | **3** | `EP-03` | Aldo Yanasupo | **Sprint 2 (Backlog)** |
| **`HU-08`** | **Módulo móvil de fiscalización en campo con lector QR** | **5** | `EP-03` | Jhover Vasquez | **Sprint 2 (Backlog)** |
| **`HU-09`** | **Registro móvil de actas de infracción con fotos** | **3** | `EP-03` | Erik Ayala | **Sprint 2 (Backlog)** |
| **`HU-10`** | **Reporte analítico consolidado de feria (Ocupación, Luz, Pagos)** | **3** | `EP-01` | Aldo Yanasupo | **Sprint 2 (Backlog)** |

---

# 🚀 SPRINT 1: NÚCLEO OPERATIVO Y SEGURIDAD (HU-01 al HU-04)
> **Sprint Goal:** *"Implementar la arquitectura base y seguridad unificada con matriz ACL (acceso por DNI y Código Institucional), el catastro de vías y puestos estandarizados (2x2 m), y el empadronamiento de comerciantes con reserva concurrente (1 por DNI)."*  
> **Total:** 18 Story Points | **Capacidad:** 35 horas

---

### `HU-01`: Autenticación unificada (DNI/Código) y Matriz Dinámica de Control de Acceso (ACL)
* **Épica:** `EP-03: Formalización, Fiscalización QR y Seguridad ACL`
* **Puntos:** 5
* **Responsable:** Aldo Marcos Yanasupo (Dev 1 / PO)
* **Descripción:**
  ```markdown
  h2. Como Superadministrador y Usuario del Sistema
  Quiero un inicio de sesión unificado con soporte para DNI (ciudadanos) y Código Institucional (funcionarios), junto con una Matriz Dinámica de Permisos (ACL),
  Para desacoplar la identidad laboral de la ciudadana y gestionar los permisos en caliente sin depender de roles estáticos quemados en código.

  h3. Criterios de Aceptación (Dado - Cuando - Entonces):
  * Criterio 1 (Acceso de Funcionario por Código Institucional):
    Dado un Administrador o Fiscalizador con código asignado (ej. ADM-2026-01 o FIS-2026-05)
    Cuando ingresa su código y clave en el formulario único de login
    Entonces el sistema valida sus credenciales y lo redirige exclusivamente a su panel operativo según sus permisos asignados en la ACL.

  * Criterio 2 (Acceso de Comerciante por DNI):
    Dado un comerciante empadronado con DNI (8 dígitos)
    Cuando inicia sesión con su DNI y clave
    Entonces el sistema lo redirige al módulo ciudadano de consulta y reserva de puestos feriales.

  * Criterio 3 (Matriz Dinámica ACL en Tiempo Real):
    Dado el Superadministrador en el Panel de Seguridad ACL
    Cuando activa o desactiva un permiso específico (ej. "Autorizar Pagos" o "Bloquear Puestos") mediante los switches de la matriz
    Entonces el cambio se persiste de inmediato en la base de datos y surte efecto en el siguiente request del usuario sin reiniciar el servidor.

  * Criterio 4 (Caso Borde - Intento No Autorizado):
    Dado un usuario sin el permiso requerido para un módulo
    Cuando intenta invocar directamente el endpoint o vista restringida
    Entonces el backend responde con código HTTP 403 Forbidden y registra el evento en auditoría.

  h3. Subtareas Técnicas:
  * Subtarea 1.1: Diseñar tablas relacionales de seguridad (usuarios, roles, permisos, rol_permisos) (3 h)
  * Subtarea 1.2: Implementar endpoint de Login unificado con JWT y verificación de permisos (3 h)
  * Subtarea 1.3: Construir vista interactiva de la Matriz ACL para Superadmin con toggles/switches (3 h)
  ```

---

### `HU-02`: Catastro de vías, sectores comerciales y delimitación de puestos reglamentarios (2x2 m)
* **Épica:** `EP-01: Catastro y Zonificación de Vías`
* **Puntos:** 5
* **Responsable:** Edson Nain Huaman (Dev 3)
* **Descripción:**
  ```markdown
  h2. Como Administrador Municipal
  Quiero registrar la feria delimitando tramos viales, sectores comerciales y puestos numerados de 2.00 m x 2.00 m,
  Para organizar el comercio temporal cumpliendo los corredores libres de evacuación exigidos por Defensa Civil.

  h3. Criterios de Aceptación (Dado - Cuando - Entonces):
  * Criterio 1 (Camino Feliz - Generación Masiva de Puestos):
    Dado que el Administrador Municipal configura una feria en una avenida autorizada (ej. Av. Mariscal Cáceres)
    Cuando define un sector comercial (ej. "Sector Artesanías") y solicita generar 40 puestos
    Entonces el sistema crea los registros con códigos correlativos únicos (ej. MC-ART-01 al 40), medidas exactas de 2x2 m (4 m²) y estado inicial "DISPONIBLE".

  * Criterio 2 (Caso Borde - Código Duplicado):
    Dado que ya existe un puesto con el código MC-ART-01 en el sector
    Cuando se intenta registrar manualmente otro puesto con la misma nomenclatura
    Entonces la base de datos rechaza la inserción informando: "El código de puesto ya se encuentra registrado".

  * Criterio 3 (Bloqueo de Puestos por Seguridad/Hidrantes):
    Dado un puesto ubicado frente a una toma de agua de bomberos o rampa de evacuación
    Cuando el administrador activa la opción "Bloquear por Seguridad"
    Entonces el puesto cambia inmediatamente a estado "BLOQUEADO" y queda inhabilitado para selección.

  h3. Subtareas Técnicas:
  * Subtarea 2.1: Diseñar esquema DDL de vías, tramos, sectores y puestos feriales con restricciones CHECK (2 h)
  * Subtarea 2.2: Implementar servicio backend de creación masiva de puestos y bloqueo por seguridad (3 h)
  * Subtarea 2.3: Construir cuadrícula visual de catastro con estados de puesto (verde/rojo/gris) (3 h)
  ```

---

### `HU-03`: Empadronamiento digital de comerciantes ambulantes con validación de DNI único
* **Épica:** `EP-02: Empadronamiento, Reservas y Control Eléctrico`
* **Puntos:** 3
* **Responsable:** Jhover Erickson Vasquez (Dev 2 / SM)
* **Descripción:**
  ```markdown
  h2. Como Comerciante Ambulante
  Quiero registrarme en el portal público de la municipalidad ingresando mi DNI y datos de contacto,
  Para empadronarme formalmente y quedar habilitado para postular a un puesto ferial.

  h3. Criterios de Aceptación (Dado - Cuando - Entonces):
  * Criterio 1 (Camino Feliz - Registro Exitoso):
    Dado un ciudadano con DNI válido de 8 dígitos numéricos no registrado en el sistema
    Cuando completa sus nombres, apellidos, teléfono, domicilio y giro comercial autorizado
    Entonces el sistema registra su ficha en la tabla de empadronados y le genera sus credenciales de acceso ciudadano.

  * Criterio 2 (Caso Borde - DNI Duplicado):
    Dado que un DNI ya cuenta con un registro activo en el padrón ferial
    Cuando otra persona (o el mismo comerciante) intenta registrar una nueva cuenta con ese mismo número de DNI
    Entonces el sistema rechaza la solicitud e informa: "El DNI ingresado ya cuenta con un registro activo en el sistema".

  h3. Subtareas Técnicas:
  * Subtarea 3.1: Escribir pruebas unitarias para validación de estructura de DNI de 8 dígitos (2 h)
  * Subtarea 3.2: Implementar formulario de registro con control de duplicidad en base de datos (3 h)
  ```

---

### `HU-04`: Motor transaccional de reserva de puestos con control de concurrencia y límite de 1 por DNI
* **Épica:** `EP-02: Empadronamiento, Reservas y Control Eléctrico`
* **Puntos:** 5
* **Responsable:** Erik Hernando Ayala (Dev 4)
* **Descripción:**
  ```markdown
  h2. Como Comerciante Empadronado
  Quiero seleccionar y reservar un puesto disponible en el mapa de la feria de forma inmediata,
  Para asegurar mi lugar de venta sin riesgo de que otra persona me gane el puesto una vez seleccionado y garantizando equidad comercial (anti-acaparamiento).

  h3. Criterios de Aceptación (Dado - Cuando - Entonces):
  * Criterio 1 (Camino Feliz - Reserva de Puesto):
    Dado un puesto con estado "DISPONIBLE" y un comerciante autenticado sin reservas previas
    Cuando el comerciante confirma la reserva del puesto
    Entonces el puesto cambia a estado "RESERVADO" a su nombre con un plazo de vigencia de 24 horas para formalizar su trámite.

  * Criterio 2 (Caso Borde Concurrente - Conflicto de Puesto):
    Dado dos comerciantes intentando confirmar la reserva del mismo puesto en el mismo instante
    Cuando el backend procesa las peticiones concurrentes con bloqueo pesimista en PostgreSQL (SELECT ... FOR UPDATE)
    Entonces el primer usuario confirma la reserva exitosamente y al segundo se le notifica: "El puesto acaba de ser tomado por otro usuario, por favor elija otro espacio disponible" (HTTP 409 Conflict).

  * Criterio 3 (Regla de Negocio Anti-acaparamiento - 1 Puesto por DNI):
    Dado un comerciante que ya tiene un puesto en estado "RESERVADO" o "AUTORIZADO"
    Cuando intenta postular o reservar un segundo puesto
    Entonces la base de datos bloquea la operación con la regla: "Límite alcanzado: Cada número de DNI solo puede ser titular de un (1) puesto ferial".

  h3. Subtareas Técnicas:
  * Subtarea 4.1: Implementar procedimiento transaccional de reserva con aislamiento pesimista en PostgreSQL (4 h)
  * Subtarea 4.2: Escribir pruebas de estrés concurrente que simulen dos peticiones simultáneas (3 h)
  * Subtarea 4.3: Crear restricción de índice único condicional para garantizar máximo 1 puesto por DNI (1 h)
  ```

---

# 📦 SPRINT 2: FISCALIZACIÓN, CONTROL ELÉCTRICO Y PAGOS (HU-05 al HU-10)
> *(Historias priorizadas que esperan en el Product Backlog general para la siguiente fase)*

---

### `HU-05`: Control de sobrecarga eléctrica (Tope 15 kW por sector)
* **Épica:** `EP-02` | **Puntos:** 3 | **Responsable:** Erik Hernando Ayala
* **Descripción:**
  Como Inspector de Defensa Civil,  
  Quiero que el sistema bloquee automáticamente solicitudes con energía cuando el sector supere los 15 kW,  
  Para prevenir sobrecargas eléctricas e incendios en la vía pública.
* **Criterios de Aceptación:**
  * **Criterio 1 (Carga Permitida):** Dado un sector con carga eléctrica acumulada de 12 kW sobre un límite de 15 kW, cuando un comerciante postula solicitando luz con artefactos que suman 1.5 kW, entonces el sistema acepta la solicitud y actualiza la carga acumulada del sector a 13.5 kW.
  * **Criterio 2 (Tope Superado):** Dado un sector con carga acumulada de 14.5 kW, cuando un comerciante intenta postular con artefactos que suman 1.0 kW (totalizaría 15.5 kW), entonces el sistema rechaza la opción eléctrica con el mensaje: "Capacidad eléctrica máxima del sector alcanzada por normas de Defensa Civil. Solo puede postular en modalidad sin fluido eléctrico".

---

### `HU-06`: Carga y validación de comprobante de pago de tasa TUPA
* **Épica:** `EP-03` | **Puntos:** 3 | **Responsable:** Edson Nain Huaman
* **Descripción:**
  Como Comerciante Ambulante,  
  Quiero adjuntar el comprobante o número de operación de la tasa municipal TUPA,  
  Para validar mi derecho de uso temporal de la vía pública y formalizar la adjudicación del puesto.
* **Criterios de Aceptación:**
  * **Criterio 1 (Registro de Voucher):** Dado un puesto en estado "RESERVADO", cuando el comerciante sube la imagen de su voucher de caja municipal e ingresa el código de operación, entonces la solicitud pasa al estado "PAGO_EN_REVISION".
  * **Criterio 2 (Expiración por Falta de Pago):** Dado que el comerciante no registra el comprobante dentro de las 24 horas de vigencia de su reserva, cuando expira el temporizador, entonces el sistema cancela automáticamente la reserva y el puesto vuelve a estado "DISPONIBLE".

---

### `HU-07`: Emisión de Ficha Municipal oficial con Código QR firmado en PDF
* **Épica:** `EP-03` | **Puntos:** 3 | **Responsable:** Aldo Marcos Yanasupo
* **Descripción:**
  Como Comerciante con Pago Aprobado,  
  Quiero descargar mi Ficha Municipal de Autorización con Código QR único en formato PDF,  
  Para exhibirla obligatoriamente en mi puesto físico durante los días de feria.
* **Criterios de Aceptación:**
  * **Criterio 1 (Descarga de Ficha Oficial):** Dado que la solicitud del comerciante está en estado "AUTORIZADO", cuando hace clic en "Descargar Autorización", entonces se descarga un documento PDF oficial con membrete municipal, datos del titular, puesto asignado, giro comercial y un código QR criptográfico firmado.
  * **Criterio 2 (Bloqueo sin Pago):** Dado que la solicitud está en estado "RESERVADO" o "PAGO_EN_REVISION", cuando el usuario intenta forzar la descarga del PDF, entonces el sistema deniega el acceso indicando que la credencial solo se emite tras la validación del pago.

---

### `HU-08`: Módulo móvil de fiscalización en campo con lector QR
* **Épica:** `EP-03` | **Puntos:** 5 | **Responsable:** Jhover Erickson Vasquez
* **Descripción:**
  Como Fiscalizador Municipal / Serenazgo,  
  Quiero escanear el código QR del puesto con la cámara de mi teléfono celular,  
  Para verificar en tiempo real si el titular, el puesto y los artefactos eléctricos están formalmente autorizados.
* **Criterios de Aceptación:**
  * **Criterio 1 (Comerciante Autorizado):** Dado un fiscalizador que escanea con la cámara de su smartphone el código QR de un puesto debidamente formalizado, cuando la aplicación decodifica el token, entonces la pantalla muestra un marco verde con estado "AUTORIZADO", fotografía, nombre del titular, DNI, giro comercial y lista de artefactos eléctricos declarados.
  * **Criterio 2 (Alerta de QR Inválido o Clonado):** Dado que se escanea un código QR adulterado, vencido o no registrado en el sistema, cuando el sistema consulta la firma criptográfica en el backend, entonces la pantalla emite una alerta roja indicando: "AUTORIZACIÓN NO VÁLIDA O INEXISTENTE".

---

### `HU-09`: Registro móvil de actas de infracción con evidencia fotográfica
* **Épica:** `EP-03` | **Puntos:** 3 | **Responsable:** Erik Hernando Ayala
* **Descripción:**
  Como Fiscalizador Municipal,  
  Quiero registrar un acta de infracción tipificada con observaciones y fotografía desde mi celular,  
  Para sancionar y dejar constancia formal de irregularidades detectadas en el puesto durante los operativos.
* **Criterios de Aceptación:**
  * **Criterio 1 (Registro de Acta con Foto):** Dado que el fiscalizador detecta una infracción en el puesto (ej. venta no autorizada de pirotécnicos o sobrecarga de artefactos no declarados), cuando selecciona la falta del catálogo municipal, ingresa una observación y adjunta una foto como evidencia, entonces el acta se guarda de inmediato vinculada al expediente del comerciante.
  * **Criterio 2 (Validación de Tipificación):** Dado que el fiscalizador intenta registrar un acta sin seleccionar un tipo de infracción tipificada, cuando presiona "Guardar Acta", entonces el sistema impide el envío exigiendo tipificar la falta conforme a la ordenanza municipal.

---

### `HU-10`: Reporte analítico consolidado de ocupación, energía y recaudación
* **Épica:** `EP-01` | **Puntos:** 3 | **Responsable:** Aldo Marcos Yanasupo
* **Descripción:**
  Como Administrador Municipal y Gerente de Desarrollo Económico,  
  Quiero consultar un reporte consolidado con indicadores de puestos ocupados, demanda eléctrica acumulada y recaudación total por sector,  
  Para evaluar el estado integral y la seguridad de la feria municipal.
* **Criterios de Aceptación:**
  * **Criterio 1 (Generación de Reporte):** Dado que el administrador accede al módulo de reportes, cuando consulta una avenida o sector, entonces visualiza las métricas consolidadas: porcentaje de ocupación, kW consumidos vs límite de 15 kW, monto recaudado por tasas TUPA y número de actas de infracción emitidas.
  * **Criterio 2 (Sector sin Datos):** Dado un sector recién creado sin puestos reservados ni pagos registrados, cuando se genera el reporte, entonces el sistema muestra los indicadores en cero sin arrojar excepciones ni divisiones por cero.
