# DICCIONARIO DE DATOS Y MODELO LÓGICO (3FN)
## Sistema FeriaSegura Ayacucho Huamanga (FSAH)
**Curso:** Construcción y Evaluación de Software (2026-II)  
**Cliente:** Subgerencia de Comercio y Mercados - Municipalidad Provincial de Huamanga  
**Motor de Base de Datos:** PostgreSQL 16+

---

## 🏛️ 1. JUSTIFICACIÓN DE NORMALIZACIÓN (3RA FORMA NORMAL - 3FN)

Para la sustentación ante el docente, el diseño cumple estrictamente las 3 Formas Normales de Codd:

1. **Primera Forma Normal (1FN):**
   * Todos los atributos contienen valores indivisibles (atómicos).
   * No existen listas, arrays serializados ni grupos repetitivos de datos (por ejemplo, los artefactos eléctricos declarados se extraen a su propia tabla intermedia `reserva_artefactos`).
   * Cada tabla tiene una clave primaria explícita (`PRIMARY KEY`).

2. **Segunda Forma Normal (2FN):**
   * Cumple 1FN.
   * Todos los atributos no clave tienen dependencia funcional completa de la clave primaria completa. En las tablas con claves compuestas (como `matriz_acl_rol`), los atributos como `estado_switch` dependen de la combinación completa `(id_rol, id_permiso)` y no de solo uno de ellos.

3. **Tercera Forma Normal (3FN):**
   * Cumple 2FN.
   * No existen dependencias transitivas: ningún atributo no clave depende de otro atributo no clave. Por ejemplo, los datos del sector comercial y su límite de 15 kW residen en `sectores` y no se repiten en `puestos`, evitando anomalías de inserción, borrado y actualización.

---

## 🗺️ 2. MAPA MODULAR DE TABLAS (DISTRIBUCIÓN DEL EQUIPO)

```
========================================================================================
MÓDULO 1: SEGURIDAD, LOGIN UNIFICADO Y MATRIZ ACL (FSAH-4)
Responsable: Aldo Marcos Yanasupo (Dev 1 / PO)
Tablas: roles, permisos, matriz_acl_rol, usuarios, funcionarios_perfil
========================================================================================
MÓDULO 2: CATASTRO DE VÍAS Y PUESTOS 2x2 M (FSAH-5)
Responsable: Edson Nain Huaman (Dev 3)
Tablas: ferias, vias, sectores, puestos
========================================================================================
MÓDULO 3: EMPADRONAMIENTO DIGITAL CIUDADANO (FSAH-6)
Responsable: Jhover Erickson Vasquez (Dev 2 / SM)
Tablas: comerciantes
========================================================================================
MÓDULO 4: MOTOR DE RESERVA CONCURRENTE Y CONTROL ELÉCTRICO 15 kW (FSAH-7 y FSAH-8)
Responsable: Erik Hernando Ayala (Dev 4)
Tablas: reservas, artefactos_catalogo, reserva_artefactos
========================================================================================
MÓDULO 5: FORMALIZACIÓN, CREDENCIAL QR Y FISCALIZACIÓN EN CAMPO (FSAH-9 al FSAH-13)
Tablas: pagos_tupa, credenciales_qr, actas_infraccion
========================================================================================
```

---

## 📋 3. ESPECIFICACIÓN DETALLADA DE TABLAS POR MÓDULO

---

### MÓDULO 1: SEGURIDAD, LOGIN UNIFICADO Y MATRIZ ACL
*(Responsable: Aldo Marcos Yanasupo - Historia `FSAH-4`)*

#### Tabla 1.1: `roles`
Catálogo de perfiles del sistema municipal.
| Columna | Tipo de Dato | Nulo | Clave | Descripción / Restricción |
| :--- | :--- | :---: | :---: | :--- |
| `id_rol` | `SERIAL` | NO | **PK** | Identificador único del rol |
| `nombre_rol` | `VARCHAR(30)` | NO | **UNIQUE** | Código del rol: `SUPERADMIN`, `ADMIN_MUNICIPAL`, `FISCALIZADOR`, `COMERCIANTE` |
| `descripcion` | `VARCHAR(200)` | NO | | Descripción funcional del alcance del rol |
| `creado_en` | `TIMESTAMP` | NO | | Fecha de creación del registro |

