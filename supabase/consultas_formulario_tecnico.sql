-- =====================================================================
-- CONSULTAS DE SOLO LECTURA: formulario técnico, agenda y asignaciones
-- No modifican nada. Correr una por una en el SQL Editor de Supabase
-- y exportar cada resultado como CSV (botón "Export" > CSV).
-- Nombre sugerido del archivo: q1.csv, q2.csv, ...
-- =====================================================================


-- Q1. Últimas migraciones aplicadas (para saber si ya subió lo del formulario)
select version, name
from supabase_migrations.schema_migrations
order by version desc
limit 20;


-- Q2. Funciones públicas relacionadas: nombre, parámetros y qué devuelven
select p.proname                                   as funcion,
       pg_get_function_identity_arguments(p.oid)   as parametros,
       pg_get_function_result(p.oid)               as devuelve,
       p.prosecdef                                 as security_definer,
       has_function_privilege('authenticated', p.oid, 'execute') as puede_authenticated
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname ~* '(formulario|ficha|tecnic|visita|agenda|km_campo|km_admin|asignaci|revision)'
order by p.proname;


-- Q3. Código completo de esas funciones (públicas y privadas)
select n.nspname as esquema,
       p.proname as funcion,
       pg_get_functiondef(p.oid) as definicion
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public', 'private')
  and p.proname ~* '(formulario_tecnic|ficha|tecnic|visita|agenda|km_campo)'
  and p.prokind = 'f'
order by n.nspname, p.proname;


-- Q4. Tablas y columnas relacionadas
select c.table_schema, c.table_name, c.column_name, c.data_type,
       c.udt_name, c.is_nullable, c.column_default
from information_schema.columns c
where c.table_schema in ('public', 'private')
  and c.table_name ~* '(formulario|ficha|tecnic|visita|agenda|asignaci|revision)'
order by c.table_schema, c.table_name, c.ordinal_position;


-- Q5. Restricciones (CHECK, llaves, únicos) de esas tablas
select conrelid::regclass as tabla,
       conname            as restriccion,
       contype            as tipo,
       pg_get_constraintdef(oid) as definicion
from pg_constraint
where conrelid::regclass::text ~* '(formulario|ficha|tecnic|visita|agenda|asignaci|revision)'
order by 1, 2;


-- Q6. Tipos enum usados (estados del formulario, etc.)
select t.typname as tipo,
       string_agg(e.enumlabel, ', ' order by e.enumsortorder) as valores
from pg_type t
join pg_enum e on e.enumtypid = t.oid
group by t.typname
order by t.typname;


-- Q7. Políticas RLS de esas tablas
select schemaname, tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where tablename ~* '(formulario|ficha|tecnic|visita|agenda|asignaci|revision)'
order by tablename, policyname;


-- Q8. Triggers de esas tablas
select event_object_table as tabla, trigger_name, action_timing,
       event_manipulation as evento, action_statement
from information_schema.triggers
where event_object_table ~* '(formulario|ficha|tecnic|visita|agenda|asignaci|revision)'
order by 1, 2;


-- Q9. Estado actual de la asignación de prueba "Prueba 10-11-26"
--     (cámbiale el nombre de la tabla si en Q4 ves que se llama distinto)
select *
from public.asignaciones_visita_tecnica
where meliponario_id = '3fc70a0d-866e-421e-bd51-23d2b7a49340';
