# Guía de Inicio y Trabajo en Equipo (Con Antigravity) — FeriaSegura IS-382 (Grupo 10)

**Repositorio oficial:** https://github.com/aldoyanasupoequivel-ux/FeriaSeguraBASEDEDATOS.git  
**Documentos clave del equipo:**
- Distribución del informe (25 secciones): `docs/DISTRIBUCION_INFORME_IS382_GRUPO10.md`
- Guion de sustentación (8 bloques): `docs/GUION_SUSTENTACION_IS382_GRUPO10.md`
- Comandos de prueba JSON/XML y ACID: `docs/GUIA_PRUEBAS_IS382_GRUPO10.md`

---

## 1. Requisitos previos en tu PC (Windows)
1. **Node.js 18+** (`node -v`) y **Git** (`git --version`).
2. **SQL Server** (Developer o Express) + **SSMS** (SQL Server Management Studio).
3. **Antigravity** abierto en la carpeta del proyecto clonado.

---

## 2. Clonar el repositorio e instalar dependencias
Abre PowerShell o la terminal de Antigravity y ejecuta:

```powershell
git clone https://github.com/aldoyanasupoequivel-ux/FeriaSeguraBASEDEDATOS.git
cd FeriaSeguraBASEDEDATOS
npm install
```

---

## 3. Levantar `FeriaSeguraDB` en tu propio SQL Server / SSMS

### Paso A: Habilitar TCP/IP (solo se hace una vez en tu PC)
1. Abre **Administrador de configuración de SQL Server** (*SQL Server Configuration Manager*).
2. En **Configuración de red de SQL Server** → **Protocolos de tu instancia** → clic derecho en **TCP/IP** → **Habilitar**.
3. En **Servicios de SQL Server**:
   - Inicia **SQL Server Browser** (si tu servidor tiene instancia nombrada como `TU_PC\SQLEXPRESS` o `TU_PC\INSTANCIA`).
   - **Reinicia** el servicio principal de **SQL Server**.

### Paso B: Ejecutar los scripts T-SQL
Abre **SSMS** con tu usuario `sa` y ejecuta en orden los scripts de la carpeta `database/sqlserver/`:
1. `01_crear_bd_y_esquemas.sql`
2. `02_tablas_y_restricciones.sql`
3. `03_datos_iniciales.sql`
4. `04_vistas_y_funciones.sql`
5. `05_procedimientos_transaccionales.sql`
6. `06_integracion_xml_json.sql`
7. `07_auditoria_y_triggers.sql`
8. `08_seguridad_roles_permisos.sql`
9. `09_backup_y_restore.sql` *(crea los respaldos `FULL`, `DIFF` y `LOG`)*
10. `10_mantenimiento_y_diagnostico.sql` *(integridad, estadísticas y plan de ejecución)*

*(Opcional: también puedes ejecutar del `01` al `08` en un solo paso con `.\database\sqlserver\instalar_bd.ps1 -Server "TU_SERVIDOR"`).*

---

## 4. Configurar tu `.env` local y encender el sistema
1. Crea tu archivo `.env` a partir de la plantilla:
   ```powershell
   copy .env.example .env
   ```
2. Edita `.env` y coloca el nombre de **tu** servidor SQL Server (el mismo que ves al abrir SSMS):
   ```env
   PORT=3000
   NODE_ENV=development
   DB_SERVER=TU_PC\TU_INSTANCIA
   DB_DATABASE=FeriaSeguraDB
   DB_USER=superadmin_login
   DB_PASSWORD="Super#2026!"
   DB_ENCRYPT=true
   DB_TRUST_SERVER_CERTIFICATE=true
   ```
   > **Importante:** Mantén las **comillas dobles** en `DB_PASSWORD="Super#2026!"` para que el símbolo `#` no se corte como comentario.
3. Inicia el sistema:
   ```powershell
   npm start
   ```
4. Verifica en tu navegador:
   - Interfaz web: `http://localhost:3000`
   - API REST en JSON: `http://localhost:3000/api/v1/health`
   - API REST en XML: `http://localhost:3000/api/v1/health?formato=xml`
   - Padrón nativo XML: `http://localhost:3000/api/v1/integracion/padron?formato=xml`

### Cuentas de prueba en la web (`http://localhost:3000`)
- `SUPERADMIN`: `superadmin` / `Admin2026#`
- `ADMIN_MUNICIPAL`: `ADM-2026-01` / `Muni2026#`
- `FISCALIZADOR`: `FIS-2026-05` / `Muni2026#`
- `COMERCIANTE`: `45871234` / `Muni2026#`

---

## 5. Cómo trabajar tu parte con Antigravity y Git
1. **Antes de empezar cada sesión**, actualiza tu copia local:
   ```powershell
   git pull origin main
   ```
2. **Trabaja en tu propia rama** para evitar conflictos:
   ```powershell
   git checkout -b informe/tu-nombre
   ```
3. **Qué pedirle a Antigravity** (abre la carpeta del proyecto en Antigravity y dale contexto claro):
   - *"Lee `docs/DISTRIBUCION_INFORME_IS382_GRUPO10.md` y `docs/GUION_SUSTENTACION_IS382_GRUPO10.md`. Soy [Tu Nombre] y quiero redactar mis secciones / preparar mis capturas y consultas SQL de prueba."*
4. **Reglas del repositorio:**
   - **Nunca subas `.env` ni `node_modules/`** (ya están ignorados en `.gitignore`).
   - **No modifiques** `database/sqlserver/01_` a `10_` ni `src/config/sqlServerPool.js` sin coordinar antes con el grupo.
   - Sube tus avances con commits claros:
     ```powershell
     git add .
     git commit -m "docs(informe): avance secciones de [Tu Nombre]"
     git push -u origin informe/tu-nombre
     ```