#### Tabla 1.2: `permisos`
Catálogo atómico de capacidades del sistema (las columnas de la matriz).
| Columna | Tipo de Dato | Nulo | Clave | Descripción / Restricción |
| :--- | :--- | :---: | :---: | :--- |
| `id_permiso` | `SERIAL` | NO | **PK** | Identificador único del permiso |
| `modulo` | `VARCHAR(40)` | NO | | Agrupador: `SEGURIDAD`, `CATASTRO`, `EMPADRONAMIENTO`, `RESERVAS`, `TUPA`, `FISCALIZACION` |
| `clave_permiso` | `VARCHAR(50)` | NO | **UNIQUE** | Código único: `CATASTRO_CREAR`, `PUESTO_BLOQUEAR`, `TUPA_VALIDAR`, `QR_ESCANEAR`, etc. |
| `descripcion` | `VARCHAR(250)` | NO | | Detalle de la acción autorizada |

#### Tabla 1.3: `matriz_acl_rol` *(¡El corazón de la Matriz Dinámica!)*
Almacena el estado de los switches que el Superadministrador activa/desactiva en tiempo real.
| Columna | Tipo de Dato | Nulo | Clave | Descripción / Restricción |
| :--- | :--- | :---: | :---: | :--- |
| `id_rol` | `INT` | NO | **PK, FK** | Referencia a `roles(id_rol)` ON DELETE CASCADE |
| `id_permiso` | `INT` | NO | **PK, FK** | Referencia a `permisos(id_permiso)` ON DELETE CASCADE |
| `estado_switch`| `BOOLEAN` | NO | | **`TRUE` = Permitido (Verde) / `FALSE` = Revocado (Rojo)** |
| `modificado_por`| `VARCHAR(30)` | SÍ | | Identificador del Superadmin que alteró el switch |
| `actualizado_en`| `TIMESTAMP` | NO | | Fecha y hora del último cambio |

#### Tabla 1.4: `usuarios`
Cuentas de acceso unificado. Acepta tanto DNI como Código Institucional.
| Columna | Tipo de Dato | Nulo | Clave | Descripción / Restricción |
| :--- | :--- | :---: | :---: | :--- |
| `id_usuario` | `SERIAL` | NO | **PK** | Identificador único del usuario |
| `identificador` | `VARCHAR(20)` | NO | **UNIQUE** | **DNI** (8 dígitos) o **Código Institucional** (`ADM-01`, `FIS-05`, `superadmin`) |
| `tipo_identificador`| `VARCHAR(20)` | NO | | `DNI_CIUDADANO` o `CODIGO_INSTITUCIONAL` |
| `password_hash`| `VARCHAR(255)` | NO | | Contraseña encriptada con Argon2 / Bcrypt |
| `nombres` | `VARCHAR(80)` | NO | | Nombres del usuario |
| `apellidos` | `VARCHAR(80)` | NO | | Apellidos paterno y materno |
| `id_rol` | `INT` | NO | **FK** | Referencia a `roles(id_rol)` |
| `activo` | `BOOLEAN` | NO | | `TRUE` si la cuenta está habilitada |
| `creado_en` | `TIMESTAMP` | NO | | Fecha de alta en el sistema |

