# Informe Final — Gestión de Entornos de Bases de Datos (IS-382)
## Secciones 10 a 13: Arquitectura, Diseño, Implementación y Programación en SQL Server

**Proyecto:** Sistema de Gestión de Ferias Temporales *FeriaSegura Huamanga* (`FeriaSeguraDB`)  
**Entidad:** Municipalidad Provincial de Huamanga — Ayacucho  
**Grupo:** Grupo 10 — *XML/JSON, REST y API en arquitectura multinivel con SQL Server*  
**Responsable de secciones:** Aldo Marcos Yanasupo Esquivel  

---

## 10. Arquitectura de la Solución

### 10.1 Tipo de Arquitectura Seleccionada
Para resolver la problemática de asignación de puestos, formalización TUPA y fiscalización en campo de la Municipalidad Provincial de Huamanga, se diseñó e implementó una **arquitectura multinivel de cuatro capas (4-tier)** orientada a servicios REST. A diferencia de una arquitectura cliente-servidor tradicional de dos capas —donde la aplicación cliente se conecta directamente al motor de base de datos exponiendo credenciales, puertos y lógica de consulta—, la arquitectura multinivel introduce capas intermedias especializadas que separan estrictamente la presentación, la integración HTTP, la lógica de negocio y la persistencia de datos en **Microsoft SQL Server**.

La solución se estructura en cuatro niveles claramente delimitados:

1. **Capa de Presentación (Nivel 1):** Interfaz web responsiva desarrollada con HTML5, CSS3 y JavaScript (`public/`), apoyada por *Leaflet* para el trazado y visualización catastral de puestos reglamentarios de 2.00 m × 2.00 m y por *jsQR / Html5Qrcode* para la lectura de credenciales QR en campo. Atiende a los cuatro perfiles oficiales del sistema: `SUPERADMIN`, `ADMIN_MUNICIPAL`, `FISCALIZADOR` y `COMERCIANTE`.
2. **Capa de Integración y API REST (Nivel 2):** Servicio web construido sobre Node.js y Express (`src/routes/apiV1Routes.js`, `src/controllers/feriaSqlController.js`) que expone recursos REST versionados (`/api/v1/*`). Incorpora un middleware de negociación de contenido (`src/middleware/contentNegotiation.js`) que permite intercambiar información indistintamente en **JSON** (`application/json`) y **XML** (`application/xml`), dando cumplimiento directo a la especialización del Grupo 10.
3. **Capa de Lógica de Negocio y Acceso a Datos (Nivel 3):** Conformada por servicios de dominio (`src/services/feriaSqlService.js`) y un repositorio especializado (`src/repositories/feriaSqlRepository.js`) que consume el pool de conexiones `mssql` (`src/config/sqlServerPool.js`). Esta capa garantiza que toda interacción con SQL Server se realice mediante parámetros tipados, vistas y procedimientos almacenados, eliminando la concatenación directa de sentencias SQL.
4. **Capa de Datos y Persistencia (Nivel 4):** Instancia de **Microsoft SQL Server** (`FeriaSeguraDB`) configurada en modo de recuperación `FULL`, estructurada en cuatro esquemas lógicos (`seguridad`, `catastro`, `operaciones` y `auditoria`). Concentra la integridad referencial, el control de concurrencia, los triggers de auditoría, el control de acceso basado en roles y el procesamiento nativo de JSON y XML (`FOR JSON PATH`, `OPENJSON`, `FOR XML PATH` y tipo de dato `XML`).

### 10.2 Diagrama de Arquitectura

```mermaid
flowchart LR
    subgraph N1["Nivel 1: Capa de Presentación"]
        U1["SUPERADMIN /<br/>ADMIN_MUNICIPAL"]
        U2["FISCALIZADOR<br/>(Móvil QR)"]
        U3["COMERCIANTE<br/>(Portal Web)"]
        UI["Aplicación Web FeriaSegura<br/>(HTML5, CSS3, JS, Leaflet, jsQR)"]
        U1 --> UI
        U2 --> UI
        U3 --> UI
    end

    subgraph N2["Nivel 2: Capa API REST"]
        API["Servidor Express<br/>/api/v1/* (REST)<br/>Content Negotiation JSON / XML<br/>Auth HMAC + Validación"]
    end

    subgraph N3["Nivel 3: Lógica y Acceso a Datos"]
        SVC["Capa de Servicios<br/>(feriaSqlService.js)"]
        REPO["Capa de Repositorios<br/>(feriaSqlRepository.js + Pool mssql)"]
        SVC --> REPO
    end

    subgraph N4["Nivel 4: Capa de Datos (SQL Server)"]
        DB[("Microsoft SQL Server<br/>BD: FeriaSeguraDB<br/>Esquemas: seguridad, catastro,<br/>operaciones, auditoria")]
        STO["Almacenamiento Físico<br/>FeriaSeguraDB.mdf / .ldf<br/>Backups .bak y .trn"]
        DB --- STO
    end

    UI -->|"HTTP/REST<br/>JSON / XML"| API
    API --> SVC
    REPO -->|"TDS cifrado / TCP<br/>SPs, Vistas, FOR JSON/XML"| DB
```
*Figura 10.1. Arquitectura multinivel de cuatro capas implementada para FeriaSegura Huamanga.*

### 10.3 Diagrama de Componentes
El **diagrama de componentes** muestra cómo se organiza internamente el software del sistema en módulos independientes y cómo se comunican entre sí para evitar código monolítico. Cada componente cumple una única responsabilidad dentro de la arquitectura multinivel:

