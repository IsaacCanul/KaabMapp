-- =====================================================================
-- CONSULTAS DE SOLO LECTURA PARA ENTENDER EL BACKEND DE KAABMAP
--
-- Ninguna modifica nada: solo leen el catálogo de PostgreSQL
-- (estructura, funciones, permisos). No devuelven datos de usuarios.
--
-- Cómo usarlas (Supabase → SQL Editor):
--   1. Corre UNA consulta a la vez (selecciónala y Run).
--   2. Copia el resultado (o «Export → CSV») y pégalo en el chat.
--   3. Si alguna marca error (por ejemplo, la 10 si no usan pg_cron),
--      sáltala y sigue con la siguiente.
-- Antes de compartir la 5, revisa que ninguna función tenga claves o
-- contraseñas escritas dentro; si las hay, bórralas del texto.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. TABLAS Y COLUMNAS (public y private)
--    Una fila por tabla: columna tipo [opcional] [= valor por defecto]
-- ---------------------------------------------------------------------
select c.table_schema || '.' || c.table_name as tabla,
       string_agg(
         c.column_name || ' ' || c.data_type
           || case when c.is_nullable = 'YES' then ' [opcional]' else '' end
           || coalesce(' = ' || left(c.column_default, 40), ''),
         ' | ' order by c.ordinal_position
       ) as columnas
from information_schema.columns c
join information_schema.tables t
  on t.table_schema = c.table_schema and t.table_name = c.table_name
where c.table_schema in ('public', 'private')
  and t.table_type = 'BASE TABLE'
group by 1
order by 1;


-- ---------------------------------------------------------------------
-- 2. LLAVES, ÚNICOS, RELACIONES Y REGLAS CHECK
-- ---------------------------------------------------------------------
select conrelid::regclass as tabla,
       case contype when 'p' then 'PK' when 'u' then 'UNICO'
                    when 'f' then 'FK' when 'c' then 'CHECK' end as tipo,
       conname as nombre,
       pg_get_constraintdef(oid) as definicion
from pg_constraint
where connamespace in ('public'::regnamespace, 'private'::regnamespace)
  and contype in ('p', 'u', 'f', 'c')
order by 1, 2, 3;


-- ---------------------------------------------------------------------
-- 3. TIPOS ENUM (valores permitidos de estados, roles, etc.)
-- ---------------------------------------------------------------------
select n.nspname || '.' || t.typname as tipo,
       string_agg(e.enumlabel, ', ' order by e.enumsortorder) as valores
from pg_type t
join pg_enum e on e.enumtypid = t.oid
join pg_namespace n on n.oid = t.typnamespace
group by 1
order by 1;


-- ---------------------------------------------------------------------
-- 4. LISTA DE FUNCIONES (firma, qué regresan y quién puede llamarlas)
-- ---------------------------------------------------------------------
select n.nspname as esquema,
       p.proname as funcion,
       pg_get_function_identity_arguments(p.oid) as parametros,
       pg_get_function_result(p.oid) as regresa,
       p.prosecdef as security_definer,
       has_function_privilege('anon', p.oid, 'execute') as anon,
       has_function_privilege('authenticated', p.oid, 'execute') as autenticado
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public', 'private')
  and p.prokind = 'f'
order by 1, 2;


-- ---------------------------------------------------------------------
-- 5. CÓDIGO DE LAS FUNCIONES DEL FLUJO
--    (registro, revisión, asignación, formulario técnico, validación,
--     publicación, fotos, contacto, términos). Puede ser largo:
--     usa «Export → CSV» si no cabe al copiar.
-- ---------------------------------------------------------------------
select n.nspname || '.' || p.proname as funcion,
       pg_get_functiondef(p.oid) as codigo
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public', 'private')
  and p.prokind = 'f'
  and p.proname ~* '(formulario|tecnic|visita|asign|valid|public|solicitud|registro|imagen|foto|contacto|termino|privacidad|aviso|coord|trabajador|inventario|producto|zona|cobertura)'
order by 1;


-- ---------------------------------------------------------------------
-- 6. TRIGGERS (por ejemplo, la publicación automática)
-- ---------------------------------------------------------------------
select tg.tgrelid::regclass as tabla,
       tg.tgname as trigger,
       pg_get_triggerdef(tg.oid) as definicion,
       pr.proname as funcion_que_ejecuta
from pg_trigger tg
join pg_proc pr on pr.oid = tg.tgfoid
where not tg.tgisinternal
  and tg.tgrelid::regclass::text not like 'storage.%'
  and tg.tgrelid::regclass::text not like 'auth.%'
order by 1, 2;


-- ---------------------------------------------------------------------
-- 7. POLÍTICAS RLS (quién lee o escribe cada tabla, incluido Storage)
-- ---------------------------------------------------------------------
select schemaname || '.' || tablename as tabla,
       policyname as politica,
       cmd as operacion,
       roles,
       qual as condicion_using,
       with_check
from pg_policies
where schemaname in ('public', 'private', 'storage')
order by 1, 2;


-- ---------------------------------------------------------------------
-- 8. VISTAS Y SU DEFINICIÓN
-- ---------------------------------------------------------------------
select schemaname || '.' || viewname as vista,
       definition as definicion
from pg_views
where schemaname in ('public', 'private')
order by 1;


-- ---------------------------------------------------------------------
-- 9. BUCKETS DE STORAGE (configuración, sin archivos)
-- ---------------------------------------------------------------------
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
order by id;


-- ---------------------------------------------------------------------
-- 10. TAREAS PROGRAMADAS (solo si usan pg_cron; si marca error, sáltala)
-- ---------------------------------------------------------------------
select jobname, schedule, command, active
from cron.job
order by jobname;


-- ---------------------------------------------------------------------
-- 11. EXTENSIONES INSTALADAS
-- ---------------------------------------------------------------------
select extname, extversion, extnamespace::regnamespace as esquema
from pg_extension
order by 1;
