# Guía de Ejecución, Pruebas y Defensa — FeriaSegura (IS-382 | Grupo 10)

## 1. Instalación de la Base de Datos en SQL Server

En tu PC (`DESKTOP-RIAPIFU\ABD_GRUPO2`) o en cualquier otra PC con SQL Server:

```powershell
.\database\sqlserver\instalar_bd.ps1
```

Esto ejecuta en orden los scripts `01_` al `08_` en `database/sqlserver/`.

---

## 2. Configuración del Backend Multinivel

1. Copia `.env.example` a `.env`:
   ```powershell
   copy .env.example .env
   ```
2. Edita `.env` y coloca tu `DB_SERVER` (`DESKTOP-RIAPIFU\ABD_GRUPO2`), `DB_USER` (`fsh_superadmin_login` o `sa`) y `DB_PASSWORD`.
3. Inicia la API REST multinivel:
   ```powershell
   npm start
   ```

---

## 3. Pruebas de la Especialización Grupo 10 (JSON y XML)

### 3.1 Verificar salud y conexión a SQL Server
- JSON: `http://localhost:3000/api/v1/health`
- XML: `http://localhost:3000/api/v1/health?formato=xml`

### 3.2 Exportación nativa desde SQL Server (`FOR JSON PATH` y `FOR XML PATH`)
- Padrón en **JSON nativo** (SQL Server `FOR JSON PATH`):
  ```powershell
  Invoke-RestMethod "http://localhost:3000/api/v1/integracion/padron?formato=json"
  ```
- Padrón en **XML nativo** (SQL Server `FOR XML PATH`):
  ```powershell
  Invoke-RestMethod "http://localhost:3000/api/v1/integracion/padron?formato=xml"
  ```

### 3.3 Ingesta masiva JSON (`OPENJSON` en SQL Server)
```powershell
$body = '[{"dni":"70112233","nombres":"Lucía","apellidos":"Huamán Paredes","email":"lhuaman@gmail.com","telefono":"966554433","direccion":"Jr. 9 de Diciembre 210","giro_comercial":"ARTESANIAS","condicion_sisfoh":"POBRE"}]'
Invoke-RestMethod -Method Post -Uri "http://localhost:3000/api/v1/integracion/comerciantes/json" -ContentType "application/json" -Body $body
```

### 3.4 Ingesta de Actas en XML (`.nodes()` / `.value()` en SQL Server)
```powershell
$xml = '<actas><acta><numero_acta>ACTA-2026-001</numero_acta><codigo_puesto>MC-ART-01</codigo_puesto><id_fiscalizador>3</id_fiscalizador><codigo_infraccion>INF-DOC-03</codigo_infraccion><observacion>No exhibió credencial QR en inspección.</observacion></acta></actas>'
Invoke-RestMethod -Method Post -Uri "http://localhost:3000/api/v1/integracion/actas/xml" -ContentType "application/xml" -Body $xml
```

### 3.5 Transacción crítica ACID (`sp_registrar_reserva_puesto`)
```powershell
Invoke-RestMethod -Method Post -Uri "http://localhost:3000/api/v1/reservas" -ContentType "application/json" -Body '{"id_comerciante":1,"id_puesto":1}'
```
Si intentas reservar el mismo puesto nuevamente o con el mismo comerciante, SQL Server hace `ROLLBACK` y devuelve error controlado (`409 Conflict`).

---

## 4. Respuestas Clave para la Defensa (Sección 7.4 de la Guía)

1. **¿Por qué utilizar API?**  
   Desacopla la capa de presentación (web/móvil) de la base de datos SQL Server, centraliza validaciones, autenticación y reglas de negocio, evita exponer credenciales o el puerto 1433 de SQL Server al cliente y permite interoperabilidad con otros sistemas municipales mediante HTTP/REST.
2. **¿Qué diferencia hay entre JSON y XML?**  
   - **JSON** es más ligero, rápido de parsear y nativo en aplicaciones web/móviles REST (`FOR JSON PATH`, `OPENJSON`).
   - **XML** es más verboso pero soporta esquemas formales (XSD), atributos, espacios de nombres y es el estándar en interoperabilidad gubernamental/SUNAT (`FOR XML PATH`, tipo `XML`, `.nodes()`).
3. **¿Cómo protegieron el servicio?**  
   - Consultas 100% parametrizadas y Stored Procedures (prevención de SQL Injection).
   - Principio de mínimo privilegio en SQL Server con 4 roles (`rl_fsh_superadmin`, `rl_fsh_admin_municipal`, `rl_fsh_fiscalizador`, `rl_fsh_comerciante`) y `DENY` explícito en tablas sensibles.
   - Credenciales fuera del código fuente (`.env`), auditoría inmutable mediante triggers y manejo centralizado de errores sin filtrar trazas internas.