- **Frontend Web (`public/`):** Contiene las vistas HTML, estilos CSS y lógica de cliente (`app.js`, *Leaflet* y *jsQR*) con las que interactúan los usuarios. No contiene consultas SQL ni credenciales.
- **Enrutador REST (`apiV1Routes.js`) y Middleware de Negociación (`contentNegotiation.js`):** Reciben las peticiones HTTP (`/api/v1/*`), determinan si el cliente solicita la respuesta en **JSON** o **XML** (mediante cabecera `Accept` o parámetro `?formato=xml|json`) y derivan la solicitud al controlador correspondiente.
- **Controlador (`feriaSqlController.js`) y Servicio de Negocio (`feriaSqlService.js`):** Validan los datos de entrada (tipos, rangos y campos obligatorios), aplican las reglas operativas municipales y formatean los códigos de estado HTTP (`200`, `201`, `400`, `409`).
- **Repositorio de Datos (`feriaSqlRepository.js`) y Pool de Conexiones (`sqlServerPool.js`):** Constituyen la capa de acceso a datos mediante el driver oficial `mssql`. Gestionan el pool reutilizable de conexiones hacia `FeriaSeguraDB` y ejecutan exclusivamente vistas y procedimientos almacenados con parámetros tipados.
- **Objetos Programables en SQL Server (`FeriaSeguraDB`):** Agrupan las 4 vistas, 8 procedimientos almacenados (4 transaccionales ACID y 4 de integración nativa XML/JSON), 2 funciones escalares y 3 triggers que residen en el motor de base de datos.

```mermaid
flowchart TD
    WEB["Frontend Web (public/)"] --> R1["apiV1Routes.js<br/>(API REST v1 JSON/XML)"]
    WEB --> R2["server.js<br/>(Rutas operativas web)"]
    R1 --> MW["contentNegotiation.js<br/>(Serialización JSON/XML)"]
    R1 --> CTRL["feriaSqlController.js"]
    CTRL --> SVC["feriaSqlService.js"]
    SVC --> REPO["feriaSqlRepository.js"]
    R2 --> SYNC["sqlServerSync.js / connection.js"]
    REPO --> POOL["sqlServerPool.js (Driver mssql)"]
    SYNC --> POOL
    POOL --> SQL["SQL Server: FeriaSeguraDB"]

    subgraph SQL_OBJ["Objetos Programables en SQL Server"]
        V["4 Vistas Operativas y Gerenciales"]
        SP["8 Procedimientos Almacenados<br/>(4 Transaccionales + 4 XML/JSON)"]
        FN["2 Funciones Escalares"]
        TRG["3 Triggers (Auditoría e Integridad)"]
    end

    SQL --- SQL_OBJ
```
*Figura 10.2. Diagrama de componentes de integración entre la aplicación web, la API REST y SQL Server.*

### 10.4 Diagrama de Despliegue e Infraestructura
La infraestructura implementada corresponde a un **entorno local (On-Premise)** ejecutado sobre sistema operativo Windows. El nodo servidor aloja simultáneamente el entorno de ejecución Node.js (puerto HTTP `3000`) y el servicio de motor de base de datos Microsoft SQL Server (instancia nombrada `DESKTOP-RIAPIFU\ABD_GRUPO2`, con protocolo **TCP/IP** habilitado y servicio **SQL Server Browser** activo para la resolución dinámica de puertos). La persistencia física recae en los archivos `.mdf` (datos) y `.ldf` (registro de transacciones) almacenados en disco local, complementados por archivos de respaldo `.bak` y `.trn`.

```mermaid
flowchart LR
    subgraph CLIENTE["Nodo Cliente (PC / Dispositivo Móvil)"]
        BRW["Navegador Web<br/>(Chrome / Edge)"]
    end

    subgraph SERVIDOR["Nodo Servidor Local (Windows - DESKTOP-RIAPIFU)"]
        NODE["Node.js + Express<br/>Puerto TCP 3000<br/>(.env + driver mssql)"]
        SQLS["Servicio SQL Server<br/>Instancia: ABD_GRUPO2<br/>(TCP/IP + SQL Server Browser)"]
        DISK["Almacenamiento Local<br/>FeriaSeguraDB.mdf / .ldf<br/>Backups FULL / DIFF / LOG"]
        NODE -->|"Protocolo TDS cifrado<br/>(trustServerCertificate)"| SQLS
        SQLS --- DISK
    end

    BRW -->|"HTTP :3000<br/>JSON / XML"| NODE
```
*Figura 10.3. Diagrama de despliegue físico en entorno local Windows.*

### 10.5 Flujo de Datos de una Operación Crítica
La operación más crítica del dominio municipal es la **reserva concurrente de un puesto ferial**, dado que múltiples comerciantes pueden intentar adjudicarse el mismo espacio simultáneamente en la apertura de una feria. El flujo completo atraviesa los cuatro niveles de la arquitectura de forma atómica:

