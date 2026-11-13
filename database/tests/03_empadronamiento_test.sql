-- ============================================================================
-- SUITE DE PRUEBAS DE INTEGRACIÓN POSTGRESQL (FSAH-15)
-- Archivo: database/tests/03_empadronamiento_test.sql
-- Módulo: Empadronamiento Digital Ciudadano
-- Objetivo: Verificar restricciones, claves foráneas, formatos y unicidad en PostgreSQL real
-- ============================================================================

DO $$
DECLARE
    v_id_rol_comerciante INT;
    v_id_user_test1 INT;
    v_id_user_test2 INT;
    v_id_user_test3 INT;
    v_id_user_test4 INT;
    v_id_user_test5 INT;
    v_id_comerciante_test5 INT;
    v_comerciante_rec RECORD;
    v_comerciante_rec5 RECORD;
    v_comerciante_post RECORD;
    v_pruebas_pasadas INT := 0;
    v_pruebas_falladas INT := 0;
    v_sqlstate TEXT;
    v_constraint TEXT;
BEGIN
    RAISE NOTICE '================================================================';
    RAISE NOTICE 'INICIANDO SUITE DE PRUEBAS SQL REALES: TABLA COMERCIANTES';
    RAISE NOTICE '================================================================';

    -- Obtener id_rol de COMERCIANTE de forma dinámica
    SELECT id_rol INTO v_id_rol_comerciante FROM roles WHERE nombre_rol = 'COMERCIANTE';
    IF v_id_rol_comerciante IS NULL THEN
        RAISE EXCEPTION 'No se encontró el rol COMERCIANTE en la tabla roles.';
    END IF;

    -- ------------------------------------------------------------------------
    -- CASO 1: Creación correcta de la tabla comerciantes
    -- ------------------------------------------------------------------------
    IF to_regclass('public.comerciantes') IS NOT NULL THEN
        v_pruebas_pasadas := v_pruebas_pasadas + 1;
        RAISE NOTICE '  [OK] Caso 1: Creación correcta de la tabla comerciantes en PostgreSQL.';
    ELSE
        v_pruebas_falladas := v_pruebas_falladas + 1;
        RAISE WARNING '  [ERROR] Caso 1: La tabla comerciantes no existe en public.';
    END IF;

    -- Crear usuario de prueba 1 dinámicamente con RETURNING
    INSERT INTO usuarios (identificador, tipo_identificador, password_hash, nombres, apellidos, id_rol, activo)
    VALUES ('70891234', 'DNI_CIUDADANO', 'HashPrueba1#', 'Juan', 'Pérez Huamán', v_id_rol_comerciante, TRUE)
    RETURNING id_usuario INTO v_id_user_test1;

    -- ------------------------------------------------------------------------
    -- CASO 2: Inserción válida de un comerciante (Camino feliz)
    -- ------------------------------------------------------------------------
    BEGIN
        INSERT INTO comerciantes (id_usuario, dni, telefono, direccion, giro_comercial)
        VALUES (v_id_user_test1, '70891234', '966112233', 'Av. Mariscal Cáceres 101', 'ARTESANIAS');

        v_pruebas_pasadas := v_pruebas_pasadas + 1;
        RAISE NOTICE '  [OK] Caso 2: Inserción válida de comerciante con DNI de 8 dígitos y giro ARTESANIAS.';
    EXCEPTION WHEN OTHERS THEN
        v_pruebas_falladas := v_pruebas_falladas + 1;
        RAISE WARNING '  [ERROR] Caso 2: Error inesperado en inserción válida: %', SQLERRM;
    END;

    -- Crear usuario de prueba 2
    INSERT INTO usuarios (identificador, tipo_identificador, password_hash, nombres, apellidos, id_rol, activo)
    VALUES ('12345670', 'DNI_CIUDADANO', 'HashPrueba2#', 'María', 'Quispe Prado', v_id_rol_comerciante, TRUE)
    RETURNING id_usuario INTO v_id_user_test2;

    -- ------------------------------------------------------------------------
    -- CASO 3: Rechazo de DNI de 7 dígitos (CHECK chk_comerciantes_dni_formato)
    -- ------------------------------------------------------------------------
    BEGIN
        INSERT INTO comerciantes (id_usuario, dni, telefono, direccion, giro_comercial)
        VALUES (v_id_user_test2, '1234567', '966112233', 'Jr. Bellido 202', 'TEXTILES');

        v_pruebas_falladas := v_pruebas_falladas + 1;
        RAISE WARNING '  [ERROR] Caso 3: Se permitió insertar DNI de 7 dígitos.';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS v_sqlstate = RETURNED_SQLSTATE, v_constraint = CONSTRAINT_NAME;
        IF v_sqlstate = '23514' AND v_constraint = 'chk_comerciantes_dni_formato' THEN
            v_pruebas_pasadas := v_pruebas_pasadas + 1;
            RAISE NOTICE '  [OK] Caso 3: Rechazo de DNI de 7 dígitos por CHECK (SQLSTATE: %, Restricción: %).', v_sqlstate, v_constraint;
        ELSE
            v_pruebas_falladas := v_pruebas_falladas + 1;
            RAISE WARNING '  [ERROR] Caso 3: Violación inesperada: % (%)', v_sqlstate, v_constraint;
        END IF;
    END;

    -- ------------------------------------------------------------------------
    -- CASO 4: Rechazo de DNI de 9 dígitos (Desbordamiento de longitud VARCHAR(8))
    -- ------------------------------------------------------------------------
    BEGIN
        INSERT INTO comerciantes (id_usuario, dni, telefono, direccion, giro_comercial)
        VALUES (v_id_user_test2, '123456789', '966112233', 'Jr. Bellido 202', 'TEXTILES');

        v_pruebas_falladas := v_pruebas_falladas + 1;
        RAISE WARNING '  [ERROR] Caso 4: Se permitió insertar DNI de 9 dígitos.';
    EXCEPTION WHEN string_data_right_truncation THEN
        GET STACKED DIAGNOSTICS v_sqlstate = RETURNED_SQLSTATE;
        v_pruebas_pasadas := v_pruebas_pasadas + 1;
        RAISE NOTICE '  [OK] Caso 4: Rechazo de DNI de 9 dígitos por límite de longitud VARCHAR(8) (SQLSTATE: %).', v_sqlstate;
    END;

    -- ------------------------------------------------------------------------
    -- CASO 5: Rechazo de DNI con letras
    -- ------------------------------------------------------------------------
    BEGIN
        INSERT INTO comerciantes (id_usuario, dni, telefono, direccion, giro_comercial)
        VALUES (v_id_user_test2, '4587A234', '966112233', 'Jr. Bellido 202', 'TEXTILES');

        v_pruebas_falladas := v_pruebas_falladas + 1;
        RAISE WARNING '  [ERROR] Caso 5: Se permitió insertar DNI con letras.';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS v_sqlstate = RETURNED_SQLSTATE, v_constraint = CONSTRAINT_NAME;
        IF v_sqlstate = '23514' AND v_constraint = 'chk_comerciantes_dni_formato' THEN
            v_pruebas_pasadas := v_pruebas_pasadas + 1;
            RAISE NOTICE '  [OK] Caso 5: Rechazo de DNI con letras por CHECK (SQLSTATE: %, Restricción: %).', v_sqlstate, v_constraint;
        ELSE
            v_pruebas_falladas := v_pruebas_falladas + 1;
            RAISE WARNING '  [ERROR] Caso 5: Excepción inesperada: % (%)', v_sqlstate, v_constraint;
        END IF;
    END;

    -- ------------------------------------------------------------------------
    -- CASO 6: Rechazo de DNI duplicado con dos usuarios distintos (UNIQUE sobre dni)
    -- ------------------------------------------------------------------------
    BEGIN
        -- Intentar insertar con v_id_user_test2 el mismo DNI '70891234' del usuario 1
        INSERT INTO comerciantes (id_usuario, dni, telefono, direccion, giro_comercial)
        VALUES (v_id_user_test2, '70891234', '966998877', 'Jr. Callao 303', 'BAZAR');

        v_pruebas_falladas := v_pruebas_falladas + 1;
        RAISE WARNING '  [ERROR] Caso 6: Se permitió DNI duplicado en dos usuarios distintos.';
    EXCEPTION WHEN unique_violation THEN
        GET STACKED DIAGNOSTICS v_sqlstate = RETURNED_SQLSTATE, v_constraint = CONSTRAINT_NAME;
        IF v_sqlstate = '23505' AND v_constraint = 'comerciantes_dni_key' THEN
            v_pruebas_pasadas := v_pruebas_pasadas + 1;
            RAISE NOTICE '  [OK] Caso 6: Rechazo de DNI duplicado por UNIQUE comerciantes_dni_key (SQLSTATE: %, Restricción: %).', v_sqlstate, v_constraint;
        ELSE
            v_pruebas_falladas := v_pruebas_falladas + 1;
            RAISE WARNING '  [ERROR] Caso 6: Restricción incorrecta en duplicidad DNI: % (%)', v_sqlstate, v_constraint;
        END IF;
    END;

    -- ------------------------------------------------------------------------
    -- CASO 7: Rechazo de id_usuario inexistente (Clave Foránea fk_comerciantes_usuario)
    -- ------------------------------------------------------------------------
    BEGIN
        INSERT INTO comerciantes (id_usuario, dni, telefono, direccion, giro_comercial)
        VALUES (999999, '88776655', '966554433', 'Jr. Arequipa 404', 'GASTRONOMIA');

        v_pruebas_falladas := v_pruebas_falladas + 1;
        RAISE WARNING '  [ERROR] Caso 7: Se permitió id_usuario inexistente.';
    EXCEPTION WHEN foreign_key_violation THEN
        GET STACKED DIAGNOSTICS v_sqlstate = RETURNED_SQLSTATE, v_constraint = CONSTRAINT_NAME;
        IF v_sqlstate = '23503' AND v_constraint = 'fk_comerciantes_usuario' THEN
            v_pruebas_pasadas := v_pruebas_pasadas + 1;
            RAISE NOTICE '  [OK] Caso 7: Rechazo de id_usuario inexistente por Clave Foránea (SQLSTATE: %, Restricción: %).', v_sqlstate, v_constraint;
        ELSE
            v_pruebas_falladas := v_pruebas_falladas + 1;
            RAISE WARNING '  [ERROR] Caso 7: Excepción inesperada de FK: % (%)', v_sqlstate, v_constraint;
        END IF;
    END;

    -- ------------------------------------------------------------------------
    -- CASO 8: Rechazo de segunda ficha al mismo id_usuario con DNI distinto (UNIQUE id_usuario)
    -- ------------------------------------------------------------------------
    BEGIN
        -- v_id_user_test1 ya tiene el comerciante '70891234', intentamos agregarle otro DNI
        INSERT INTO comerciantes (id_usuario, dni, telefono, direccion, giro_comercial)
        VALUES (v_id_user_test1, '77665544', '966112233', 'Av. Mariscal Cáceres 101', 'BAZAR');

        v_pruebas_falladas := v_pruebas_falladas + 1;
        RAISE WARNING '  [ERROR] Caso 8: Se permitió segunda ficha al mismo usuario.';
    EXCEPTION WHEN unique_violation THEN
        GET STACKED DIAGNOSTICS v_sqlstate = RETURNED_SQLSTATE, v_constraint = CONSTRAINT_NAME;
        IF v_sqlstate = '23505' AND v_constraint = 'comerciantes_id_usuario_key' THEN
            v_pruebas_pasadas := v_pruebas_pasadas + 1;
            RAISE NOTICE '  [OK] Caso 8: Rechazo de doble ficha por UNIQUE comerciantes_id_usuario_key (SQLSTATE: %, Restricción: %).', v_sqlstate, v_constraint;
        ELSE
            v_pruebas_falladas := v_pruebas_falladas + 1;
            RAISE WARNING '  [ERROR] Caso 8: Restricción incorrecta en usuario duplicado: % (%)', v_sqlstate, v_constraint;
        END IF;
    END;

    -- Crear usuario de prueba 3 para DNI con cero inicial
    INSERT INTO usuarios (identificador, tipo_identificador, password_hash, nombres, apellidos, id_rol, activo)
    VALUES ('01234567', 'DNI_CIUDADANO', 'HashPrueba3#', 'Ana', 'Rojas Quispe', v_id_rol_comerciante, TRUE)
    RETURNING id_usuario INTO v_id_user_test3;

    -- ------------------------------------------------------------------------
    -- CASO 9: Conservación de un DNI válido con cero inicial ('01234567')
    -- ------------------------------------------------------------------------
    BEGIN
        INSERT INTO comerciantes (id_usuario, dni, telefono, direccion, giro_comercial)
        VALUES (v_id_user_test3, '01234567', '966334455', 'Jr. Lima 505', 'GASTRONOMIA');

        SELECT dni INTO v_comerciante_rec FROM comerciantes WHERE id_usuario = v_id_user_test3;
        IF v_comerciante_rec.dni = '01234567' THEN
            v_pruebas_pasadas := v_pruebas_pasadas + 1;
            RAISE NOTICE '  [OK] Caso 9: Conservación estricta de DNI con cero inicial ("%").', v_comerciante_rec.dni;
        ELSE
            v_pruebas_falladas := v_pruebas_falladas + 1;
            RAISE WARNING '  [ERROR] Caso 9: DNI alterado tras inserción: "%"', v_comerciante_rec.dni;
        END IF;
    END;

    -- ------------------------------------------------------------------------
    -- CASO 10: Rechazo de giro comercial fuera de las 4 categorías permitidas
    -- ------------------------------------------------------------------------
    BEGIN
        INSERT INTO comerciantes (id_usuario, dni, telefono, direccion, giro_comercial)
        VALUES (v_id_user_test2, '77889900', '966112233', 'Jr. Cusco 606', 'PIROTECNIA');

        v_pruebas_falladas := v_pruebas_falladas + 1;
        RAISE WARNING '  [ERROR] Caso 10: Se permitió giro comercial no autorizado.';
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS v_sqlstate = RETURNED_SQLSTATE, v_constraint = CONSTRAINT_NAME;
        IF v_sqlstate = '23514' AND v_constraint = 'chk_comerciantes_giro' THEN
            v_pruebas_pasadas := v_pruebas_pasadas + 1;
            RAISE NOTICE '  [OK] Caso 10: Rechazo de giro no autorizado por CHECK (SQLSTATE: %, Restricción: %).', v_sqlstate, v_constraint;
        ELSE
            v_pruebas_falladas := v_pruebas_falladas + 1;
            RAISE WARNING '  [ERROR] Caso 10: Excepción inesperada de giro: % (%)', v_sqlstate, v_constraint;
        END IF;
    END;

    -- Crear usuario de prueba 4 para defaults
    INSERT INTO usuarios (identificador, tipo_identificador, password_hash, nombres, apellidos, id_rol, activo)
    VALUES ('76543210', 'DNI_CIUDADANO', 'HashPrueba4#', 'Marcos', 'Flores Prado', v_id_rol_comerciante, TRUE)
    RETURNING id_usuario INTO v_id_user_test4;

    -- ------------------------------------------------------------------------
    -- CASO 11: Aplicación correcta del valor predeterminado de condicion_sisfoh
    -- ------------------------------------------------------------------------
    INSERT INTO comerciantes (id_usuario, dni, telefono, direccion, giro_comercial)
    VALUES (v_id_user_test4, '76543210', '966778899', 'Jr. Grau 707', 'TEXTILES');

    SELECT condicion_sisfoh INTO v_comerciante_rec FROM comerciantes WHERE id_usuario = v_id_user_test4;
    IF v_comerciante_rec.condicion_sisfoh = 'NO_EVALUADO' THEN
        v_pruebas_pasadas := v_pruebas_pasadas + 1;
        RAISE NOTICE '  [OK] Caso 11: Aplicación correcta de default condicion_sisfoh ("%").', v_comerciante_rec.condicion_sisfoh;
    ELSE
        v_pruebas_falladas := v_pruebas_falladas + 1;
        RAISE WARNING '  [ERROR] Caso 11: Valor por defecto incorrecto: "%"', v_comerciante_rec.condicion_sisfoh;
    END IF;

    -- ------------------------------------------------------------------------
    -- CASO 12: Generación automática de fecha_empadronamiento
    -- ------------------------------------------------------------------------
    SELECT fecha_empadronamiento INTO v_comerciante_rec FROM comerciantes WHERE id_usuario = v_id_user_test4;
    IF v_comerciante_rec.fecha_empadronamiento IS NOT NULL AND v_comerciante_rec.fecha_empadronamiento <= CURRENT_TIMESTAMP THEN
        v_pruebas_pasadas := v_pruebas_pasadas + 1;
        RAISE NOTICE '  [OK] Caso 12: Generación automática de fecha_empadronamiento (%).', v_comerciante_rec.fecha_empadronamiento;
    ELSE
        v_pruebas_falladas := v_pruebas_falladas + 1;
        RAISE WARNING '  [ERROR] Caso 12: fecha_empadronamiento inválida o nula.';
    END IF;

    -- ------------------------------------------------------------------------
    -- CASO 13: Rechazo de eliminación de usuario con comerciante (ON DELETE RESTRICT)
    -- ------------------------------------------------------------------------
    BEGIN
        DELETE FROM usuarios WHERE id_usuario = v_id_user_test1;

        v_pruebas_falladas := v_pruebas_falladas + 1;
        RAISE WARNING '  [ERROR] Caso 13: Se permitió borrar usuario con comerciante activo.';
    EXCEPTION WHEN foreign_key_violation THEN
        GET STACKED DIAGNOSTICS v_sqlstate = RETURNED_SQLSTATE, v_constraint = CONSTRAINT_NAME;
        IF v_sqlstate = '23503' AND v_constraint = 'fk_comerciantes_usuario' THEN
            v_pruebas_pasadas := v_pruebas_pasadas + 1;
            RAISE NOTICE '  [OK] Caso 13: Rechazo de borrado de usuario por ON DELETE RESTRICT (SQLSTATE: %, Restricción: %).', v_sqlstate, v_constraint;
        ELSE
            v_pruebas_falladas := v_pruebas_falladas + 1;
            RAISE WARNING '  [ERROR] Caso 13: Excepción inesperada de ON DELETE: % (%)', v_sqlstate, v_constraint;
        END IF;
    END;

    -- ------------------------------------------------------------------------
    -- CASO 14: Idempotencia del DDL y conservación intacta de registros
    -- ------------------------------------------------------------------------
    -- 1. Crear usuario ciudadano ficticio y ficha de comerciante con RETURNING
    INSERT INTO usuarios (identificador, tipo_identificador, password_hash, nombres, apellidos, id_rol, activo)
    VALUES ('44556677', 'DNI_CIUDADANO', 'HashPruebaIdempotencia#', 'Carlos', 'Mendoza Prado', v_id_rol_comerciante, TRUE)
    RETURNING id_usuario INTO v_id_user_test5;

    INSERT INTO comerciantes (id_usuario, dni, telefono, direccion, giro_comercial)
    VALUES (v_id_user_test5, '44556677', '966887766', 'Jr. 28 de Julio 123', 'BAZAR')
    RETURNING id_comerciante INTO v_id_comerciante_test5;

    -- 2. Consultar y conservar los datos originales de la ficha creada
    SELECT * INTO v_comerciante_rec5 FROM comerciantes WHERE id_comerciante = v_id_comerciante_test5;

    -- 3. Ejecutar nuevamente el DDL exacto de 03_empadronamiento.sql mientras la ficha existe
    EXECUTE 'CREATE TABLE IF NOT EXISTS comerciantes (
        id_comerciante SERIAL PRIMARY KEY,
        id_usuario INT UNIQUE NOT NULL,
        dni VARCHAR(8) UNIQUE NOT NULL,
        telefono VARCHAR(15) NOT NULL,
        direccion VARCHAR(150) NOT NULL,
        giro_comercial VARCHAR(60) NOT NULL,
        condicion_sisfoh VARCHAR(30) DEFAULT ''NO_EVALUADO'',
        fecha_empadronamiento TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
        CONSTRAINT fk_comerciantes_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario) ON DELETE RESTRICT,
        CONSTRAINT chk_comerciantes_dni_formato CHECK (dni ~ ''^[0-9]{8}$''),
        CONSTRAINT chk_comerciantes_giro CHECK (giro_comercial IN (''ARTESANIAS'', ''TEXTILES'', ''GASTRONOMIA'', ''BAZAR''))
    );';

    -- 4. Comprobar que la ficha conserva todos sus datos, identificadores y restricciones
    SELECT * INTO v_comerciante_post FROM comerciantes WHERE id_comerciante = v_id_comerciante_test5;

    IF v_comerciante_post.id_comerciante = v_comerciante_rec5.id_comerciante AND
       v_comerciante_post.id_usuario = v_comerciante_rec5.id_usuario AND
       v_comerciante_post.dni = v_comerciante_rec5.dni AND
       v_comerciante_post.telefono = v_comerciante_rec5.telefono AND
       v_comerciante_post.direccion = v_comerciante_rec5.direccion AND
       v_comerciante_post.giro_comercial = v_comerciante_rec5.giro_comercial AND
       v_comerciante_post.condicion_sisfoh = v_comerciante_rec5.condicion_sisfoh AND
       v_comerciante_post.fecha_empadronamiento = v_comerciante_rec5.fecha_empadronamiento THEN

        -- Verificar que las restricciones sigan activas tras el DDL (prueba de unicidad)
        BEGIN
            INSERT INTO comerciantes (id_usuario, dni, telefono, direccion, giro_comercial)
            VALUES (v_id_user_test2, '44556677', '966000000', 'Jr. Falso 123', 'BAZAR');

            v_pruebas_falladas := v_pruebas_falladas + 1;
            RAISE WARNING '  [ERROR] Caso 14: Se perdió la restricción UNIQUE de DNI tras re-ejecución del DDL.';
        EXCEPTION WHEN unique_violation THEN
            v_pruebas_pasadas := v_pruebas_pasadas + 1;
            RAISE NOTICE '  [OK] Caso 14: Idempotencia y conservación de datos. Ficha (ID: %, DNI: %) y restricciones intactas tras re-ejecutar DDL.', v_comerciante_post.id_comerciante, v_comerciante_post.dni;
        END;

    ELSE
        v_pruebas_falladas := v_pruebas_falladas + 1;
        RAISE WARNING '  [ERROR] Caso 14: Los datos de la ficha cambiaron tras re-ejecutar el DDL.';
    END IF;

    -- ------------------------------------------------------------------------
    -- RESUMEN DE LA SUITE
    -- ------------------------------------------------------------------------
    RAISE NOTICE '================================================================';
    RAISE NOTICE 'RESULTADO PRUEBAS SQL: % pasadas, % falladas', v_pruebas_pasadas, v_pruebas_falladas;
    RAISE NOTICE '================================================================';

    IF v_pruebas_falladas > 0 THEN
        RAISE EXCEPTION 'La suite de pruebas SQL falló con % errores.', v_pruebas_falladas;
    END IF;

    -- Limpieza de los registros de prueba creados dinámicamente
    DELETE FROM comerciantes WHERE id_usuario IN (v_id_user_test1, v_id_user_test3, v_id_user_test4, v_id_user_test5);
    DELETE FROM usuarios WHERE id_usuario IN (v_id_user_test1, v_id_user_test2, v_id_user_test3, v_id_user_test4, v_id_user_test5);
    RAISE NOTICE 'Datos ficticios de prueba limpiados exitosamente. Semillas originales de FSAH-4 intactas.';

END $$;
