# Guion de Sustentación — FeriaSegura Huamanga (IS-382 | Grupo 10)

**Curso:** Gestión de Entornos de Bases de Datos (IS-382)  
**Especialización Grupo 10:** XML/JSON, REST y API en arquitectura multinivel con SQL Server  
**Regla de oro de la exposición:** Todos los bloques técnicos (1 al 7) arrancan desde la **interfaz web (`http://localhost:3000`)** y siguen la trazabilidad completa hasta **SQL Server en SSMS** (`UI → API REST JSON/XML → Servicio/Repositorio mssql → Objeto en SQL Server`).

**Preparación previa (pantalla dividida):**
- **Izquierda:** Navegador (`http://localhost:3000` + pestañas `/api/v1/...`) y VS Code.
- **Derecha:** SSMS conectado a `DESKTOP-RIAPIFU\ABD_GRUPO2` → `FeriaSeguraDB` con las consultas de demo ya abiertas.

---

## Resumen de Asignación

| Bloque | Tema | Responsable | Tiempo aprox. |
| :---: | :--- | :--- | :---: |
| **1** | Introducción, Problema, Diagrama ER, Arquitectura y BD Física | **Jhover** | 3–4 min |
| **2** | Especialización Grupo 10: XML/JSON, REST y API Multinivel | **Saúl** | 4–5 min |
| **3** | Programación del Servidor (Vistas, Funciones, SPs y Triggers) | **Aldo** | 4 min |
| **4** | Transacciones ACID y Concurrencia | **Samuel** | 3 min |
| **5** | Seguridad a Nivel de SGBD (Mínimo Privilegio) | **Royer** | 3 min |
| **6** | Auditoría y Trazabilidad | **Jhover** | 2–3 min |
| **7** | Backup/Restore y Mantenimiento/Diagnóstico | **Saúl** | 3–4 min |
| **8** | Conclusiones, Dificultades y Preguntas Clave | **Aldo** | 2–3 min |

---

## Bloque 1 — Introducción, Problema, Diagrama ER, Arquitectura y BD Física (**Jhover**)
- **Teoría breve:** Contexto de ferias en Huamanga, problema real, **Diagrama ER (3FN)** y **Arquitectura Multinivel (4 capas)**.
- **Demo en vivo (UI → API → SQL Server):**
  1. **Interfaz (`http://localhost:3000`):** Iniciar sesión como `SUPERADMIN` (`superadmin` / `Admin2026#`) y abrir el **Directorio de Usuarios** y el **Catastro de Ferias**.
  2. **API / Código:** Explicar brevemente cómo la vista consulta al servidor Express conectado por `mssql`.
  3. **SQL Server (SSMS):** Mostrar `FeriaSeguraDB` con sus **4 esquemas** (`seguridad`, `catastro`, `operaciones`, `auditoria`), **16 tablas**, `PK`/`FK`/`CHECK`/`UNIQUE` e índices, y ejecutar `SELECT * FROM catastro.ferias;` y `SELECT * FROM seguridad.usuarios;`.

---

## Bloque 2 — Especialización Grupo 10: XML/JSON, REST y API Multinivel (**Saúl**)
- **Teoría precisa:** Por qué usar API REST, diferencias **JSON vs XML**, negociación de contenido y protección del servicio.
- **Demo en vivo (UI → API JSON/XML → SQL Server):**
  1. **Interfaz (`http://localhost:3000`):** Empadronar un comerciante (o mostrar el padrón activo en la web).
  2. **API REST (`/api/v1/*`):** Abrir en el navegador `/api/v1/health` (JSON y `?formato=xml`) y `/api/v1/integracion/padron?formato=json` vs `?formato=xml`, mostrando `apiV1Routes.js` → `feriaSqlRepository.js`.
  3. **SQL Server (SSMS):** Mostrar `06_integracion_xml_json.sql` (`FOR JSON PATH`, `FOR XML PATH`, `OPENJSON`, `.nodes()`), ejecutar una ingesta JSON/XML y comprobar el nuevo registro en `operaciones.comerciantes` o `operaciones.actas_infraccion`.

---

## Bloque 3 — Programación del Servidor: Vistas, Funciones, SPs y Triggers (**Aldo**)
- **Demo en vivo en 4 sub-trazabilidades (UI → API → SQL Server):**
  1. **Vistas:** Abrir **Reporte Consolidado** y **Puestos Disponibles** en la interfaz → trazar hacia `operaciones.vw_reporte_consolidado_sectores` y `catastro.vw_puestos_disponibles` en SSMS (`04_vistas_y_funciones.sql`).
  2. **Funciones:** Desde el monto recaudado/pendiente mostrado en la interfaz → ejecutar en SSMS `SELECT operaciones.fn_calcular_recaudacion_feria(1)` y `fn_monto_pendiente_reserva`.
  3. **Procedimientos Almacenados:** Mostrar cómo la capa `feriaSqlRepository.js` invoca los SPs *set-based* de `05_procedimientos_transaccionales.sql`.
  4. **Triggers:** Desde la interfaz, cancelar/liberar una reserva activa → mostrar `trg_liberar_puesto_reserva_cancelada` (`07_auditoria_y_triggers.sql`) y comprobar en SSMS que `catastro.puestos` cambió automáticamente a `DISPONIBLE`.

---