```mermaid
sequenceDiagram
    actor C as Comerciante (Navegador)
    participant API as API REST (/api/v1/reservas)
    participant SVC as feriaSqlService / Repository
    participant SP as operaciones.sp_registrar_reserva_puesto
    participant DB as SQL Server (FeriaSeguraDB)

    C->>API: POST /api/v1/reservas {id_comerciante, id_puesto}
    API->>SVC: Validar enteros positivos y formato de solicitud
    SVC->>SP: EXEC operaciones.sp_registrar_reserva_puesto (parámetros tipados)
    SP->>DB: SET TRANSACTION ISOLATION LEVEL SERIALIZABLE + BEGIN TRAN
    SP->>DB: SELECT estado FROM catastro.puestos WITH (UPDLOCK, HOLDLOCK)
    alt Puesto DISPONIBLE y comerciante sin reserva activa
        SP->>DB: INSERT INTO operaciones.reservas (estado = 'PENDIENTE_PAGO')
        SP->>DB: UPDATE catastro.puestos SET estado = 'RESERVADO'
        SP->>DB: COMMIT TRAN
        SP-->>SVC: @id_reserva_out
        SVC-->>API: Resultado exitoso
        API-->>C: 201 Created (JSON o XML según negociación)
    else Puesto ocupado o regla anti-acaparamiento incumplida
        SP->>DB: THROW 50002 / 50003 -> ROLLBACK TRAN
        SP-->>SVC: Error SQL controlado
        SVC-->>API: Excepción de conflicto
        API-->>C: 409 Conflict (mensaje estructurado en JSON o XML)
    end
```
*Figura 10.4. Secuencia de ejecución transaccional para la reserva concurrente de un puesto.*

### 10.6 Seguridad de Arquitectura y Justificación Técnica
Desde el punto de vista de **seguridad arquitectónica**, el diseño incorpora defensa en profundidad en cada nivel:
- **Aislamiento de red y credenciales:** El navegador nunca se comunica directamente con SQL Server ni conoce el nombre de la instancia o contraseña; las credenciales residen exclusivamente en variables de entorno (`.env`, excluidas del control de versiones).
- **Prevención de SQL Injection:** El 100 % de las consultas y procedimientos en `feriaSqlRepository.js` utilizan parámetros fuertemente tipados (`sql.Int`, `sql.VarChar`, `sql.Decimal`, `sql.Xml`).
- **Control de acceso en dos niveles:** La capa de aplicación valida sesiones con tokens firmados mediante HMAC-SHA256 y la Matriz ACL, mientras que SQL Server refuerza el **principio de mínimo privilegio** mediante cuatro roles diferenciados (`rl_superadmin`, `rl_admin_municipal`, `rl_fiscalizador`, `rl_comerciante`) con sentencias `GRANT` y `DENY` explícitas.

**Justificación, ventajas y limitaciones:** Esta arquitectura resulta técnicamente idónea porque resuelve la concurrencia en el motor relacional, permite interoperar con otros sistemas municipales mediante **JSON** (para clientes web/móviles) y **XML** (para intercambio institucional formal) y facilita el mantenimiento independiente de cada capa. Su principal limitación actual es el despliegue en un único servidor local (punto único de fallo), riesgo que se mitiga con la política de respaldos `FULL/DIFF/LOG` y que puede escalarse sin modificar el código de negocio hacia una arquitectura distribuida o en la nube con balanceador de carga y HTTPS.

---

## 11. Diseño de la Base de Datos

### 11.1 Modelo Entidad-Relación (ER)
El modelo conceptual representa las entidades nucleares de la gestión de ferias temporales en Huamanga, abarcando el control de acceso (roles, permisos y usuarios), el catastro territorial (ferias, vías, sectores y puestos), el ciclo operativo (comerciantes, reservas, pagos TUPA e infracciones) y la trazabilidad de auditoría.

```mermaid
erDiagram
    ROLES ||--o{ USUARIOS : "asigna"
    ROLES ||--o{ MATRIZ_ACL_ROL : "define"
    PERMISOS ||--o{ MATRIZ_ACL_ROL : "conforma"
    USUARIOS ||--o| FUNCIONARIOS_PERFIL : "detalla"
    USUARIOS ||--o| COMERCIANTES : "empadrona"

    FERIAS ||--o{ SECTORES : "organiza"
    VIAS ||--o{ SECTORES : "aloja"
    SECTORES ||--o{ PUESTOS : "contiene"

    COMERCIANTES ||--o{ RESERVAS : "solicita"
    PUESTOS ||--o{ RESERVAS : "asigna"
    RESERVAS ||--o| PAGOS_TUPA : "genera"
    USUARIOS ||--o{ PAGOS_TUPA : "concilia"

    PUESTOS ||--o{ ACTAS_INFRACCION : "registra"
    USUARIOS ||--o{ ACTAS_INFRACCION : "emite"
    INFRACCIONES_CATALOGO ||--o{ ACTAS_INFRACCION : "tipifica"
```
*Figura 11.1. Modelo Entidad-Relación del sistema FeriaSegura Huamanga (complementado por las tablas independientes de auditoría).*

### 11.2 Modelo Relacional
El modelo relacional traduce las entidades conceptuales en **16 tablas físicas** distribuidas en cuatro esquemas funcionales, detallando sus claves primarias (`PK`), claves foráneas (`FK`), claves únicas (`UK`) y tipos de datos en SQL Server:

