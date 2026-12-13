# Distribución del Informe Final — FeriaSegura Huamanga (IS-382 | Grupo 10)

**Curso:** Gestión de Entornos de Bases de Datos (IS-382)  
**Especialización Grupo 10:** XML/JSON, REST y API en arquitectura multinivel con SQL Server  
**Estructura:** 25 secciones obligatorias de la Guía de Proyecto Final (2026-II)  
**Nota:** Esta distribución corresponde únicamente a la redacción del informe final; la exposición tendrá su propia distribución.

---

## 1. Jhover — Contexto, Problema y Análisis (Secciones 1 al 9)

- **1. Portada:** Universidad, facultad, escuela, curso, título del sistema, integrantes, docente y periodo.
- **2. Resumen ejecutivo:** Problema, solución, tecnologías principales y resultado obtenido *(se redacta al final con los resultados consolidados)*.
- **3. Introducción:** Contexto de la organización, problema, importancia y propósito.
- **4. Descripción de la organización:**
  - 4.1 Actividad
  - 4.2 Áreas involucradas
  - 4.3 Usuarios y proceso seleccionado
- **5. Planteamiento del problema:**
  - 5.1 Situación actual
  - 5.2 Causas
  - 5.3 Consecuencias
  - 5.4 Necesidad de información
- **6. Objetivos:**
  - 6.1 Objetivo general
  - 6.2 Objetivos específicos
- **7. Alcance y restricciones:**
  - 7.1 Alcance del sistema
  - 7.2 Restricciones técnicas
- **8. Requerimientos:**
  - 8.1 Requerimientos funcionales
  - 8.2 Requerimientos no funcionales
  - 8.3 Reglas de negocio
  - 8.4 Perfiles de usuario (`SUPERADMIN`, `ADMIN_MUNICIPAL`, `FISCALIZADOR`, `COMERCIANTE`)
- **9. Análisis del proceso:**
  - 9.1 Proceso actual
  - 9.2 Proceso propuesto
  - 9.3 Flujo de actividades

---

## 2. Aldo — Arquitectura, Diseño e Implementación SQL Server (Secciones 10 al 13)

- **10. Arquitectura de la solución:**
  - 10.1 Tipo de arquitectura (multinivel)
  - 10.2 Diagrama de arquitectura
  - 10.3 Diagrama de componentes
  - 10.4 Diagrama de despliegue
  - 10.5 Flujo de datos (transacción crítica)
  - 10.6 Justificación de la arquitectura
- **11. Diseño de la base de datos:**
  - 11.1 Modelo Entidad-Relación (ER)
  - 11.2 Modelo relacional
  - 11.3 Normalización (3FN)
  - 11.4 Diccionario de datos
- **12. Implementación SQL Server:** *(Referencia: scripts `01`, `02` y `03`)*
  - 12.1 Base de datos (`FeriaSeguraDB`) y esquemas (`seguridad`, `catastro`, `operaciones`, `auditoria`)
  - 12.2 Tablas y restricciones (`PK`, `FK`, `UNIQUE`, `CHECK`, `DEFAULT`)
  - 12.3 Índices justificados
- **13. Programación del lado del servidor:** *(Referencia: scripts `04`, `05` y `07`)*
  - 13.1 Vistas (4 vistas)
  - 13.2 Procedimientos almacenados
  - 13.3 Funciones escalares (2 funciones)
  - 13.4 Triggers y reglas implementadas (3 triggers)

---

## 3. Samuel — Seguridad, Transacciones y Cierre (Secciones 14, 15, 23, 24 y 25)

- **14. Seguridad:** *(Referencia: script `08`)*
  - 14.1 Logins, usuarios y roles (`rl_superadmin`, `rl_admin_municipal`, `rl_fiscalizador`, `rl_comerciante`)
  - 14.2 Permisos (`GRANT` / `DENY`)
  - 14.3 Principio de mínimo privilegio y evidencias de acceso permitido/denegado
- **15. Transacciones y concurrencia:** *(Referencia: script `05`)*
  - 15.1 Operación crítica (`operaciones.sp_registrar_reserva_puesto`)
  - 15.2 Propiedades ACID
  - 15.3 Control de errores (`TRY...CATCH`, `COMMIT`/`ROLLBACK`)
  - 15.4 Escenario concurrente (`SERIALIZABLE`, `UPDLOCK`, `HOLDLOCK`)
- **23. Conclusiones y recomendaciones:**
  - 23.1 Conclusiones técnicas
  - 23.2 Recomendaciones de continuidad
- **24. Bibliografía:** Fuentes utilizadas en formato APA.
- **25. Anexos:** Consolidación de scripts T-SQL, capturas, diagramas, evidencias y manual técnico.

---

## 4. Royer — Administración DBA: Backup, Auditoría y Mantenimiento (Secciones 16 al 18)

- **16. Backup y recuperación:** *(Referencia: script `09`)*
  - 16.1 Política de respaldo, RPO (≤ 15 min) y RTO (≤ 30 min)
  - 16.2 Respaldos ejecutados (`FULL`, `DIFF`, `LOG` + `RESTORE VERIFYONLY`)
  - 16.3 Escenario de fallo y restauración comprobada
- **17. Auditoría y trazabilidad:** *(Referencia: script `07`)*
  - Tablas y eventos críticos auditados (`pagos_tupa`, `actas_infraccion`, `auditoria_seguridad`), mecanismo con triggers en JSON y evidencias.
- **18. Mantenimiento y optimización:** *(Referencia: script `10`)*
  - Revisión de integridad (`DBCC CHECKDB`), fragmentación DMV, `ALTER INDEX`, `UPDATE STATISTICS`, `SET STATISTICS IO/TIME` y análisis de plan de ejecución.

---

## 5. Saúl — Especialización Grupo 10, Aplicación, Pruebas y Resultados (Secciones 19 al 22)

- **19. Especialización técnica del grupo (XML/JSON, REST y API multinivel):** *(Referencia: script `06` y `/api/v1/*`)*
  - Integración nativa SQL Server (`FOR JSON PATH`, `FOR XML PATH`, `OPENJSON`, tipo `XML` con `.nodes()`/`.value()`), negociación de contenido, separación por capas y protección de la API.
- **20. Desarrollo de la aplicación:**
  - Interfaz web, conexión a SQL Server mediante `mssql`, operaciones CRUD y reportes gerenciales.
- **21. Pruebas:**
  - Pruebas funcionales, seguridad (accesos permitidos/denegados), transacciones concurrentes, recuperación y especialización JSON/XML.
- **22. Resultados y análisis:**
  - Evidencias consolidadas, comparación técnica JSON vs XML, problemas encontrados durante la migración y soluciones aplicadas.