## Bloque 4 — Transacciones ACID y Concurrencia (**Samuel**)
- **Teoría breve:** Propiedades **ACID**, nivel `SERIALIZABLE`, `UPDLOCK/HOLDLOCK` y `TRY...CATCH` (`COMMIT`/`ROLLBACK`).
- **Demo en vivo (UI → API → SQL Server):**
  1. **Interfaz (`http://localhost:3000`):** Iniciar sesión como `COMERCIANTE` (`45871234` / `Muni2026#`) y seleccionar un puesto disponible para reservar (o disparar `POST /api/v1/reservas`).
  2. **API / SP:** Trazar la llamada hasta `operaciones.sp_registrar_reserva_puesto`.
  3. **SQL Server (SSMS):** Verificar la inserción en `operaciones.reservas` y el cambio a `RESERVADO` en `catastro.puestos`; luego repetir la reserva del mismo puesto para demostrar el `ROLLBACK` controlado (`409 Conflict`).

---

## Bloque 5 — Seguridad a Nivel de SGBD (**Royer**)
- **Teoría breve:** Login, Usuario y Rol en SQL Server; **principio de mínimo privilegio** (`GRANT`/`DENY`) con los 4 roles (`rl_superadmin`, `rl_admin_municipal`, `rl_fiscalizador`, `rl_comerciante`).
- **Demo en vivo (UI → API → SQL Server):**
  1. **Interfaz (`SUPERADMIN`):** Abrir la **Matriz de Acceso (ACL) y trazabilidad de permisos**, activar/revocar un switch en tiempo real y comprobar el cambio en `seguridad.matriz_acl_rol` en SSMS.
  2. **SQL Server (SSMS — `08_seguridad_roles_permisos.sql`):**
     ```sql
     EXECUTE AS USER = 'usr_fiscalizador';
         SELECT * FROM operaciones.vw_infracciones_activas; -- PERMITIDO
         SELECT * FROM operaciones.pagos_tupa;              -- DENEGADO (Error 229)
     REVERT;
     ```

---

## Bloque 6 — Auditoría y Trazabilidad (**Jhover**)
- **Teoría breve:** Bitácoras inmutables (`DENY UPDATE, DELETE ON SCHEMA::auditoria`) en `auditoria_seguridad` y `auditoria_operaciones`.
- **Demo en vivo (UI → API → SQL Server):**
  1. **Interfaz:** Realizar una acción auditable (iniciar sesión, registrar/conciliar un pago TUPA o emitir un acta de infracción) y abrir la **Bitácora de Auditoría** en la web.
  2. **SQL Server (SSMS):** Ejecutar:
     ```sql
     SELECT TOP 5 * FROM auditoria.auditoria_operaciones ORDER BY id_evento DESC;
     SELECT TOP 5 * FROM auditoria.auditoria_seguridad ORDER BY id_auditoria DESC;
     ```
     Mostrando el **antes y después en JSON**, la operación y el usuario SQL registrados automáticamente.

---

## Bloque 7 — Backup/Restore y Mantenimiento/Diagnóstico (**Saúl**)
- **Demo en vivo (UI → SQL Server):**
  1. **Interfaz:** Mostrar los puestos activos en la web (`MC-ART-04`) antes del fallo simulado.
  2. **Backup y Recuperación (`09_backup_y_restore.sql`):** Explicar política (**RPO ≤ 15 min**, **RTO ≤ 30 min**), mostrar respaldos `FULL`/`DIFF`/`LOG` + `RESTORE VERIFYONLY` y demostrar la recuperación tras borrado accidental volviendo a verificar el dato en la interfaz y en SSMS.
  3. **Mantenimiento y Diagnóstico (`10_mantenimiento_y_diagnostico.sql`):** Ejecutar `DBCC CHECKDB`, `UPDATE STATISTICS` y la consulta de puestos disponibles con `SET STATISTICS IO, TIME ON` + **Plan de Ejecución Real (`Ctrl + M`)** demostrando el **Index Seek** de `IX_puestos_sector_estado`.

---

## Bloque 8 — Conclusiones, Dificultades y Preguntas Clave (**Aldo**)
- **Conclusiones técnicas:**
  1. Entorno SQL Server completo y validado (3FN, ACID, mínimo privilegio, auditoría inmutable y respaldo `FULL`).
  2. Arquitectura multinivel con API REST que desacopla la UI de SQL Server y habilita interoperabilidad real en **JSON y XML**.
  3. Trazabilidad comprobada de extremo a extremo en todos los módulos.
- **Dificultades reales encontradas y resueltas:**
  - Migración de sintaxis y esquemas calificados (`seguridad.`, `catastro.`, `operaciones.`, `auditoria.`) hacia T-SQL.
  - Habilitación de TCP/IP y SQL Server Browser para conectar Node.js (`mssql`) a la instancia nombrada local.
  - Validación práctica del mínimo privilegio (bloqueo real de `ALTER TABLE` al login de aplicación).
- **Respuestas rápidas a las 3 preguntas obligatorias (Sección 7.4):**
  1. **¿Por qué utilizar API?** Desacopla cliente y BD, centraliza reglas y validaciones, oculta el puerto/credenciales de SQL Server y permite integrar otros sistemas municipales vía HTTP/REST.
  2. **¿Qué diferencia hay entre JSON y XML?** JSON es más ligero y rápido para web/móvil (`FOR JSON`, `OPENJSON`); XML es más estructurado, soporta atributos/esquemas XSD y es el estándar de intercambio institucional (`FOR XML`, `.nodes()`).
  3. **¿Cómo protegieron el servicio?** Consultas parametrizadas y SPs (cero SQL Injection), mínimo privilegio con 4 roles en SQL Server, credenciales aisladas en `.env`, tokens firmados HMAC y auditoría inmutable.
