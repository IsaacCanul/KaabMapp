-- =====================================================================
-- AGENDA DE VISITAS, VERIFICACIÓN EN LA FICHA TÉCNICA Y NOTIFICACIONES PUSH
-- (PROPUESTA PARA EL EQUIPO DE BACKEND — no se ejecuta desde la app)
--
-- Requiere antes: 20261106000000_ficha_tecnica.sql y
--                 20261109000000_solicitudes_cambio_meliponarios.sql
--
-- Flujo acordado con el equipo de la app (2026-11-10):
--   1. El trabajador de campo (rol 4) aprueba las solicitudes de registro
--      de su zona (bandeja_solicitudes_territoriales / resolver_..., ya
--      existen). El coordinador de campo ve en el panel web los
--      meliponarios aprobados.
--   2. El coordinador asigna meliponarios a un trabajador
--      (coord_asignar_visita_tecnica, ya existe). En la app se llaman
--      «Meliponarios asignados».
--   3. El trabajador AGENDA el día y la hora de la visita según su
--      calendario: agendar_visita_tecnica(). Puede reprogramar.
--      Se avisa al dueño del meliponario: aviso en la app
--      (mis_visitas_programadas) y notificación PUSH (cola
--      notificaciones_push + Edge Function «enviar-push»).
--   4. Ya asignado, el trabajador puede iniciar la ficha técnica:
--      verifica TODOS los datos del meliponario y los corrige. Las
--      correcciones viajan como solicitud de cambios con
--      rol_solicitante = 'verificacion' (archivo 20261109) y quedan
--      ligadas a la ficha: guardar_ficha_tecnica(..., p_solicitud_cambio_id).
--   5. VALIDACIÓN TÉCNICA: el coordinador de campo (rol 3, de la zona)
--      aprueba la ficha o la devuelve con comentario. Al aprobar se
--      aplican las correcciones y el meliponario pasa a «activo».
--   6. PUBLICACIÓN AUTOMÁTICA (sección 9, decisión del backend):
--      registro aprobado + ficha aprobada + teléfono + ubicación GPS +
--      meliponario activo. Sin autorización individual.
--
-- PUNTOS A REVISAR POR BACKEND antes de aplicar:
--   1. Edge Function supabase/functions/enviar-push (incluida en el repo
--      de la app como propuesta) y un Database Webhook:
--        tabla public.notificaciones_push, evento INSERT
--        -> POST a la función enviar-push.
--   2. Si una verificación queda «preparando» (el trabajador no envió la
--      ficha), bloquea las solicitudes del cliente para ese meliponario.
--      Sugerencia: job diario que cancele las de rol 'verificacion' con
--      más de 30 días en «preparando».
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. AGENDA DE VISITAS (una fecha vigente por asignación)
-- ---------------------------------------------------------------------

create table if not exists public.agenda_visitas_tecnicas (
  asignacion_id       uuid primary key
                        references public.asignaciones_visita_tecnica(id) on delete cascade,
  fecha_visita        timestamptz not null,
  agendado_por        uuid not null references public.perfiles(id),
  veces_reprogramada  integer not null default 0,
  fecha_creacion      timestamptz not null default now(),
  fecha_actualizacion timestamptz not null default now()
);

create index if not exists agenda_visitas_fecha_idx
  on public.agenda_visitas_tecnicas (fecha_visita);

alter table public.agenda_visitas_tecnicas enable row level security;
revoke all on table public.agenda_visitas_tecnicas from anon, authenticated;


-- ---------------------------------------------------------------------
-- 2. DISPOSITIVOS Y COLA DE NOTIFICACIONES PUSH
-- ---------------------------------------------------------------------

create table if not exists public.dispositivos_push (
  token               text primary key,
  usuario_id          uuid not null references public.perfiles(id) on delete cascade,
  plataforma          text check (plataforma in ('android', 'ios')),
  fecha_actualizacion timestamptz not null default now()
);