```mermaid
erDiagram
    seguridad_roles {
        INT id_rol PK
        VARCHAR nombre_rol UK
        VARCHAR descripcion
        DATETIME2 creado_en
    }
    seguridad_permisos {
        INT id_permiso PK
        VARCHAR modulo
        VARCHAR clave_permiso UK
        VARCHAR nombre
    }
    seguridad_matriz_acl_rol {
        INT id_rol PK,FK
        INT id_permiso PK,FK
        BIT estado_switch
        VARCHAR modificado_por
    }
    seguridad_usuarios {
        INT id_usuario PK
        VARCHAR identificador UK
        VARCHAR tipo_identificador
        VARCHAR password_hash
        VARCHAR nombres
        VARCHAR apellidos
        INT id_rol FK
        BIT activo
    }
    seguridad_funcionarios_perfil {
        INT id_funcionario PK
        INT id_usuario FK,UK
        VARCHAR codigo_institucional UK
        VARCHAR area_municipal
        VARCHAR cargo
    }
    catastro_ferias {
        INT id_feria PK
        VARCHAR nombre
        VARCHAR ordenanza_municipal
        DATE fecha_inicio
        DATE fecha_fin
        BIT activa
        BIT publicada
    }
    catastro_vias {
        INT id_via PK
        VARCHAR nombre_via
        VARCHAR tipo_via
        DECIMAL ancho_total_m
        DECIMAL ancho_evacuacion_libre_m
    }
    catastro_sectores {
        INT id_sector PK
        INT id_feria FK
        INT id_via FK
        VARCHAR nombre_sector
        VARCHAR giro_comercial
    }
    catastro_puestos {
        INT id_puesto PK
        INT id_sector FK
        VARCHAR codigo_puesto UK
        DECIMAL precio_tupa
        VARCHAR tipo_espacio
        VARCHAR estado
    }
    operaciones_comerciantes {
        INT id_comerciante PK
        INT id_usuario FK,UK
        CHAR dni UK
        VARCHAR telefono
        VARCHAR direccion
        VARCHAR giro_comercial
    }
    operaciones_reservas {
        INT id_reserva PK
        INT id_comerciante FK
        INT id_puesto FK
        DATETIME2 fecha_reserva
        DATETIME2 fecha_vencimiento_24h
        VARCHAR estado_reserva
    }
    operaciones_pagos_tupa {
        INT id_pago PK
        INT id_reserva FK,UK
        VARCHAR numero_recibo UK
        DECIMAL monto
        VARCHAR estado_pago
        INT validado_por FK
    }
    operaciones_infracciones_catalogo {
        INT id_infraccion PK
        VARCHAR codigo_infraccion UK
        VARCHAR tipo_infraccion
        VARCHAR gravedad
        VARCHAR base_legal
    }
    operaciones_actas_infraccion {
        INT id_acta PK
        VARCHAR numero_acta UK
        INT id_puesto FK
        INT id_fiscalizador FK
        INT id_infraccion FK
        NVARCHAR observacion
        DATETIME2 fecha_hora
    }
    auditoria_seguridad {
        INT id_auditoria PK
        VARCHAR usuario_responsable
        VARCHAR accion
        NVARCHAR detalle
        DATETIME2 fecha_hora
    }
    auditoria_operaciones {
        BIGINT id_evento PK
        VARCHAR tabla_afectada
        VARCHAR operacion
        VARCHAR clave_registro
        NVARCHAR usuario_sql
        NVARCHAR datos_anteriores_json
        NVARCHAR datos_nuevos_json
        DATETIME2 fecha_evento
    }

    seguridad_roles ||--o{ seguridad_usuarios : "id_rol"
    seguridad_roles ||--o{ seguridad_matriz_acl_rol : "id_rol"
    seguridad_permisos ||--o{ seguridad_matriz_acl_rol : "id_permiso"
    seguridad_usuarios ||--o| seguridad_funcionarios_perfil : "id_usuario"
    seguridad_usuarios ||--o| operaciones_comerciantes : "id_usuario"
    catastro_ferias ||--o{ catastro_sectores : "id_feria"
    catastro_vias ||--o{ catastro_sectores : "id_via"
    catastro_sectores ||--o{ catastro_puestos : "id_sector"
    operaciones_comerciantes ||--o{ operaciones_reservas : "id_comerciante"
    catastro_puestos ||--o{ operaciones_reservas : "id_puesto"
    operaciones_reservas ||--o| operaciones_pagos_tupa : "id_reserva"
    seguridad_usuarios ||--o{ operaciones_pagos_tupa : "validado_por"
    catastro_puestos ||--o{ operaciones_actas_infraccion : "id_puesto"
    seguridad_usuarios ||--o{ operaciones_actas_infraccion : "id_fiscalizador"
    operaciones_infracciones_catalogo ||--o{ operaciones_actas_infraccion : "id_infraccion"
```
*Figura 11.2. Modelo relacional completo de FeriaSeguraDB con claves PK, FK, UK y tipos de datos T-SQL.*

- **Esquema `seguridad`:**
  - `seguridad.roles` (**PK:** `id_rol`; `UQ:` `nombre_rol`)
  - `seguridad.permisos` (**PK:** `id_permiso`; `UQ:` `clave_permiso`)
  - `seguridad.matriz_acl_rol` (**PK:** `id_rol, id_permiso`; **FK:** `id_rol → roles`, `id_permiso → permisos`)
  - `seguridad.usuarios` (**PK:** `id_usuario`; **FK:** `id_rol → roles`; `UQ:` `identificador`)
  - `seguridad.funcionarios_perfil` (**PK:** `id_funcionario`; **FK/UQ:** `id_usuario → usuarios`; `UQ:` `codigo_institucional`)
- **Esquema `catastro`:**
  - `catastro.ferias` (**PK:** `id_feria`)
  - `catastro.vias` (**PK:** `id_via`)
  - `catastro.sectores` (**PK:** `id_sector`; **FK:** `id_feria → ferias`, `id_via → vias`)
  - `catastro.puestos` (**PK:** `id_puesto`; **FK:** `id_sector → sectores`; `UQ:` `codigo_puesto`)
- **Esquema `operaciones`:**
  - `operaciones.comerciantes` (**PK:** `id_comerciante`; **FK/UQ:** `id_usuario → usuarios`; `UQ:` `dni`)
  - `operaciones.reservas` (**PK:** `id_reserva`; **FK:** `id_comerciante → comerciantes`, `id_puesto → puestos`)
  - `operaciones.pagos_tupa` (**PK:** `id_pago`; **FK/UQ:** `id_reserva → reservas`; **FK:** `validado_por → usuarios`; `UQ:` `numero_recibo`)
  - `operaciones.infracciones_catalogo` (**PK:** `id_infraccion`; `UQ:` `codigo_infraccion`)
  - `operaciones.actas_infraccion` (**PK:** `id_acta`; **FK:** `id_puesto → puestos`, `id_fiscalizador → usuarios`, `id_infraccion → infracciones_catalogo`; `UQ:` `numero_acta`)
