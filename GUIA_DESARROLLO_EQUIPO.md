# GUÍA MAESTRA DE DESARROLLO PARA EL EQUIPO
## Proyecto: FeriaSegura Ayacucho Huamanga (FSAH)
**Curso:** Construcción y Evaluación de Software (2026-II)  
**Repositorio Oficial:** `https://github.com/aldoyanasupoequivel-ux/FeriaSegura-Ayacucho-Huamanga.git`  
**Espacio Jira:** `FSAH`

---

> ### ⚠️ REGLAS OBLIGATORIAS PARA TODOS LOS INTEGRANTES:
> 1. **NUNCA hagas `git push` directo a `main`.** Todo cambio entra obligatoriamente mediante un **Pull Request (PR)**.
> 2. Cada integrante es dueño de **UNA historia** en el Sprint 1. Tu nota individual depende de tus ramas, commits y PRs.
> 3. Antes de tocar cualquier código, debes mover tu tarjeta en **Jira a `EN CURSO`**.
> 4. Los nombres de tablas y columnas son **sagrados**: consulta obligatoriamente [`docs/DICCIONARIO_DATOS_FERIASEGURA.md`](./docs/DICCIONARIO_DATOS_FERIASEGURA.md).

---

## 🧭 1. PASO INICIAL: CLONAR Y SINCRONIZAR EL PROYECTO

Abre tu terminal (Git Bash, PowerShell o VS Code) y ejecuta:

```bash
# 1. Clonar el repositorio oficial
git clone https://github.com/aldoyanasupoequivel-ux/FeriaSegura-Ayacucho-Huamanga.git
cd FeriaSegura-Ayacucho-Huamanga

# 2. Asegurarte de estar en la rama main limpia y actualizada
git checkout main
git pull origin main

# 3. Instalar las dependencias de Node.js
npm install
```

---

## 👥 2. ASIGNACIÓN INDIVIDUAL: ¿QUÉ LE TOCA A CADA UNO?

---

### 🟢 EDSON NAIN HUAMAN (`EH`) — Historia `FSAH-5`
* **Tu Historia en Jira:** `FSAH-5: Catastro de vías, sectores comerciales y delimitación de puestos reglamentarios (2x2 m)` (5 Story Points).
* **Tu Rama de Trabajo:**
  ```bash
  git checkout -b feature/FSAH-5-catastro-puestos
  ```
* **Tablas que te pertenecen (Ver Diccionario de Datos):**
  * `ferias`
  * `vias`
  * `sectores`
  * `puestos`
* **Lo que tienes que programar:**
  1. **Base de Datos:** El script `database/02_catastro_puestos.sql` con las tablas de vías, sectores y puestos de medidas exactas de 2.00 m x 2.00 m (4 m²).
  2. **Backend (Endpoints):**
     * `POST /api/catastro/ferias` (Crear feria municipal).
     * `POST /api/catastro/sectores` (Delimitar sector comercial con tope de 15 kW).
     * `POST /api/catastro/puestos/generar-masivo` (Genera los puestos correlativos: ej. `MC-ART-01` al `40`).
     * `PUT /api/catastro/puestos/:id/bloquear` (Bloqueo por hidrantes o seguridad de Defensa Civil).
  3. **Frontend:** Pantalla de visualización de la cuadrícula de puestos mostrando colores por estado:
     * 🟢 Verde: `DISPONIBLE`
     * 🟡 Amarillo: `RESERVADO`
     * 🔴 Rojo: `AUTORIZADO`
     * ⚫ Gris: `BLOQUEADO`
  4. **Pruebas Unitarias (Jest):**
     * Verificar que ningún puesto pueda crearse con dimensiones distintas a 2.00 x 2.00 m.
     * Verificar que el sistema rechace códigos de puesto duplicados en el mismo sector.

---

### 🔵 JHOVER ERICKSON VASQUEZ (`JQ`) — Historia `FSAH-6`
* **Tu Historia en Jira:** `FSAH-6: Empadronamiento digital de comerciantes ambulantes con validación de DNI único` (3 Story Points).
* **Tu Rama de Trabajo:**
  ```bash
  git checkout -b feature/FSAH-6-empadronamiento-dni
  ```