create index if not exists dispositivos_push_usuario_idx
  on public.dispositivos_push (usuario_id);

create table if not exists public.notificaciones_push (
  id             uuid primary key default gen_random_uuid(),
  usuario_id     uuid not null references public.perfiles(id) on delete cascade,
  titulo         text not null check (char_length(titulo) <= 120),
  cuerpo         text not null check (char_length(cuerpo) <= 400),
  -- A dónde lleva al tocarla en la app: { tab, screen, params }.
  datos          jsonb not null default '{}'::jsonb,
  estado         text not null default 'pendiente'
                   check (estado in ('pendiente', 'enviada', 'sin_dispositivo', 'error')),
  detalle_error  text,
  fecha_creacion timestamptz not null default now(),
  fecha_envio    timestamptz
);

alter table public.dispositivos_push   enable row level security;
alter table public.notificaciones_push enable row level security;
revoke all on table public.dispositivos_push   from anon, authenticated;
revoke all on table public.notificaciones_push from anon, authenticated;

create or replace function public.registrar_dispositivo_push(
  p_token      text,
  p_plataforma text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión' using errcode = '42501';
  end if;

  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[.+\]$' then
    raise exception 'Token push no válido' using errcode = '22023';
  end if;

  -- Un teléfono pertenece al último usuario que inició sesión en él.
  insert into dispositivos_push (token, usuario_id, plataforma)
  values (p_token, auth.uid(), nullif(p_plataforma, ''))
  on conflict (token) do update
    set usuario_id = excluded.usuario_id,
        plataforma = excluded.plataforma,
        fecha_actualizacion = now();
end;
$$;

create or replace function public.eliminar_dispositivo_push(p_token text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from dispositivos_push where token = p_token and usuario_id = auth.uid();
$$;


-- ---------------------------------------------------------------------
-- 3. AGENDAR O REPROGRAMAR LA VISITA (trabajador asignado)
--    Usa private.ficha_visita_autorizada (archivo 20261106): asignación
--    vigente del trabajador y meliponario dentro de su zona.
-- ---------------------------------------------------------------------

create or replace function public.agendar_visita_tecnica(
  p_asignacion_id uuid,
  p_fecha_visita  timestamptz
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meliponario uuid := private.ficha_visita_autorizada(p_asignacion_id);
  v_dueno       uuid;
  v_nombre      text;
  v_trabajador  text;
  v_previa      timestamptz;
  v_texto_fecha text;
begin
  if v_meliponario is null then
    raise exception 'El meliponario no está asignado a tu cuenta o está fuera de tu zona'
      using errcode = '42501';
  end if;

  if p_fecha_visita is null
     or p_fecha_visita < now() - interval '5 minutes'
     or p_fecha_visita > now() + interval '1 year' then
    raise exception 'Elige una fecha futura, dentro del próximo año' using errcode = '22023';
  end if;

  if exists (select 1 from fichas_tecnicas f
             where f.asignacion_id = p_asignacion_id and f.estado <> 'devuelta') then
    raise exception 'Esta visita ya tiene ficha técnica enviada' using errcode = '22023';
  end if;

  select fecha_visita into v_previa
  from agenda_visitas_tecnicas where asignacion_id = p_asignacion_id;

  insert into agenda_visitas_tecnicas (asignacion_id, fecha_visita, agendado_por)
  values (p_asignacion_id, p_fecha_visita, auth.uid())
  on conflict (asignacion_id) do update
    set fecha_visita        = excluded.fecha_visita,
        agendado_por        = excluded.agendado_por,
        veces_reprogramada  = agenda_visitas_tecnicas.veces_reprogramada + 1,
        fecha_actualizacion = now();

  -- Aviso push al dueño (la Edge Function lo envía).
  select m.responsable_principal_id, m.nombre into v_dueno, v_nombre
  from meliponarios m where m.id = v_meliponario;

  select btrim(concat_ws(' ', p.nombre, p.apellidos)) into v_trabajador
  from perfiles p where p.id = auth.uid();

  v_texto_fecha := to_char(p_fecha_visita at time zone 'America/Merida', 'DD/MM/YYYY "a las" HH24:MI');

  if v_dueno is not null then
    insert into notificaciones_push (usuario_id, titulo, cuerpo, datos)
    values (
      v_dueno,
      case when v_previa is null then 'Visita técnica programada'
           else 'Visita técnica reprogramada' end,
      format('%s visitará «%s» el %s.',
             coalesce(nullif(v_trabajador, ''), 'Un trabajador de campo'),
             v_nombre, v_texto_fecha),
      jsonb_build_object('tab', 'Mis registros', 'screen', 'MyMeliponarios',
                         'meliponario_id', v_meliponario)
    );
  end if;
end;
$$;


-- ---------------------------------------------------------------------
-- 4. AGENDA DEL TRABAJADOR (la app la une con mis_visitas_tecnicas_asignadas)
-- ---------------------------------------------------------------------

create or replace function public.mi_agenda_visitas()
returns table (
  asignacion_id      uuid,
  fecha_visita       timestamptz,
  veces_reprogramada integer
)
language sql
security definer
set search_path = public
stable
as $$
  select ag.asignacion_id, ag.fecha_visita, ag.veces_reprogramada
  from agenda_visitas_tecnicas ag
  join asignaciones_visita_tecnica a on a.id = ag.asignacion_id
  where a.trabajador_id = auth.uid()
    and a.estado = 'asignada';
$$;


-- ---------------------------------------------------------------------
-- 5. VISITAS PROGRAMADAS A MIS MELIPONARIOS (dueño)
-- ---------------------------------------------------------------------

create or replace function public.mis_visitas_programadas()
returns table (
  meliponario_id     uuid,
  nombre_meliponario text,
  fecha_visita       timestamptz,
  trabajador_nombre  text,
  reprogramada       boolean,
  fecha_agendado     timestamptz
)
language sql
security definer
set search_path = public
stable
as $$
  select m.id, m.nombre, ag.fecha_visita,
         btrim(concat_ws(' ', p.nombre, p.apellidos)),
         ag.veces_reprogramada > 0,
         ag.fecha_actualizacion
  from agenda_visitas_tecnicas ag
  join asignaciones_visita_tecnica a on a.id = ag.asignacion_id and a.estado = 'asignada'
  join meliponarios m                on m.id = a.meliponario_id
  left join perfiles p               on p.id = a.trabajador_id
  where m.responsable_principal_id = auth.uid()
    and not exists (select 1 from fichas_tecnicas f
                    where f.asignacion_id = a.id and f.estado <> 'devuelta')
  order by ag.fecha_visita;
$$;


-- ---------------------------------------------------------------------
-- 6. FICHA TÉCNICA CON VERIFICACIÓN Y VALIDACIÓN DEL COORDINADOR
--    Reemplaza guardar_ficha_tecnica(uuid, jsonb, text) y
--    mis_fichas_tecnicas() del archivo 20261106.
--    Estados de la ficha: enviada -> aprobada | devuelta -> enviada ...
-- ---------------------------------------------------------------------

alter table public.fichas_tecnicas
  add column if not exists datos_verificados      boolean not null default false,
  add column if not exists solicitud_cambio_id    uuid
    references public.solicitudes_cambio_meliponario(id),
  add column if not exists estado                 text not null default 'enviada'
    check (estado in ('enviada', 'devuelta', 'aprobada')),
  add column if not exists comentario_coordinador text
    check (comentario_coordinador is null or char_length(comentario_coordinador) between 10 and 2000),
  add column if not exists validada_por           uuid references public.perfiles(id),
  add column if not exists fecha_validacion       timestamptz;

drop function if exists public.guardar_ficha_tecnica(uuid, jsonb, text);

create or replace function public.guardar_ficha_tecnica(
  p_asignacion_id       uuid,
  p_respuestas          jsonb,
  p_observaciones       text default null,
  p_solicitud_cambio_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meliponario uuid;
  v_ficha uuid;
  v_estado text;
  v_item  jsonb;
  v_preg  text;
  v_opc   text;
  v_texto text;
  v_total integer;
begin
  v_meliponario := private.ficha_visita_autorizada(p_asignacion_id);

  if v_meliponario is null then
    raise exception 'La visita no está asignada a tu cuenta o el meliponario está fuera de tu zona'
      using errcode = '42501';
  end if;

  select estado into v_estado from fichas_tecnicas where asignacion_id = p_asignacion_id;
  if v_estado = 'aprobada' then
    raise exception 'La ficha ya fue aprobada por el coordinador' using errcode = '22023';
  end if;

  if jsonb_typeof(p_respuestas) <> 'array' or jsonb_array_length(p_respuestas) = 0 then
    raise exception 'La ficha no tiene respuestas' using errcode = '22023';
  end if;

  if p_observaciones is not null and char_length(p_observaciones) > 2000 then
    raise exception 'Observaciones: máximo 2000 caracteres' using errcode = '22023';
  end if;

  -- Correcciones: del mismo trabajador y meliponario, «preparando».
  -- No se aplican aquí: esperan la aprobación del coordinador.
  if p_solicitud_cambio_id is not null then
    if not exists (
      select 1 from solicitudes_cambio_meliponario
      where id = p_solicitud_cambio_id
        and solicitado_por = auth.uid()
        and rol_solicitante = 'verificacion'
        and meliponario_id = v_meliponario
        and estado = 'preparando'
    ) then
      raise exception 'Las correcciones no corresponden a esta visita' using errcode = '22023';
    end if;

    select private.total_fotos_solicitud(p_solicitud_cambio_id) into v_total;
    if v_total not between 2 and 5 then
      raise exception 'El meliponario debe quedar con entre 2 y 5 fotografías' using errcode = '22023';
    end if;
  else
    -- Sin correcciones: cancelar las que hubieran quedado de un envío anterior.
    update solicitudes_cambio_meliponario
       set estado = 'cancelada', fecha_resolucion = now()
     where meliponario_id = v_meliponario
       and solicitado_por = auth.uid()
       and rol_solicitante = 'verificacion'
       and estado = 'preparando';
  end if;

  insert into fichas_tecnicas
    (asignacion_id, meliponario_id, trabajador_id, observaciones,
     datos_verificados, solicitud_cambio_id, estado)
  values
    (p_asignacion_id, v_meliponario, auth.uid(), nullif(btrim(p_observaciones), ''),
     true, p_solicitud_cambio_id, 'enviada')
  on conflict (asignacion_id) do update
    set observaciones          = excluded.observaciones,
        datos_verificados      = true,
        solicitud_cambio_id    = excluded.solicitud_cambio_id,
        estado                 = 'enviada',
        comentario_coordinador = null,
        fecha_inspeccion       = now(),
        fecha_actualizacion    = now()
  returning id into v_ficha;

  delete from fichas_tecnicas_respuestas where ficha_id = v_ficha;

  for v_item in select * from jsonb_array_elements(p_respuestas) loop
    v_preg  := v_item->>'pregunta';
    v_opc   := v_item->>'opcion';
    v_texto := nullif(btrim(coalesce(v_item->>'texto_otro', '')), '');

    if not exists (
      select 1 from ficha_tecnica_catalogo c
      where c.pregunta = v_preg and c.opcion = v_opc
    ) then
      raise exception 'Respuesta no permitida: % / %', v_preg, v_opc using errcode = '22023';
    end if;

    if v_opc = 'otro' and v_texto is null then
      raise exception 'Escribe la respuesta de «Otro» en %', v_preg using errcode = '22023';
    end if;

    insert into fichas_tecnicas_respuestas (ficha_id, pregunta, opcion, texto_otro)
    values (v_ficha, v_preg, v_opc, case when v_opc = 'otro' then v_texto end)
    on conflict do nothing;
  end loop;

  return v_ficha;
end;
$$;

-- La app usa estado y comentario para mostrar «en validación»,
-- «devuelta» o «aprobada».
drop function if exists public.mis_fichas_tecnicas();

create or replace function public.mis_fichas_tecnicas()
returns table (
  asignacion_id          uuid,
  ficha_id               uuid,
  fecha_inspeccion       timestamptz,
  estado                 text,
  comentario_coordinador text,
  fecha_validacion       timestamptz
)
language sql
security definer
set search_path = public
stable
as $$
  select f.asignacion_id, f.id, f.fecha_inspeccion,
         f.estado, f.comentario_coordinador, f.fecha_validacion
  from fichas_tecnicas f
  where f.trabajador_id = auth.uid();
$$;


-- ---------------------------------------------------------------------
-- 6b. COORDINADOR DE CAMPO: VALIDAR FICHAS (para el panel web)
-- ---------------------------------------------------------------------

create or replace function public.coord_bandeja_fichas_tecnicas()
returns table (
  ficha_id            uuid,
  asignacion_id       uuid,
  meliponario_id      uuid,
  nombre_meliponario  text,
  localidad_nombre    text,
  trabajador_nombre   text,
  fecha_inspeccion    timestamptz,
  estado              text,
  tiene_correcciones  boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from perfiles p where p.id = auth.uid() and p.activo and p.rol_id = 3) then
    raise exception 'Acceso exclusivo a coordinadores activos' using errcode = '42501';
  end if;

  return query
  select f.id, f.asignacion_id, m.id, m.nombre, l.nombre,
         btrim(concat_ws(' ', p.nombre, p.apellidos)),
         f.fecha_inspeccion, f.estado, f.solicitud_cambio_id is not null
  from fichas_tecnicas f
  join meliponarios m     on m.id = f.meliponario_id
  join localidades l      on l.id = m.localidad_id
  left join perfiles p    on p.id = f.trabajador_id
  where private.usuario_zona_meliponario(auth.uid(), 3::smallint, m.id)
  order by (f.estado = 'enviada') desc, f.fecha_inspeccion;
end;
$$;

-- Detalle para validar: respuestas y, si hay, las correcciones
-- (actual frente a propuesto, con obtener_solicitud_cambio).
create or replace function public.coord_obtener_ficha_tecnica(p_ficha_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_f record;
begin
  select * into v_f from fichas_tecnicas where id = p_ficha_id;

  if not found
     or not exists (select 1 from perfiles p where p.id = auth.uid() and p.activo and p.rol_id = 3)
     or not private.usuario_zona_meliponario(auth.uid(), 3::smallint, v_f.meliponario_id) then
    raise exception 'Ficha inexistente o fuera de tu zona' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'ficha_id', v_f.id,
    'estado', v_f.estado,
    'observaciones', v_f.observaciones,
    'fecha_inspeccion', v_f.fecha_inspeccion,
    'comentario_coordinador', v_f.comentario_coordinador,
    'respuestas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'pregunta', r.pregunta, 'opcion', r.opcion, 'texto_otro', r.texto_otro))
      from fichas_tecnicas_respuestas r where r.ficha_id = v_f.id), '[]'::jsonb),
    'correcciones', case when v_f.solicitud_cambio_id is null then null
                         else public.obtener_solicitud_cambio(v_f.solicitud_cambio_id) end
  );
end;
$$;

-- aprobar: aplica las correcciones, activa el meliponario y recalcula
--          su publicación.
-- devolver: el trabajador corrige y reenvía (comentario obligatorio).
create or replace function public.coord_resolver_ficha_tecnica(
  p_ficha_id   uuid,
  p_decision   text,
  p_comentario text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_f          record;
  v_comentario text := nullif(btrim(coalesce(p_comentario, '')), '');
begin
  if p_decision not in ('aprobar', 'devolver') then
    raise exception 'Decisión no permitida' using errcode = '22023';
  end if;

  if not exists (select 1 from perfiles p where p.id = auth.uid() and p.activo and p.rol_id = 3) then
    raise exception 'Solo un coordinador activo puede validar fichas' using errcode = '42501';
  end if;

  select * into v_f from fichas_tecnicas where id = p_ficha_id;
  if not found then
    raise exception 'Ficha inexistente' using errcode = '22023';
  end if;

  -- Mismo orden de bloqueo que el resto del backend: meliponario primero.
  perform 1 from meliponarios m where m.id = v_f.meliponario_id for update;
  select * into v_f from fichas_tecnicas where id = p_ficha_id for update;

  if not private.usuario_zona_meliponario(auth.uid(), 3::smallint, v_f.meliponario_id) then
    raise exception 'Ficha fuera de tu zona' using errcode = '42501';
  end if;

  if v_f.estado <> 'enviada' then
    raise exception 'La ficha no está pendiente de validación' using errcode = '22023';
  end if;

  if p_decision = 'devolver' then
    if v_comentario is null or char_length(v_comentario) not between 10 and 2000 then
      raise exception 'Explica qué corregir (10 a 2000 caracteres)' using errcode = '22023';
    end if;

    update fichas_tecnicas
       set estado = 'devuelta', comentario_coordinador = v_comentario,
           validada_por = auth.uid(), fecha_validacion = now(), fecha_actualizacion = now()
     where id = v_f.id;
    return v_f.id;
  end if;

  if v_f.solicitud_cambio_id is not null then
    perform private.aplicar_solicitud_cambio(v_f.solicitud_cambio_id);

    update solicitudes_cambio_meliponario
       set estado = 'aprobada', revisado_por = auth.uid(),
           comentario_revisor = coalesce(v_comentario, 'Validado en la ficha técnica'),
           fecha_envio = coalesce(fecha_envio, now()), fecha_resolucion = now()
     where id = v_f.solicitud_cambio_id;
  end if;

  update fichas_tecnicas
     set estado = 'aprobada', comentario_coordinador = v_comentario,
         validada_por = auth.uid(), fecha_validacion = now(), fecha_actualizacion = now()
   where id = v_f.id;

  update meliponarios
     set estado_operativo = 'activo', fecha_actualizacion = now()
   where id = v_f.meliponario_id;

  perform private.recalcular_visibilidad_meliponario(v_f.meliponario_id);

  return v_f.id;
end;
$$;


-- ---------------------------------------------------------------------
-- 7. PERMISOS
-- ---------------------------------------------------------------------

revoke all on function public.registrar_dispositivo_push(text, text)              from public, anon;
revoke all on function public.eliminar_dispositivo_push(text)                     from public, anon;
revoke all on function public.agendar_visita_tecnica(uuid, timestamptz)           from public, anon;
revoke all on function public.mi_agenda_visitas()                                 from public, anon;
revoke all on function public.mis_visitas_programadas()                           from public, anon;
revoke all on function public.guardar_ficha_tecnica(uuid, jsonb, text, uuid)      from public, anon;
revoke all on function public.mis_fichas_tecnicas()                               from public, anon;
revoke all on function public.coord_bandeja_fichas_tecnicas()                     from public, anon;
revoke all on function public.coord_obtener_ficha_tecnica(uuid)                   from public, anon;
revoke all on function public.coord_resolver_ficha_tecnica(uuid, text, text)      from public, anon;

grant execute on function public.registrar_dispositivo_push(text, text)           to authenticated;
grant execute on function public.eliminar_dispositivo_push(text)                  to authenticated;
grant execute on function public.agendar_visita_tecnica(uuid, timestamptz)        to authenticated;
grant execute on function public.mi_agenda_visitas()                              to authenticated;
grant execute on function public.mis_visitas_programadas()                        to authenticated;
grant execute on function public.guardar_ficha_tecnica(uuid, jsonb, text, uuid)   to authenticated;
grant execute on function public.mis_fichas_tecnicas()                            to authenticated;
grant execute on function public.coord_bandeja_fichas_tecnicas()                  to authenticated;
grant execute on function public.coord_obtener_ficha_tecnica(uuid)                to authenticated;
grant execute on function public.coord_resolver_ficha_tecnica(uuid, text, text)   to authenticated;


-- =====================================================================
-- 9. PUBLICACIÓN AUTOMÁTICA DEL FLUJO NUEVO  (DECISIÓN DEL BACKEND)
--
-- Requisitos acordados: registro básico aprobado + ficha técnica
-- aprobada + teléfono de contacto + ubicación GPS + meliponario activo
-- (+ responsable activo). Ya NO se pide autorización individual: la
-- cubren los términos y el aviso de privacidad aceptados al registrarse.
--
-- Hoy el backend publica con private.sincronizar_visibilidad_solicitud,
-- private.es_meliponario_publico y la regla
-- meliponarios_publicacion_autorizada_ck, que todavía exigen las dos
-- autorizaciones y el nombre de contacto. Si el equipo adopta el flujo
-- nuevo, esto lo deja coherente. Si prefieren escribirlo ellos, sirve
-- como referencia.
-- =====================================================================

-- 9.1 La regla de la tabla: público solo exige teléfono.
alter table public.meliponarios drop constraint if exists meliponarios_publicacion_autorizada_ck;
alter table public.meliponarios add constraint meliponarios_publicacion_autorizada_ck
  check (visibilidad = 'privado' or telefono_contacto_publico is not null);

-- 9.2 Referencia del contacto (aparece en la tabla de datos públicos).
alter table public.meliponarios
  add column if not exists referencia_contacto_publico text
    check (referencia_contacto_publico is null or char_length(referencia_contacto_publico) <= 300);

-- 9.3 Un solo lugar con los requisitos.
create or replace function private.cumple_requisitos_publicacion(p_meliponario_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from meliponarios m
    join perfiles p on p.id = m.responsable_principal_id and p.activo is true
    where m.id = p_meliponario_id
      and m.estado_operativo = 'activo'
      and nullif(btrim(coalesce(m.telefono_contacto_publico, '')), '') is not null
      and exists (select 1 from ubicaciones_meliponarios u where u.meliponario_id = m.id)
      and exists (
        select 1 from solicitudes_meliponario s
        where s.meliponario_id = m.id and s.estado = 'aprobada'
          and s.numero_intento = (select max(s2.numero_intento)
                                  from solicitudes_meliponario s2
                                  where s2.meliponario_id = m.id))
      and exists (
        select 1 from fichas_tecnicas f
        where f.meliponario_id = m.id and f.estado = 'aprobada')
  );
$$;

revoke all on function private.cumple_requisitos_publicacion(uuid) from public, anon, authenticated;

create or replace function private.recalcular_visibilidad_meliponario(p_meliponario_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nueva text := case when private.cumple_requisitos_publicacion(p_meliponario_id)
                       then 'publico' else 'privado' end;
begin
  update meliponarios
     set visibilidad = v_nueva, fecha_actualizacion = now()
   where id = p_meliponario_id and visibilidad is distinct from v_nueva;
end;
$$;

-- 9.4 El trigger actual de solicitudes usa los requisitos nuevos.
create or replace function private.sincronizar_visibilidad_solicitud()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.recalcular_visibilidad_meliponario(new.meliponario_id);
  return new;
end;
$$;

-- 9.5 Lo que leen el mapa, las fotos públicas y la ficha pública.
create or replace function private.es_meliponario_publico(p_meliponario_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.meliponarios m
    where m.id = p_meliponario_id and m.visibilidad = 'publico'
  ) and private.cumple_requisitos_publicacion(p_meliponario_id);
$$;

-- informacion_tecnica_verificada deja de ser siempre false.
-- (Si agregan la referencia del contacto o el nombre del responsable a
--  la salida, hay que cambiar también el tipo de retorno de la función
--  pública que la envuelve.)
create or replace function private.listar_meliponarios_publicos(p_id uuid default null)
returns table(id uuid, nombre text, descripcion text, municipio text, localidad text,
              latitud double precision, longitud double precision,
              nombre_contacto text, telefono_contacto text, categoria_marcador text,
              ofrece_venta_miel boolean, ofrece_visitas boolean,
              informacion_tecnica_verificada boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.nombre, m.descripcion, mu.nombre, l.nombre,
         extensions.st_y(u.punto)::double precision,
         extensions.st_x(u.punto)::double precision,
         coalesce(m.nombre_contacto_publico,
                  (select btrim(concat_ws(' ', p.nombre, p.apellidos))
                     from public.perfiles p where p.id = m.responsable_principal_id)),
         m.telefono_contacto_publico,
         m.categoria_marcador, m.ofrece_venta_miel, m.ofrece_visitas,
         exists (select 1 from public.fichas_tecnicas f
                 where f.meliponario_id = m.id and f.estado = 'aprobada')
  from public.meliponarios m
  join public.localidades l on l.id = m.localidad_id
  join public.municipios mu on mu.id = l.municipio_id
  join public.ubicaciones_meliponarios u on u.meliponario_id = m.id
  where (p_id is null or m.id = p_id)
    and private.es_meliponario_publico(m.id)
  order by m.fecha_creacion desc
$$;

-- 9.6 Guardar el contacto sin autorizaciones (reemplazo de
--     configurar_publicacion_meliponario para el flujo nuevo).
create or replace function public.guardar_contacto_meliponario(
  p_meliponario_id uuid,
  p_telefono       text,
  p_nombre         text default null,
  p_referencia     text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tel  text := nullif(btrim(coalesce(p_telefono, '')), '');
  v_nom  text := nullif(btrim(coalesce(p_nombre, '')), '');
  v_ref  text := nullif(btrim(coalesce(p_referencia, '')), '');
begin
  perform 1 from meliponarios m
   where m.id = p_meliponario_id and m.responsable_principal_id = auth.uid()
   for update;
  if not found then
    raise exception 'Meliponario inexistente o no es de tu propiedad' using errcode = '42501';
  end if;

  if v_tel is null or char_length(v_tel) not between 7 and 30 then
    raise exception 'El teléfono debe tener de 7 a 30 caracteres' using errcode = '22023';
  end if;
  if v_nom is not null and char_length(v_nom) not between 3 and 180 then
    raise exception 'El nombre de contacto debe tener de 3 a 180 caracteres' using errcode = '22023';
  end if;
  if v_ref is not null and char_length(v_ref) > 300 then
    raise exception 'La referencia del contacto admite 300 caracteres' using errcode = '22023';
  end if;

  update meliponarios
     set telefono_contacto_publico   = v_tel,
         nombre_contacto_publico     = v_nom,
         referencia_contacto_publico = v_ref,
         fecha_actualizacion         = now()
   where id = p_meliponario_id;

  perform private.recalcular_visibilidad_meliponario(p_meliponario_id);
end;
$$;

revoke all on function public.guardar_contacto_meliponario(uuid, text, text, text) from public, anon;
grant execute on function public.guardar_contacto_meliponario(uuid, text, text, text) to authenticated;

-- 9.7 Volver a calcular la visibilidad de todos con las reglas nuevas.
-- (Los ya publicados sin ficha técnica aprobada pasarán a privado.)
do $$
declare r record;
begin
  for r in select id from public.meliponarios loop
    perform private.recalcular_visibilidad_meliponario(r.id);
  end loop;
end;
$$;