#### Tabla 1.5: `funcionarios_perfil`
Datos complementarios del personal contratado por la municipalidad.
| Columna | Tipo de Dato | Nulo | Clave | Descripción / Restricción |
| :--- | :--- | :---: | :---: | :--- |
| `id_funcionario`| `SERIAL` | NO | **PK** | Identificador del funcionario |
| `id_usuario` | `INT` | NO | **UNIQUE, FK**| Referencia a `usuarios(id_usuario)` ON DELETE CASCADE |
| `codigo_institucional`| `VARCHAR(20)`| NO | **UNIQUE** | Ej: `ADM-2026-01`, `FIS-2026-05` |
| `area_municipal`| `VARCHAR(100)`| NO | | Ej: Subgerencia de Comercio y Mercados, Serenazgo |
| `cargo` | `VARCHAR(80)` | NO | | Inspector, Especialista, Supervisor |

---

### MÓDULO 2: CATASTRO DE VÍAS Y PUESTOS 2x2 M
*(Responsable: Edson Nain Huaman - Historia `FSAH-5`)*

#### Tabla 2.1: `ferias`
| Columna | Tipo de Dato | Nulo | Clave | Descripción / Restricción |
| :--- | :--- | :---: | :---: | :--- |
| `id_feria` | `SERIAL` | NO | **PK** | Identificador de la feria municipal |
| `nombre` | `VARCHAR(120)` | NO | | Ej: Feria Huamanga Segura - Navidad 2026 |
| `ordenanza_municipal`| `VARCHAR(50)` | NO | | Ej: OM-045-2026-MPH |
| `fecha_inicio` | `DATE` | NO | | Fecha de apertura de la feria |
| `fecha_fin` | `DATE` | NO | | Fecha de clausura de la feria |
| `activa` | `BOOLEAN` | NO | | Estado de vigencia de la feria |

#### Tabla 2.2: `vias`
| Columna | Tipo de Dato | Nulo | Clave | Descripción / Restricción |
| :--- | :--- | :---: | :---: | :--- |
| `id_via` | `SERIAL` | NO | **PK** | Identificador de la arteria vial |
| `nombre_via` | `VARCHAR(100)` | NO | | Ej: Av. Mariscal Cáceres, Jr. 28 de Julio |
| `tipo_via` | `VARCHAR(20)` | NO | | `AVENIDA`, `JIRON`, `CALLE` |
| `ancho_total_m` | `DECIMAL(5,2)` | NO | | Ancho de calzada en metros |
| `ancho_evacuacion_libre_m`| `DECIMAL(5,2)`| NO | | **CHECK (ancho_evacuacion_libre_m >= 3.00)** |

#### Tabla 2.3: `sectores`
| Columna | Tipo de Dato | Nulo | Clave | Descripción / Restricción |
| :--- | :--- | :---: | :---: | :--- |
| `id_sector` | `SERIAL` | NO | **PK** | Identificador del sector zonificado |
| `id_feria` | `INT` | NO | **FK** | Referencia a `ferias(id_feria)` |
| `id_via` | `INT` | NO | **FK** | Referencia a `vias(id_via)` |
| `nombre_sector` | `VARCHAR(60)` | NO | | Ej: Sector Artesanías Cuadra 2 |
| `giro_comercial`| `VARCHAR(60)` | NO | | `ARTESANIAS`, `TEXTILES`, `GASTRONOMIA`, `BAZAR` |
| `limite_potencia_kw`| `DECIMAL(5,2)`| NO | | **Fijo en 15.00 kW (Regla de Defensa Civil)** |

#### Tabla 2.4: `puestos`
| Columna | Tipo de Dato | Nulo | Clave | Descripción / Restricción |
| :--- | :--- | :---: | :---: | :--- |
| `id_puesto` | `SERIAL` | NO | **PK** | Identificador único del puesto |
| `id_sector` | `INT` | NO | **FK** | Referencia a `sectores(id_sector)` |
| `codigo_puesto` | `VARCHAR(20)` | NO | **UNIQUE** | Ej: `MC-ART-01` |
| `ancho_m` | `DECIMAL(3,2)` | NO | | **Fijo en 2.00 m (CHECK = 2.00)** |
| `largo_m` | `DECIMAL(3,2)` | NO | | **Fijo en 2.00 m (CHECK = 2.00)** |
| `area_m2` | `DECIMAL(4,2)` | NO | | **Fijo en 4.00 m² (CHECK = 4.00)** |
| `estado` | `VARCHAR(20)` | NO | | `DISPONIBLE`, `RESERVADO`, `AUTORIZADO`, `BLOQUEADO` |
| `motivo_bloqueo`| `VARCHAR(200)` | SÍ | | Razón si está bloqueado (ej: hidrante bomberos) |