* **Tablas que te pertenecen (Ver Diccionario de Datos):**
  * `comerciantes` (vinculada a `usuarios`).
* **Lo que tienes que programar:**
  1. **Base de Datos:** El script `database/03_empadronamiento.sql` con la tabla `comerciantes` y restricción `UNIQUE` en la columna `dni VARCHAR(8)`.
  2. **Backend (Endpoints):**
     * `POST /api/comerciantes/registro` (Recibe DNI, nombres, apellidos, teléfono, dirección y giro comercial).
     * `GET /api/comerciantes/validar-dni/:dni` (Verifica si el DNI ya está empadronado antes de enviar el formulario).
  3. **Frontend:**
     * Formulario web público y responsivo para el comerciante ambulante.
     * Validación visual inmediata: el input de DNI solo debe aceptar exactamente 8 números.
     * Alerta roja si el DNI ya está registrado.
  4. **Pruebas Unitarias (Jest):**
     * Probar que el registro falle si el DNI tiene 7 o 9 caracteres, o si contiene letras.
     * Probar que el registro falle si se intenta insertar un DNI ya existente (control de duplicidad).

---

### 🟣 ERIK HERNANDO AYALA (`EC`) — Historia `FSAH-7`
* **Tu Historia en Jira:** `FSAH-7: Motor transaccional de reserva de puestos con control de concurrencia y límite de 1 por DNI` (5 Story Points).
* **Tu Rama de Trabajo:**
  ```bash
  git checkout -b feature/FSAH-7-reserva-concurrente
  ```
* **Tablas que te pertenecen (Ver Diccionario de Datos):**
  * `reservas` (conecta `puestos` con `comerciantes`).
* **Lo que tienes que programar:**
  1. **Base de Datos:** El script `database/04_reservas_concurrencia.sql` con el índice único condicional de 1 reserva activa por DNI:
     ```sql
     CREATE UNIQUE INDEX uq_un_puesto_activo_por_comerciante 
     ON reservas (id_comerciante) 
     WHERE estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA');
     ```
  2. **Backend (Endpoint Concurrente):**
     * `POST /api/reservas` (Recibe `id_comerciante` e `id_puesto`).
     * **Obligatorio para la nota:** Utilizar una transacción SQL con bloqueo pesimista:
       `SELECT * FROM puestos WHERE id_puesto = $1 FOR UPDATE;`
       Si el puesto ya fue tomado por otro milisegundos antes, responder con `HTTP 409 Conflict`.
  3. **Frontend:**
     * Botón de "Confirmar Reserva" en el mapa de puestos.
     * Mensaje de éxito con temporizador de 24 horas para pagar la tasa TUPA.
     * Mensaje claro si el puesto acaba de ser ganado por otra persona.
  4. **Pruebas Unitarias y de Concurrencia (Jest):**
     * Simular dos peticiones en paralelo compitiendo por el mismo puesto: una debe dar éxito (200) y la otra debe dar conflicto (409).
     * Probar que un comerciante que ya tiene un puesto no pueda postular a un segundo.

---

### 🟠 ALDO MARCOS YANASUPO (`AE`) — Historia `FSAH-4`
* **Tu Historia en Jira:** `FSAH-4: Autenticación unificada (DNI/Código) y Matriz Dinámica de Control de Acceso (ACL)` (5 Story Points).
* **Tu Rama de Trabajo:**
  ```bash
  git checkout -b feature/FSAH-4-autenticacion-matriz-acl
  ```
* **Tablas que te pertenecen:**
  * `roles`, `permisos`, `matriz_acl_rol`, `usuarios`, `funcionarios_perfil`.
* **Lo que programas:**
  * Script `database/01_seguridad_acl.sql` con datos semilla.
  * Login unificado (detecta si es DNI o Código Institucional).
  * Panel Superadmin con la Matriz Dinámica de Permisos (switches ON/OFF en tiempo real).
  * Middleware de backend que evalúa permisos en cada request.