- **Esquema `auditoria`:**
  - `auditoria.auditoria_seguridad` (**PK:** `id_auditoria`)
  - `auditoria.auditoria_operaciones` (**PK:** `id_evento`)

### 11.3 Normalización (1FN, 2FN y 3FN)
El diseño lógico fue verificado rigurosamente hasta la **Tercera Forma Normal (3FN)** para eliminar redundancias y anomalías de actualización:

- **Primera Forma Normal (1FN):** Todas las columnas almacenan valores atómicos indivisibles y cada tabla posee una clave primaria única. Por ejemplo, en `seguridad.usuarios` se separan `nombres` y `apellidos`, y en `catastro.puestos` se separan `ancho_m`, `largo_m` y `area_m2` como atributos numéricos independientes.
- **Segunda Forma Normal (2FN):** En las relaciones muchos-a-muchos materializadas con clave primaria compuesta, como `seguridad.matriz_acl_rol (id_rol, id_permiso)`, todos los atributos no clave (`estado_switch`, `modificado_por`, `actualizado_en`) dependen funcionalmente de la clave completa y no de uno solo de sus componentes.
- **Tercera Forma Normal (3FN):** Se eliminaron todas las dependencias transitivas entre atributos no clave:
  - La información personal del ciudadano (`nombres`, `apellidos`, `email`) reside exclusivamente en `seguridad.usuarios` y no se duplica en `operaciones.comerciantes` ni en `seguridad.funcionarios_perfil`.
  - Los atributos normativos de las vías (`tipo_via`, `ancho_evacuacion_libre_m`) se desacoplan en `catastro.vias` y los de ordenanza en `catastro.ferias`, evitando repetirlos en cada puesto.
  - La tipificación legal y gravedad de las faltas se centraliza en `operaciones.infracciones_catalogo`, evitando inconsistencias textuales en `operaciones.actas_infraccion`.

### 11.4 Diccionario de Datos
La Tabla 11.1 resume las 16 tablas físicas implementadas en `FeriaSeguraDB`, especificando su propósito, clave primaria y principales reglas de integridad.

| N.º | Esquema y Tabla | Descripción Funcional | Clave Primaria | Claves Foráneas y Restricciones Principales |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `seguridad.roles` | Catálogo de perfiles municipales | `id_rol` | `UQ(nombre_rol)` |
| 2 | `seguridad.permisos` | Capacidades atómicas de la Matriz ACL | `id_permiso` | `UQ(clave_permiso)` |
| 3 | `seguridad.matriz_acl_rol` | Estado ON/OFF de cada permiso por rol | `(id_rol, id_permiso)` | `FK(roles)`, `FK(permisos)` |
| 4 | `seguridad.usuarios` | Cuentas de acceso (DNI o código institucional) | `id_usuario` | `FK(roles)`, `UQ(identificador)`, `CHK(tipo_identificador)` |
| 5 | `seguridad.funcionarios_perfil` | Datos de área y cargo de funcionarios | `id_funcionario` | `UQ/FK(usuarios)`, `UQ(codigo_institucional)` |
| 6 | `catastro.ferias` | Ferias temporales autorizadas por ordenanza | `id_feria` | `CHK(fecha_fin >= fecha_inicio)` |
| 7 | `catastro.vias` | Arterias viales con corredor CENEPRED ≥ 3 m | `id_via` | `CHK(tipo_via)`, `CHK(ancho_evacuacion_libre_m >= 3.00)` |
| 8 | `catastro.sectores` | Zonificación por giro comercial dentro de la feria | `id_sector` | `FK(ferias)`, `FK(vias)` |
| 9 | `catastro.puestos` | Puestos feriales 2.00 × 2.00 m y geometría | `id_puesto` | `FK(sectores)`, `UQ(codigo_puesto)`, `CHK(2x2 m)`, `CHK(estado)` |
| 10 | `operaciones.comerciantes` | Fichas de empadronamiento ciudadano | `id_comerciante` | `UQ/FK(usuarios)`, `UQ(dni)`, `CHK(8 dígitos)`, `CHK(giro_comercial)` |
| 11 | `operaciones.reservas` | Reservas con vencimiento a 24 horas | `id_reserva` | `FK(comerciantes)`, `FK(puestos)`, `CHK(estado_reserva)` |
| 12 | `operaciones.pagos_tupa` | Comprobantes de pago por uso de vía | `id_pago` | `UQ/FK(reservas)`, `UQ(numero_recibo)`, `FK(usuarios)`, `CHK(monto > 0)` |
| 13 | `operaciones.infracciones_catalogo` | Tipificación oficial de faltas municipales | `id_infraccion` | `UQ(codigo_infraccion)`, `CHK(gravedad)` |
| 14 | `operaciones.actas_infraccion` | Actas emitidas en campo con evidencia | `id_acta` | `UQ(numero_acta)`, `FK(puestos)`, `FK(usuarios)`, `FK(infracciones_catalogo)` |
| 15 | `auditoria.auditoria_seguridad` | Bitácora de inicios de sesión y cambios ACL | `id_auditoria` | Tabla inmutable (`DENY UPDATE, DELETE`) |
| 16 | `auditoria.auditoria_operaciones` | Trazabilidad JSON de cambios en tablas críticas | `id_evento` | `CHK(operacion IN ('INSERT','UPDATE','DELETE'))` |