---

### MÓDULO 3: EMPADRONAMIENTO DIGITAL CIUDADANO
*(Responsable: Jhover Erickson Vasquez - Historia `FSAH-6`)*

#### Tabla 3.1: `comerciantes`
| Columna | Tipo de Dato | Nulo | Clave | Descripción / Restricción |
| :--- | :--- | :---: | :---: | :--- |
| `id_comerciante`| `SERIAL` | NO | **PK** | Identificador de comerciante |
| `id_usuario` | `INT` | NO | **UNIQUE, FK**| Referencia a `usuarios(id_usuario)` |
| `dni` | `VARCHAR(8)` | NO | **UNIQUE** | **DNI exacto de 8 dígitos numéricos** |
| `telefono` | `VARCHAR(15)` | NO | | Teléfono de contacto |
| `direccion` | `VARCHAR(150)` | NO | | Domicilio en la provincia de Huamanga |
| `giro_comercial`| `VARCHAR(60)` | NO | | Rubro solicitado para la feria |
| `condicion_sisfoh`| `VARCHAR(30)` | SÍ | | Condición socioeconómica (Pobreza / No Pobre) |
| `fecha_empadronamiento`| `TIMESTAMP`| NO | | Fecha de alta |

---

### MÓDULO 4: MOTOR DE RESERVA CONCURRENTE Y CONTROL ELÉCTRICO 15 kW
*(Responsable: Erik Hernando Ayala - Historias `FSAH-7` y `FSAH-8`)*

#### Tabla 4.1: `reservas`
| Columna | Tipo de Dato | Nulo | Clave | Descripción / Restricción |
| :--- | :--- | :---: | :---: | :--- |
| `id_reserva` | `SERIAL` | NO | **PK** | Identificador único de reserva |
| `id_comerciante`| `INT` | NO | **FK** | Referencia a `comerciantes(id_comerciante)` |
| `id_puesto` | `INT` | NO | **FK** | Referencia a `puestos(id_puesto)` |
| `fecha_reserva` | `TIMESTAMP` | NO | | Momento exacto de confirmación |
| `fecha_vencimiento_24h`| `TIMESTAMP`| NO | | Plazo de 24 horas para registrar pago TUPA |
| `estado_reserva`| `VARCHAR(20)`| NO | | `PENDIENTE_PAGO`, `PAGO_EN_REVISION`, `AUTORIZADA`, `CANCELADA` |
| `total_potencia_w`| `INT` | NO | | Potencia declarada acumulada del puesto en Watts |

> **⭐ Regla de Oro Anti-Acaparamiento (1 Puesto por DNI):**  
> Para garantizar que nadie acapare dos puestos, PostgreSQL aplica un **Índice Único Parcial**:
> ```sql
> CREATE UNIQUE INDEX uq_un_puesto_activo_por_comerciante 
> ON reservas (id_comerciante) 
> WHERE estado_reserva IN ('PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'AUTORIZADA');
> ```
> *Si el comerciante ya tiene un puesto en trámite o autorizado, la BD rechaza al instante cualquier intento de segunda reserva.*

#### Tabla 4.2: `artefactos_catalogo`
| Columna | Tipo de Dato | Nulo | Clave | Descripción / Restricción |
| :--- | :--- | :---: | :---: | :--- |
| `id_artefacto` | `SERIAL` | NO | **PK** | Identificador del artefacto |
| `nombre_equipo`| `VARCHAR(80)` | NO | | Foco LED, Balanza Digital, Congeladora, Freidora |
| `potencia_nominal_w`| `INT` | NO | | Consumo estándar en Watts (ej: Foco LED = 20 W) |