---

## 🔄 3. FLUJO DE TRABAJO DIARIO EN GIT (PASO A PASO)

### Paso A: Crear tu Rama (¡Hazlo directo desde Jira!)

Para que no te equivoques con el nombre y Jira lo vincule al 100% de forma automática:

#### 👉 Opción 1: Directo desde Jira (La más fácil y recomendada):
1. Entra a tu tablero de Jira y haz clic en **tu historia** para abrir su panel lateral (`FSAH-4`, `FSAH-5`, `FSAH-6` o `FSAH-7`).
2. Mueve el estado de tu tarjeta a **`EN CURSO`**.
3. En el panel lateral derecho, baja hasta la sección **Desarrollo** y haz clic en el enlace azul: **`Crear rama`** (o el botón `+`).
4. Se abrirá una ventana emergente:
   * **Repositorio:** Verifica que diga `aldoyanasupoequivel-ux/FeriaSegura-Ayacucho-Huamanga`.
   * **Desde la rama:** Selecciona `main`.
   * **Nombre de la rama:** Jira ya te sugiere el nombre perfecto con tu código (ej. `FSAH-5-catastro-de-vias...` o `feature/FSAH-5-...`).
   * Haz clic en el botón azul **`Crear rama`**.
5. Ahora abre tu terminal en tu computadora y descarga esa rama recién creada con dos comandos:
   ```bash
   # Descargar la nueva rama creada en Jira
   git fetch origin

   # Cambiarte a tu rama (sustituye con el nombre de tu rama)
   git checkout <nombre-de-tu-rama>
   ```
   *¡Y listo! Ya estás trabajando en tu rama y Jira ya la tiene conectada en vivo.*

---

#### 👉 Opción 2: Desde la terminal local:
Si prefieres crearla a mano en tu terminal:
```bash
git checkout main
git pull origin main
git checkout -b feature/FSAH-X-nombre-de-tu-tarea
```

---

### Paso B: Mientras programas (Guardar avances)
Haz commits frecuentes con mensajes claros que incluyan la clave de Jira:
```bash
git add .
git commit -m "feat(FSAH-X): agregar validacion de puestos en backend"
```

### Paso C: Cuando termines tu tarea y pasen las pruebas
1. Asegúrate de que las pruebas pasen en verde:
   ```bash
   npm test
   ```
2. Sube tu rama a GitHub:
   ```bash
   git push -u origin feature/FSAH-X-nombre-de-tu-tarea
   ```

---

## 🔀 4. CÓMO ABRIR Y APROBAR EL PULL REQUEST (PR)

1. **Abrir el PR en GitHub:**
   * Entra a: `https://github.com/aldoyanasupoequivel-ux/FeriaSegura-Ayacucho-Huamanga`
   * Verás un botón verde: **`Compare & pull request`**.
   * **Título del PR:** `FSAH-X: [Descripción breve de lo que hiciste]`
   * **Descripción:** Explica qué probaste y cómo verificarlo.
   * Dale clic a **`Create pull request`**.

2. **Mover la tarjeta en Jira:**
   * Mueve tu tarjeta de `EN CURSO` a **`EN REVISIÓN`**.

3. **Revisión obligatoria por un compañero:**
   * Para cumplir la rúbrica del curso, **otro compañero del equipo debe entrar a tu PR en GitHub**, ir a la pestaña *Files changed*, revisar el código y hacer clic en **Review changes ➔ Approve**.
   * *Regla de revisiones cruzadas:*
     * Jhover revisa a Edson.
     * Edson revisa a Erik.
     * Erik revisa a Aldo.
     * Aldo revisa a Jhover.

4. **Hacer Merge y Cerrar en Jira:**
   * Una vez aprobado, se presiona **`Merge pull request`**.
   * En Jira, mueves tu tarjeta de `EN REVISIÓN` a **`LISTO`**.

---

¡Con esta guía no hay forma de que nadie se pierda ni cometa errores!