*Tabla 11.1. Diccionario consolidado de tablas de FeriaSeguraDB.*

---

## 12. Implementación en SQL Server

### 12.1. Base de datos
La implementación física se realizó sobre **Microsoft SQL Server** en la instancia local `DESKTOP-RIAPIFU\ABD_GRUPO2`, creando la base de datos **`FeriaSeguraDB`** mediante el script `01_crear_bd_y_esquemas.sql`. Como decisión administrativa clave para garantizar la continuidad operativa (`RC-08`), la base de datos fue configurada en modelo de recuperación **`FULL`**, lo cual habilita la cadena completa de respaldos (completo, diferencial y de registro de transacciones) y permite recuperaciones ante fallos con pérdida mínima de datos.

```sql
USE master;
GO
CREATE DATABASE FeriaSeguraDB;
GO
ALTER DATABASE FeriaSeguraDB SET RECOVERY FULL;
GO
```

### 12.2. Esquemas

- **`seguridad`:** Aloja las tablas de autenticación, roles, permisos, Matriz ACL y perfiles de funcionarios.
- **`catastro`:** Concentra las entidades territoriales de ferias, vías, sectores y puestos reglamentarios.
- **`operaciones`:** Gestiona las entidades transaccionales de empadronamiento, reservas, pagos TUPA e infracciones.
- **`auditoria`:** Aísla las bitácoras de seguridad y trazabilidad en JSON con políticas de solo inserción (`DENY UPDATE, DELETE`).

```sql
USE FeriaSeguraDB;
GO
CREATE SCHEMA seguridad;
GO
CREATE SCHEMA catastro;
GO
CREATE SCHEMA operaciones;
GO
CREATE SCHEMA auditoria;
GO
```

### 12.3. Tablas
Se implementaron **16 tablas físicas** en `02_tablas_y_restricciones.sql` (superando ampliamente el mínimo exigido de 8 tablas relacionadas), utilizando tipos de datos nativos de T-SQL seleccionados por precisión y eficiencia: `INT IDENTITY(1,1)` para claves subrogadas, `CHAR(8)` para DNI de longitud exacta, `DECIMAL(6,2)` para importes TUPA sin errores de redondeo flotante, `DATETIME2(0)` en UTC para sellos de tiempo, `BIT` para estados booleanos y `NVARCHAR(MAX)` para geometría de planos y trazabilidad JSON. Posteriormente, el script `03_datos_iniciales.sql` pobló los catálogos base (4 roles, 14 permisos, 5 usuarios semilla, feria `OM-045-2026-MPH`, 2 vías, 3 sectores, 7 puestos, 2 comerciantes y 5 infracciones tipificadas).

### 12.4. Restricciones
La integridad de los datos se protege directamente en el motor SQL Server mediante cuatro tipos de restricciones declarativas:

- **Claves Primarias (`PRIMARY KEY CLUSTERED`):** Definidas en las 16 tablas (`PK_roles`, `PK_usuarios`, `PK_puestos`, `PK_reservas`, entre otras), incluyendo la clave compuesta `(id_rol, id_permiso)` en `seguridad.matriz_acl_rol`.
- **Claves Foráneas (`FOREIGN KEY`):** Aseguran la integridad referencial entre todos los esquemas (por ejemplo, `FK_reservas_comerciante`, `FK_reservas_puesto`, `FK_pagos_reserva`, `FK_actas_infraccion`).
- **Restricciones de Unicidad (`UNIQUE`):** Garantizan valores irrepetibles en identificadores críticos como `identificador` de usuario, `dni` de comerciante, `codigo_puesto`, `numero_recibo` TUPA y `numero_acta`.
- **Restricciones de Dominio (`CHECK` y `DEFAULT`):** Validan reglas municipales a nivel de motor, como el formato estricto de 8 dígitos numéricos del DNI (`dni NOT LIKE '%[^0-9]%' AND LEN(dni) = 8`), el corredor libre de evacuación CENEPRED (`ancho_evacuacion_libre_m >= 3.00`), las dimensiones reglamentarias de los puestos (`2.00 × 2.00 m`), importes positivos (`monto > 0`) y catálogos cerrados de estados.

### 12.5. Índices y objetos programables
Para optimizar las consultas frecuentes y reforzar reglas de negocio críticas a nivel físico, se implementaron **7 índices non-clustered** justificados:

| Índice | Tabla | Tipo y Propósito Técnico |
| :--- | :--- | :--- |
| `UQ_reservas_un_puesto_activo_comerciante` | `operaciones.reservas` | **Índice único filtrado (`WHERE estado_reserva IN (...)`):** impone a nivel físico la regla anti-acaparamiento (máximo 1 puesto activo por comerciante). |
| `UQ_reservas_un_comerciante_activo_puesto` | `operaciones.reservas` | **Índice único filtrado:** impide la doble adjudicación simultánea de un mismo puesto. |
| `IX_puestos_sector_estado` | `catastro.puestos` | **Covering Index (`INCLUDE (codigo_puesto, precio_tupa)`):** resuelve la consulta de puestos disponibles por sector mediante `Index Seek` sin *Key Lookup*. |
| `IX_sectores_feria` | `catastro.sectores` | Acelera los `JOIN` de consulta catastral filtrados por feria. |
| `IX_pagos_tupa_estado` | `operaciones.pagos_tupa` | **Covering Index (`INCLUDE (id_reserva, monto, numero_recibo)`):** optimiza la bandeja de conciliación y el cálculo de recaudación. |
| `IX_actas_puesto_fecha` | `operaciones.actas_infraccion` | Optimiza el historial cronológico descendente de fiscalización por puesto. |
| `IX_auditoria_operaciones_tabla_fecha` | `auditoria.auditoria_operaciones` | Acelera las búsquedas de auditoría filtradas por tabla y ordenadas por fecha reciente. |

