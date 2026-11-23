# Sistema de Diseño y Reglas de Interfaz — FeriaSegura Huamanga (FSAH)

Este documento define las normas obligatorias de diseño visual, iconografía, tipografía y experiencia de usuario (UX) para todo el proyecto **FeriaSegura Ayacucho Huamanga**. Toda nueva vista, componente o modificación debe cumplir estrictamente estas reglas.

---

## 1. Paleta Oficial — Regla 60-30-10

| Proporción | Token | Hex | Uso Estricto |
| :--- | :--- | :--- | :--- |
| **60% Dominante** | Warm Ivory (`--ivory-bg`) | `#F4F2EC` | Fondo general de páginas y lienzo principal. |
| **60% Superficie** | Pure White (`--ivory-surface`) | `#FFFFFF` | Tarjetas elevadas, formularios, tablas y modales. |
| **60% Soporte** | Warm Stone (`--ivory-border`) | `#E2DDD3` | Bordes hairline, divisores y contornos sutiles. |
| **30% Principal** | Deep Teal (`--teal-primary`) | `#183B46` | Cabecera global, sidebar, panel hero, títulos principales, encabezados de tabla y botones primarios. |
| **30% Profundo** | Deep Teal Dark (`--teal-dark`) | `#112A32` | Hover de botones primarios, cabecera de marca del sidebar y gradientes estructurales. |
| **10% Acento** | Antique Gold (`--gold-accent`) | `#C5A15D` | Línea heráldica, ítem activo del sidebar, anillos de enfoque (`focus`), enlaces clave, bordes destacados e insignias. |

### Regla de Colores Semánticos
* Los colores semánticos (**Verde `#15803D`**, **Ámbar `#B45309`**, **Rojo `#9E3B3B`**) se reservan **exclusivamente** para estados funcionales reales (puestos en mapa, alertas de error/éxito y badges de auditoría).
* **Prohibido** usar fondos neón saturados o múltiples gradientes chillones compitiendo entre sí.

---

## 2. Política Estricta: Cero Emojis

* **Prohibido el uso de emojis Unicode** en cualquier parte del proyecto (HTML, JavaScript, CSS, notificaciones toast, leyendas de mapa, botones o mensajes de consola del servidor).
* Toda iconografía debe ser **vectorial SVG monocromática** (`fill="none"`, `stroke="currentColor"`, `stroke-width="1.75"`, `stroke-linecap="round"`, `stroke-linejoin="round"`).
* Tamaño estándar de iconos:
  * Botones y navegación: `16px – 18px`
  * Tarjetas KPI y cabeceras: `20px – 22px`
  * Estados vacíos: `36px – 40px`
* En leyendas de mapa se utilizan **indicadores geométricos CSS** (`.dot-verde`, `.dot-amarillo`, `.dot-rojo`, `.dot-paso`, `.dot-gris`), nunca círculos emoji.

---

## 3. Sistema Espacial (Grilla de 8pt)

* Todos los márgenes, rellenos (`padding`) y separaciones (`gap`) deben respetar múltiplos de **4px / 8px**:
  * Micro: `4px`, `8px`
  * Estándar: `12px`, `16px`, `24px`
  * Sección / Layout: `32px`, `40px`, `48px`
* Radios de borde consistentes:
  * Inputs y botones pequeños: `6px – 8px`
  * Tarjetas y paneles: `12px`
  * Contenedores destacados (Login Split-Screen, Modales): `16px – 18px`
  * Píldoras y badges: `999px`

---

## 4. Jerarquía Tipográfica y Contraste (WCAG AA)

* **Familia tipográfica:** `'Inter', system-ui, -apple-system, sans-serif`.
* **Escala modular:**
  * Títulos de página (`h2`): `1.5rem – 1.75rem`, peso `700 – 800`, `letter-spacing: -0.02em`.
  * Títulos de tarjeta (`h3`/`h4`): `1rem – 1.15rem`, peso `700`, color `#183B46`.
  * Cuerpo de texto: `0.875rem – 0.9375rem`, `line-height: 1.55`, color `#14262E`.
  * Etiquetas uppercase (Eyebrows / Headers): `0.68rem – 0.74rem`, peso `700`, `letter-spacing: 0.06em`.
* **Números tabulares (`font-variant-numeric: tabular-nums`):** Obligatorio en KPIs, fechas, horas, DNI, montos TUPA y contadores para evitar saltos visuales al actualizarse.
* **Contraste mínimo WCAG AA (`≥ 4.5:1`):**
  * Texto principal `#14262E` sobre `#FFFFFF` o `#F4F2EC`.
  * Texto secundario `#5B6B73` sobre `#FFFFFF` o `#F4F2EC`.
  * Texto claro `#F4F2EC` sobre `#183B46` o `#112A32`.