#### Tabla 4.3: `reserva_artefactos`
| Columna | Tipo de Dato | Nulo | Clave | Descripción / Restricción |
| :--- | :--- | :---: | :---: | :--- |
| `id` | `SERIAL` | NO | **PK** | Identificador del ítem declarado |
| `id_reserva` | `INT` | NO | **FK** | Referencia a `reservas(id_reserva)` |
| `id_artefacto` | `INT` | NO | **FK** | Referencia a `artefactos_catalogo(id_artefacto)`|
| `cantidad` | `INT` | NO | | Unidades a conectar (CHECK cantidad > 0) |
| `potencia_subtotal_w`| `INT` | NO | | `cantidad * potencia_nominal_w` |

---

### MÓDULO 5: FORMALIZACIÓN, CREDENCIAL QR Y FISCALIZACIÓN EN CAMPO
*(Para el Sprint 2 - Historias `FSAH-9` al `FSAH-13`)*

#### Tabla 5.1: `pagos_tupa`
| Columna | Tipo de Dato | Nulo | Clave | Descripción / Restricción |
| :--- | :--- | :---: | :---: | :--- |
| `id_pago` | `SERIAL` | NO | **PK** | Identificador del pago |
| `id_reserva` | `INT` | NO | **UNIQUE, FK**| Referencia a `reservas(id_reserva)` |
| `numero_recibo`| `VARCHAR(30)` | NO | **UNIQUE** | Número de comprobante de caja municipal |
| `monto` | `DECIMAL(6,2)` | NO | | Monto fijado en el TUPA (ej: S/ 45.00) |
| `voucher_foto_url`| `VARCHAR(255)`| SÍ | | Enlace a la imagen del voucher |
| `estado_pago` | `VARCHAR(20)` | NO | | `PENDIENTE`, `CONCILIADO`, `OBSERVADO` |
| `validado_por` | `INT` | SÍ | **FK** | Referencia a `usuarios(id_usuario)` |

#### Tabla 5.2: `credenciales_qr`
| Columna | Tipo de Dato | Nulo | Clave | Descripción / Restricción |
| :--- | :--- | :---: | :---: | :--- |
| `id_credencial` | `SERIAL` | NO | **PK** | Identificador de credencial |
| `id_reserva` | `INT` | NO | **UNIQUE, FK**| Referencia a `reservas(id_reserva)` |
| `token_uuid` | `UUID` | NO | **UNIQUE** | Token criptográfico único para el código QR |
| `qr_firma_hash`| `VARCHAR(128)` | NO | | Hash SHA-256 de verificación de autenticidad |
| `pdf_autorizacion_url`| `VARCHAR(255)`| NO | | Ruta al archivo PDF generado |
| `emitido_en` | `TIMESTAMP` | NO | | Fecha de emisión de la credencial |

#### Tabla 5.3: `actas_infraccion`
| Columna | Tipo de Dato | Nulo | Clave | Descripción / Restricción |
| :--- | :--- | :---: | :---: | :--- |
| `id_acta` | `SERIAL` | NO | **PK** | Identificador del acta |
| `numero_acta` | `VARCHAR(30)` | NO | **UNIQUE** | Correlativo oficial: ej. `ACTA-2026-0012` |
| `id_puesto` | `INT` | NO | **FK** | Referencia a `puestos(id_puesto)` |
| `id_fiscalizador`| `INT` | NO | **FK** | Referencia a `usuarios(id_usuario)` |
| `tipo_infraccion`| `VARCHAR(80)` | NO | | Ej: `VENTA_NO_AUTORIZADA`, `EXCESO_POTENCIA` |
| `observacion` | `TEXT` | NO | | Detalle del hecho constatado en campo |
| `foto_evidencia_url`| `VARCHAR(255)`| SÍ | | Foto tomada con el celular del serenazgo |
| `fecha_hora` | `TIMESTAMP` | NO | | Momento del operativo |