*Tabla 12.1. Índices non-clustered implementados y su justificación.*

En cuanto a los **objetos programables**, `FeriaSeguraDB` integra un total de **17 objetos del lado del servidor** (detallados en la Sección 13): **4 vistas** operativas y gerenciales, **8 procedimientos almacenados** (4 transaccionales ACID y 4 de integración nativa XML/JSON del Grupo 10), **2 funciones escalares** financieras y **3 triggers `AFTER`** de integridad y auditoría inmutable.

---

## 13. Programación del Lado del Servidor

Para que las reglas más importantes del negocio municipal se cumplan siempre —sin importar desde qué pantalla, usuario o servicio externo se acceda a la base de datos—, la lógica principal se programó directamente dentro de SQL Server mediante vistas, procedimientos almacenados, funciones y triggers. Centralizar estas reglas en el servidor evita duplicar código en la aplicación, reduce el tráfico de red y garantiza que ningún registro inválido entre a las tablas. Además, todos los objetos fueron escritos para trabajar directamente sobre conjuntos de registros (sin usar cursores), logrando respuestas rápidas y estables.

### 13.1. Vistas (`04_vistas_y_funciones.sql`)
Las vistas funcionan como consultas guardadas que reúnen información de varias tablas en un solo resultado ordenado y listo para consumir desde la aplicación o desde SSMS. De este modo, el desarrollador y los usuarios de reportes no necesitan escribir múltiples uniones (`JOIN`) cada vez que consultan datos, y además se puede otorgar permiso de lectura únicamente sobre la vista sin exponer directamente las tablas base. Se crearon **4 vistas**:

1. **`catastro.vw_puestos_disponibles`:** Muestra únicamente los puestos que están libres (`DISPONIBLE`) dentro de ferias activas, indicando su sector, calle, tipo de vía y ordenanza municipal. Es la vista que alimenta el catálogo de puestos libres que ven los comerciantes al postular.
2. **`operaciones.vw_reporte_consolidado_sectores`:** Resume por cada sector cuántos puestos están ocupados, libres o bloqueados, calcula el porcentaje de ocupación (protegido con `NULLIF` para evitar errores de división entre cero cuando un sector aún no tiene puestos), suma el dinero TUPA ya aprobado y cuenta las actas de infracción emitidas.
3. **`operaciones.vw_recaudacion_tupa`:** Reúne cada comprobante de pago TUPA junto con el DNI y nombre del comerciante, el código del puesto reservado y el funcionario que validó el recibo, facilitando la bandeja de conciliación del administrador municipal.
4. **`operaciones.vw_infracciones_activas`:** Lista todas las actas de infracción registradas en campo, combinando la tabla de actas con el catálogo legal para mostrar la gravedad de la falta, su base legal, el puesto intervenido y el fiscalizador responsable.

```sql
-- Ejemplo de consumo directo de la vista gerencial
SELECT nombre_sector, total_puestos, puestos_ocupados, porcentaje_ocupacion, recaudacion_tupa_soles
FROM operaciones.vw_reporte_consolidado_sectores;
```

### 13.2. Procedimientos almacenados (`05_procedimientos_transaccionales.sql` y `06_integracion_xml_json.sql`)
Los procedimientos almacenados agrupan operaciones completas que modifican o intercambian datos de forma controlada. Al usar procedimientos en lugar de enviar sentencias sueltas desde la aplicación, se protege el sistema contra inyección SQL, se validan las reglas de negocio antes de escribir en las tablas y se asegura que, si ocurre un fallo a mitad del proceso, todo se revierta limpiamente (`ROLLBACK`). Se implementaron **8 procedimientos** divididos en dos grupos:

- **Operaciones principales del sistema (4 procedimientos transaccionales):**
  1. **`operaciones.sp_registrar_reserva_puesto`:** Registra la reserva de un puesto con vencimiento a 24 horas y cambia el estado del puesto a `RESERVADO` en una sola operación protegida. Bloquea temporalmente la fila del puesto para que, si dos comerciantes intentan reservar el mismo espacio en el mismo segundo —o si el comerciante ya tiene otro puesto activo—, la segunda solicitud sea rechazada de forma controlada sin duplicar asignaciones.
  2. **`operaciones.sp_registrar_pago_tupa`:** Verifica que la reserva esté pendiente de pago, guarda el número de recibo, el monto y la imagen del comprobante, y actualiza automáticamente la reserva a `PAGO_EN_REVISION`.
  3. **`operaciones.sp_conciliar_pago_tupa`:** Usado por el administrador municipal para aprobar (`CONCILIADO`) u observar (`OBSERVADO`) un pago. Si el pago es aprobado, autoriza en el mismo paso tanto la reserva como el puesto; si es observado, devuelve la reserva a `PENDIENTE_PAGO` registrando el motivo.
  4. **`operaciones.sp_emitir_acta_infraccion`:** Comprueba que el código de falta exista en el catálogo municipal y registra el acta de infracción levantada en vía pública junto con la observación y la foto de evidencia.