---

## 5. Principios de Usabilidad (UX)

1. **Ley de Proximidad (Gestalt):** Agrupar controles relacionados dentro de un mismo contenedor con separación interna menor (`8px–12px`) que la separación entre secciones (`24px–32px`).
2. **Ley de Fitts:** Botones e inputs deben tener una altura mínima táctil de **`44px`** en pantallas móviles (`≤ 640px`).
3. **Ley de Hick:** Cada vista debe destacar **una sola acción primaria** (botón Deep Teal sólido); las acciones secundarias usan borde sutil o estilo fantasma (`ghost`).
4. **Feedback y Estados Claros:**
   * Todo elemento interactivo debe definir `:hover`, `:active` y `:focus-visible` con anillo Antique Gold (`0 0 0 3px rgba(197, 161, 93, 0.25)`).
   * Los estados vacíos deben mostrar un contenedor limpio con icono SVG, título claro y texto guía accionable.
   * Las tablas siempre deben ir envueltas en contenedores con desplazamiento horizontal fluido en móvil.

---

## 6. Responsividad Obligatoria

* `overflow-x: hidden` en `html` y `body` para garantizar cero desplazamiento horizontal no deseado.
* **Paneles Administrativos (Superadmin):** Full-bleed (`100%` de ancho y `min-height: calc(100vh - 71px)`), sin cajas flotantes con márgenes desperdiciados.
* **Breakpoints oficiales:**
  * `≤ 1120px`: Grilla KPI pasa de 4 a 2 columnas; split dashboard pasa a 1 columna.
  * `≤ 960px`: Sidebar del Superadmin se convierte en **slide-over drawer** con backdrop difuminado y cierre automático al navegar.
  * `≤ 860px`: Login Split-Screen pasa a 1 columna vertical centrada.
  * `≤ 640px`: Formularios en 1 columna, botones al 100% de ancho, KPI en 1 columna y mapa Leaflet con altura adaptada (`380px`).

---

## 7. Reglas de Uniformidad Estructural y Simplicidad Visual

1. **Alineación de Cabecera Universal (Zero Shifts):**
   * `.header-gob .container` debe mantener `max-width: 100% !important; margin: 0 !important; padding: 0 28px !important;` en **todas** las vistas (Login, Superadmin, Administrador Municipal, Comerciante).
   * El logotipo oficial y el título heráldico deben permanecer anclados en la misma coordenada horizontal izquierda para evitar cualquier salto o parpadeo al cambiar de pantalla o rol.
2. **Eliminación de Banners Redundantes:**
   * La barra operativa interna (`.operativa-top-bar`) queda eliminada/oculta de forma predeterminada, puesto que el nombre del usuario, su rol institucional y el botón de cierre de sesión ya se encuentran permanentemente visibles en la cabecera global (`.user-session-bar`).
3. **Colores Sólidos sin Difuminados:**
   * Prohibido el uso de halos radiales o degradados difusos (`radial-gradient`) en fondos de paneles de acceso o dashboards. Se debe aplicar el tono sólido Deep Teal (`#183B46`) para transmitir sobriedad, institucionalidad y alto contraste.
4. **Economía de Texto en Pantallas de Acceso:**
   * El panel institucional de bienvenida en el login debe ser directo, sobrio y conciso (título municipal, propósito ferial y 3 puntos normativos clave con viñeta dorada Antique Gold), evitando tarjetas pesadas o párrafos extensos que generen sobrecarga cognitiva.
5. **Cero Pastillas Flotantes sobre Títulos (Zero Pill Badges):**
   * Eliminadas de forma universal las insignias flotantes (`.badge-catastro-oficial`, `.hero-pill-muni`, `.badge-seguridad`) que precedían a los encabezados (`Subgerencia de Comercio...`, `Municipalidad Provincial...`, `Portal Oficial...`). Los títulos principales son autodescriptivos y van directamente integrados para máxima limpieza visual.
6. **Subida Exclusiva de Portadas y Cero Forzado de Imágenes:**
   * En el asistente de creación de ferias, la única opción para adjuntar portada es la subida directa de archivo local desde el equipo (PNG, JPG, WebP hasta 8MB).
   * Quedan retirados los selectores de enlaces URL externos y galerías predeterminadas fijas.
   * Si el usuario decide no subir ninguna imagen, la feria se registra formalmente con campo de imagen vacío (`""`). En los tableros y catálogos, las ferias sin imagen no fuerzan imágenes de stock ajenas; en su lugar, presentan una cabecera institucional sobria con el fondo oficial Deep Teal (`#183B46`), el escudo municipal y la ordenanza aprobatoria.
