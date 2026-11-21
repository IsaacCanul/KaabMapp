-- =====================================================================
-- CONSULTAS DE SOLO LECTURA (tercera ronda): flujo nuevo del backend
-- No modifican nada. Correr una por una en el SQL Editor de Supabase y
-- exportar cada resultado como CSV (Export > CSV): r1.csv, r2.csv, ...
-- Guardarlos en supabase/resultados_consultas/ (no se sube a git).
-- =====================================================================


-- R1. Últimas migraciones aplicadas
select version, name
from supabase_migrations.schema_migrations
order by version desc
limit 30;


-- R2. TODAS las funciones públicas: parámetros, qué devuelven y
--     si un usuario con sesión o un visitante puede usarlas
select p.proname                                 as funcion,
       pg_get_function_identity_arguments(p.oid) as parametros,
       pg_get_function_result(p.oid)             as devuelve,
       has_function_privilege('authenticated', p.oid, 'execute') as con_sesion,
       has_function_privilege('anon', p.oid, 'execute')          as visitante
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prokind = 'f'
order by p.proname;


-- R3. Código de las funciones que usará la app (públicas)
select p.proname as funcion,
       pg_get_functiondef(p.oid) as definicion
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prokind = 'f'
  and p.proname ~* '(formulario_tecnico|ficha|producto|estado_operativo|desactivacion|reenviar|visita|publico|catalogo|mis_|solicitud_territorial|crear_registro|guardar_formulario_meliponario|imagen)'
order by p.proname;


-- R4. Columnas de las tablas nuevas o relacionadas
select c.table_name, c.column_name, c.data_type, c.udt_name,
       c.is_nullable, c.column_default
from information_schema.columns c
where c.table_schema = 'public'
  and c.table_name ~* '(formulario|ficha|producto|visita|desactivacion|grupo|meliponarios$|revision)'
order by c.table_name, c.ordinal_position;


-- R5. Reglas (CHECK) de esas tablas: estados permitidos, longitudes, etc.
select conrelid::regclass as tabla,
       conname            as regla,
       pg_get_constraintdef(oid) as definicion
from pg_constraint
where contype = 'c'
  and conrelid::regclass::text ~* '(formulario|ficha|producto|visita|desactivacion|grupo|meliponarios$)'
order by 1, 2;


-- R6. Cuántos meliponarios hay en cada combinación de estado
--     (solo conteos, sin datos personales)
select visibilidad, estado_operativo, count(*) as total
from public.meliponarios
group by visibilidad, estado_operativo
order by 1, 2;


-- R7. Código de las funciones PRIVADAS del formulario técnico y del
--     registro básico (para saber qué datos espera cada una)
select p.proname as funcion,
       pg_get_functiondef(p.oid) as definicion
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'private'
  and p.proname in (
    'guardar_formulario_tecnico',
    'enviar_formulario_tecnico',
    'validar_opciones_formulario_tecnico',
    'reenviar_registro_corregido',
    'listar_meliponarios_publicos',
    'es_meliponario_publico'
  )
order by p.proname;


-- R8. Funciones públicas que faltaron en R3
select p.proname as funcion,
       pg_get_functiondef(p.oid) as definicion
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'cliente_actualizar_telefono_contacto',
    'cliente_obtener_correccion_registro_basico',
    'obtener_solicitud_basica_territorial',
    'bandeja_solicitudes_territoriales',
    'listar_especies_meliponario_publicas',
    'obtener_respuestas_tecnicas',
    'actualizar_actividades_meliponario',
    'enviar_registro_basico',
    'editar_registro_basico',
    'guardar_datos_declarados_meliponario'
  )
order by p.proname;


-- R9. Buckets de almacenamiento (¿las fotos de productos son públicas?)
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
order by id;