- **Intercambio de datos en JSON y XML — Especialización Grupo 10 (4 procedimientos):**
  5. **`operaciones.sp_exportar_padron_json`:** Genera el padrón completo de comerciantes, incluyendo sus reservas y pagos anidados, directamente en formato **JSON** desde SQL Server (`FOR JSON PATH`).
  6. **`operaciones.sp_exportar_padron_xml`:** Exporta el mismo padrón en formato **XML** estructurado (`FOR XML PATH`), listo para compartirlo con otras áreas municipales o entidades públicas.
  7. **`operaciones.sp_importar_comerciantes_json`:** Permite cargar varios comerciantes en una sola operación a partir de un arreglo **JSON** (`OPENJSON`), creando automáticamente tanto su cuenta de acceso como su ficha de empadronamiento sin duplicar DNIs existentes.
  8. **`operaciones.sp_importar_actas_xml`:** Recibe un documento **XML** con actas levantadas en campo, lee cada nodo mediante `.nodes()` y `.value()`, y las inserta en bloque dentro de una transacción.

```sql
-- Ejemplo de ejecución del procedimiento de reserva de puesto
DECLARE @nueva_reserva INT;
EXEC operaciones.sp_registrar_reserva_puesto
    @id_comerciante = 1,
    @id_puesto = 1,
    @id_reserva_out = @nueva_reserva OUTPUT;
SELECT @nueva_reserva AS id_reserva_creada;
```

### 13.3. Funciones (`04_vistas_y_funciones.sql`)
Las funciones escalares encapsulan cálculos puntuales que se necesitan en varios reportes o pantallas, devolviendo siempre un único valor exacto y evitando que la misma fórmula tenga que repetirse en distintos lugares. Se implementaron **2 funciones**:

1. **`operaciones.fn_calcular_recaudacion_feria(@id_feria)`:** Recibe el código de una feria y suma todos los pagos TUPA que ya fueron aprobados (`CONCILIADO`) en los puestos pertenecientes a esa feria. Si aún no hay pagos aprobados, devuelve `0.00` en lugar de `NULL`.
2. **`operaciones.fn_monto_pendiente_reserva(@id_reserva)`:** Compara el precio TUPA asignado al puesto contra los pagos aprobados de esa reserva para indicar cuánto saldo falta cancelar; si el pago ya está cubierto, devuelve `0.00`.

```sql
-- Ejemplo de uso de las funciones escalares en una consulta
SELECT
    operaciones.fn_calcular_recaudacion_feria(1) AS recaudacion_feria_actual,
    operaciones.fn_monto_pendiente_reserva(1)    AS saldo_pendiente_reserva_1;
```

### 13.4. Triggers y reglas implementadas (`07_auditoria_y_triggers.sql`)
Los triggers son reglas automáticas que SQL Server dispara inmediatamente después de insertar, actualizar o eliminar registros en tablas clave. No se crearon triggers de relleno; los **3 triggers** implementados responden a necesidades reales de control operativo y trazabilidad legal:

1. **`operaciones.trg_liberar_puesto_reserva_cancelada`:** Cuando una reserva cambia a estado `VENCIDA` o `CANCELADA`, este trigger actualiza automáticamente el puesto asociado en `catastro.puestos` y lo vuelve a poner `DISPONIBLE` para que otro comerciante pueda postular. Incluye una protección para nunca liberar puestos que hayan sido marcados como `BLOQUEADO` por seguridad.
2. **`operaciones.trg_auditoria_pagos_tupa`:** Cada vez que alguien registra, modifica o intenta borrar un pago TUPA, el trigger guarda automáticamente una copia exacta de los datos anteriores y de los datos nuevos en formato JSON dentro de `auditoria.auditoria_operaciones`, junto con la fecha y el usuario de SQL Server que ejecutó la acción.
3. **`operaciones.trg_auditoria_actas_infraccion`:** Aplica el mismo control automático sobre `operaciones.actas_infraccion`, garantizando que exista respaldo permanente e inalterable de toda acta emitida o modificada durante las inspecciones municipales.

| Objeto | Tipo | Propósito Principal |
| :--- | :--- | :--- |
| `catastro.vw_puestos_disponibles` | Vista | Lista puestos libres en ferias activas |
| `operaciones.vw_reporte_consolidado_sectores` | Vista | Indicadores de ocupación, recaudación y actas por sector |
| `operaciones.vw_recaudacion_tupa` | Vista | Bandeja de conciliación de comprobantes TUPA |
| `operaciones.vw_infracciones_activas` | Vista | Detalle de actas de infracción y su base legal |
| `operaciones.sp_registrar_reserva_puesto` | Procedimiento | Reserva concurrente con control de duplicados y `ROLLBACK` |
| `operaciones.sp_registrar_pago_tupa` | Procedimiento | Registro de comprobante TUPA del comerciante |
| `operaciones.sp_conciliar_pago_tupa` | Procedimiento | Aprobación u observación de pago y autorización de puesto |
| `operaciones.sp_emitir_acta_infraccion` | Procedimiento | Registro validado de actas de fiscalización |
| `operaciones.sp_exportar_padron_json` / `_xml` | Procedimientos | Exportación nativa del padrón en JSON y XML (Grupo 10) |
| `operaciones.sp_importar_comerciantes_json` / `actas_xml` | Procedimientos | Carga masiva desde JSON (`OPENJSON`) y XML (`.nodes()`) |
| `operaciones.fn_calcular_recaudacion_feria` / `fn_monto_pendiente_reserva` | Funciones | Cálculos financieros reutilizables de recaudación y saldo |
| `operaciones.trg_liberar_puesto_reserva_cancelada` | Trigger | Liberación automática de puestos al vencer/cancelar reserva |
| `operaciones.trg_auditoria_pagos_tupa` / `trg_auditoria_actas_infraccion` | Triggers | Registro automático de auditoría antes/después en JSON |

*Tabla 13.1. Resumen de los 17 objetos programables implementados en FeriaSeguraDB.*
