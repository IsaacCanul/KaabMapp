-- =====================================================================
-- SOLICITUDES DE CAMBIOS A MELIPONARIOS APROBADOS
-- (PROPUESTA PARA EL EQUIPO DE BACKEND — no se ejecuta desde la app)
--
-- Sustituye la propuesta anterior «editar_meliponarios_aprobados», en la
-- que los cambios se aplicaban directo.
--
-- Reglas acordadas con el equipo de la app (2026-11-09):
--   * Nadie cambia un meliponario aprobado directamente. Se crea una
--     solicitud de cambios; el meliponario (y su ficha pública) sigue
--     igual hasta que se aprueba.
--   * El CLIENTE (responsable principal) pide cambios a sus aprobados.
--     Los revisa un TRABAJADOR DE CAMPO (rol 4) con zona activa que
--     cubra la localidad del meliponario.
--   * El TRABAJADOR DE CAMPO no pide cambios: en un meliponario que el
--     coordinador le ASIGNÓ, verifica todos los datos durante la visita
--     y los corrige. Sus correcciones usan esta misma tabla con
--     rol_solicitante = 'verificacion' y se aplican directo cuando envía
--     la ficha técnica (guardar_ficha_tecnica, archivo 20261110).
--   * El coordinador (rol 3) y el admin (rol 1) pueden revisar cualquier
--     solicitud pendiente desde el panel web.
--   (Actualizado 2026-11-10: se quitó «meliponarios aprobados por mí».)
--   * Una sola solicitud abierta por meliponario.
--   * Las fotos nuevas se suben a una carpeta de la solicitud y solo se
--     agregan al meliponario al aprobar. Las fotos que no vienen en
--     «fotos_conservar» se retiran al aprobar.
--
-- Flujo que usa la app (src/services/edicionAprobadosApi.js):
--   1. solicitar_cambio_meliponario(id, datos, motivo) -> uuid  (estado «preparando»)
--   2. reservar_imagen_solicitud_cambio(...) + subida a Storage, por foto nueva
--   3. enviar_solicitud_cambio(id)                         (estado «pendiente»)
--   Revisor: bandeja_solicitudes_cambio(), obtener_solicitud_cambio(id),
--            resolver_solicitud_cambio(id, 'aprobar'|'rechazar', comentario)
--   Solicitante: mis_solicitudes_cambio()
--   Para abrir el formulario: obtener_meliponario_para_edicion(id)
--   (cliente dueño, o trabajador con el meliponario asignado).
--
-- p_datos = mismo formato que guardar_formulario_meliponario
-- (construirFormularioBackend en la app): localidad_id, nombre,
-- descripcion, referencia_ubicacion, especies[], ubicacion{},
-- ofrece_venta_miel, ofrece_visitas; MÁS
--   fotos_conservar: [{ imagen_id, posicion, descripcion }]   (opcional: si
--     NO viene, las fotos actuales se quedan como están y solo se agregan
--     las nuevas; la app lo omite cuando no pudo ver todas las fotos)
--   contacto: { telefono, nombre }   (solo el dueño; teléfono obligatorio
--     para publicar, nombre opcional)
--
-- Revisado contra el catálogo real de la base (consultas 2026-11-10).
--
-- PUNTOS A REVISAR POR BACKEND antes de aplicar:
--   1. Tabla de imágenes (confirmada con el catálogo, 2026-11-10):
--      imagenes_meliponario(id, meliponario_id, ruta_storage, posicion 1..5,
--      descripcion <= 250). La ruta DEBE empezar con «<meliponario_id>/»
--      (CHECK imagenes_meliponario_check); por eso las fotos de una
--      solicitud se guardan en  <meliponario_id>/cambios/<solicitud_id>/...
--   2. Storage (bucket «kaabmap-meliponarios»): políticas para que
--      a) el solicitante suba a  <meliponario_id>/cambios/<solicitud_id>/...
--         solo si existe una reserva suya en imagenes_solicitud_cambio, y
--      b) el revisor autorizado lea esos archivos (URL firmada).
--      Revisado: imagen_mia e imagen_visible_publicamente exigen que la
--      ruta exista en imagenes_meliponario, así que una foto pendiente NO
--      se ve en público antes de aprobarse. Las dos políticas nuevas
--      (subir fotos de solicitud y lectura para personal de campo) vienen
--      al final de la sección 2.
--      Al retirar fotos o rechazar, borrar los objetos de Storage
--      (desde una Edge Function o un job; aquí solo se borran las filas).
--   3. Tipo y esquema de ubicaciones_meliponarios.punto (se asume PostGIS
--      en «extensions»). Si ya existe una función privada que guarda
--      ubicación y especies, reutilizarla en private.aplicar_datos_meliponario.
--   4. Que la regla de cobertura sea la misma del registro.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 0. QUITAR LA PROPUESTA ANTERIOR (si se llegó a instalar)
-- ---------------------------------------------------------------------

drop function if exists public.editar_meliponario_aprobado(uuid, jsonb);
drop function if exists public.mis_meliponarios_aprobados_trabajador();


-- ---------------------------------------------------------------------
-- 1. TABLAS
-- ---------------------------------------------------------------------

create table if not exists public.solicitudes_cambio_meliponario (
  id                 uuid primary key default gen_random_uuid(),
  meliponario_id     uuid not null references public.meliponarios(id) on delete cascade,
  solicitado_por     uuid not null references public.perfiles(id),
  rol_solicitante    text not null check (rol_solicitante in ('cliente', 'verificacion')),
  estado             text not null default 'preparando'
                       check (estado in ('preparando', 'pendiente', 'aprobada', 'rechazada', 'cancelada')),
  datos_propuestos   jsonb not null,
  datos_anteriores   jsonb,
  motivo             text check (char_length(motivo) <= 500),
  revisado_por       uuid references public.perfiles(id),
  comentario_revisor text check (char_length(comentario_revisor) <= 1000),
  fecha_creacion     timestamptz not null default now(),
  fecha_envio        timestamptz,
  fecha_resolucion   timestamptz
);

-- Una sola solicitud abierta por meliponario.
create unique index if not exists solicitudes_cambio_abierta_uidx
  on public.solicitudes_cambio_meliponario (meliponario_id)
  where estado in ('preparando', 'pendiente');

create index if not exists solicitudes_cambio_estado_idx
  on public.solicitudes_cambio_meliponario (estado, fecha_envio);

create table if not exists public.imagenes_solicitud_cambio (
  id                  uuid primary key default gen_random_uuid(),
  solicitud_cambio_id uuid not null references public.solicitudes_cambio_meliponario(id) on delete cascade,
  ruta_storage        text not null unique,
  tipo_mime           text not null check (tipo_mime in ('image/jpeg', 'image/png', 'image/webp')),
  descripcion         text check (char_length(descripcion) <= 120),
  posicion            integer not null check (posicion between 1 and 5),
  fecha_creacion      timestamptz not null default now()
);

alter table public.solicitudes_cambio_meliponario enable row level security;
alter table public.imagenes_solicitud_cambio     enable row level security;
revoke all on table public.solicitudes_cambio_meliponario from anon, authenticated;
revoke all on table public.imagenes_solicitud_cambio     from anon, authenticated;


-- ---------------------------------------------------------------------
-- 2. AYUDANTES PRIVADOS
-- ---------------------------------------------------------------------

-- ¿Puede el usuario actual cambiar este meliponario aprobado?
--   'cliente'      = es el responsable principal (va a revisión).
--   'verificacion' = trabajador de campo (rol 4) con una visita técnica
--                    ASIGNADA y vigente de ese meliponario, en su zona
--                    activa (se aplica al enviar la ficha técnica).
--   NULL           = no puede.
create or replace function private.rol_edicion_aprobado(p_meliponario_id uuid)
returns text
language sql
security definer
set search_path = public
stable
as $$
  with ultima as (
    select s.estado
    from solicitudes_meliponario s
    where s.meliponario_id = p_meliponario_id
    order by s.numero_intento desc
    limit 1
  )
  select case
    when m.responsable_principal_id = auth.uid() then 'cliente'
    when p.rol_id = 4 and exists (
      select 1
      from asignaciones_visita_tecnica a
      join asignaciones_zona az     on az.usuario_id = auth.uid()
                                   and az.fecha_inicio <= now()
                                   and (az.fecha_fin is null or az.fecha_fin > now())
      join zonas z                  on z.id = az.zona_id and z.activo
      join zonas_localidades zl     on zl.zona_id = az.zona_id
                                   and zl.localidad_id = m.localidad_id
      where a.meliponario_id = m.id
        and a.trabajador_id = auth.uid()
        and a.estado = 'asignada'
    ) then 'verificacion'
  end
  from meliponarios m
  join ultima u   on u.estado = 'aprobada'
  join perfiles p on p.id = auth.uid() and p.activo
  where m.id = p_meliponario_id
    and coalesce(m.estado_operativo, '') <> 'desactivado';
$$;

-- ¿Puede el usuario actual revisar esta solicitud?
--   Rol 4: solicitudes de CLIENTES, en su zona activa, que no sean suyas.
--   Rol 1 y 3: cualquiera (incluidas las de trabajadores).
create or replace function private.puede_revisar_cambio(p_solicitud_cambio_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from solicitudes_cambio_meliponario sc
    join meliponarios m on m.id = sc.meliponario_id
    join perfiles p     on p.id = auth.uid() and p.activo
    where sc.id = p_solicitud_cambio_id
      and sc.solicitado_por <> auth.uid()
      and (
        p.rol_id in (1, 3)
        or (
          p.rol_id = 4
          and sc.rol_solicitante = 'cliente'
          and exists (
            select 1
            from asignaciones_zona az
            join zonas z              on z.id = az.zona_id and z.activo
            join zonas_localidades zl on zl.zona_id = az.zona_id
            where az.usuario_id = auth.uid()
              and zl.localidad_id = m.localidad_id
              and az.fecha_inicio <= now()
              and (az.fecha_fin is null or az.fecha_fin > now())
          )
        )
      )
  );
$$;

-- Datos de un meliponario con nombres resueltos (misma forma para
-- «actual» y «propuesto» en obtener_solicitud_cambio).
create or replace function private.resumen_datos_meliponario(
  p_localidad_id uuid,
  p_datos        jsonb
)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'nombre',               p_datos->>'nombre',
    'descripcion',          p_datos->>'descripcion',
    'referencia_ubicacion', p_datos->>'referencia_ubicacion',
    'localidad_id',         p_localidad_id,
    'localidad',            l.nombre,
    'municipio',            mu.nombre,
    'ofrece_venta_miel',    coalesce((p_datos->>'ofrece_venta_miel')::boolean, false),
    'ofrece_visitas',       coalesce((p_datos->>'ofrece_visitas')::boolean, false),
    'latitud',              coalesce(p_datos->'ubicacion'->'latitud',  p_datos->'latitud'),
    'longitud',             coalesce(p_datos->'ubicacion'->'longitud', p_datos->'longitud'),
    'especies', coalesce((
      select jsonb_agg(jsonb_build_object(
        'especie_id',        e->>'especie_id',
        'nombre_comun',      es.nombre_comun,
        'nombre_cientifico', es.nombre_cientifico,
        'cantidad_cajas',    coalesce((e->>'cantidad_cajas')::integer, 0),
        'cantidad_jobones',  coalesce((e->>'cantidad_jobones')::integer, 0)))
      from jsonb_array_elements(coalesce(p_datos->'especies', '[]'::jsonb)) e
      left join especies es on es.id = (e->>'especie_id')::uuid
    ), '[]'::jsonb)
  )
  from (select 1) x
  left join localidades l on l.id = p_localidad_id
  left join municipios mu on mu.id = l.municipio_id;
$$;

-- Validación de los datos propuestos (misma regla del registro).
create or replace function private.validar_datos_meliponario(p_datos jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_localidad uuid := nullif(p_datos->>'localidad_id', '')::uuid;
  v_nombre    text := btrim(coalesce(p_datos->>'nombre', ''));
  v_lat       double precision := (p_datos->'ubicacion'->>'latitud')::double precision;
  v_lon       double precision := (p_datos->'ubicacion'->>'longitud')::double precision;
begin
  if char_length(v_nombre) not between 3 and 160 then
    raise exception 'El nombre debe tener entre 3 y 160 caracteres' using errcode = '22023';
  end if;

  if v_localidad is null or not exists (select 1 from localidades where id = v_localidad) then
    raise exception 'Localidad no válida' using errcode = '22023';
  end if;

  if not exists (
    select 1 from zonas_localidades zl
    join zonas z on z.id = zl.zona_id and z.activo
    where zl.localidad_id = v_localidad
  ) then
    raise exception 'Localidad fuera de cobertura territorial activa' using errcode = '22023';
  end if;

  if v_lat is null or v_lon is null or abs(v_lat) > 90 or abs(v_lon) > 180 then
    raise exception 'Ubicación no válida' using errcode = '22023';
  end if;

  if jsonb_typeof(p_datos->'especies') <> 'array'
     or jsonb_array_length(p_datos->'especies') not between 1 and 50 then
    raise exception 'Declara entre 1 y 50 especies' using errcode = '22023';
  end if;

  if p_datos ? 'fotos_conservar' and jsonb_typeof(p_datos->'fotos_conservar') <> 'array' then
    raise exception 'fotos_conservar debe ser una lista' using errcode = '22023';
  end if;

  -- Mismas reglas que meliponarios_contacto_publico_ck.
  if p_datos ? 'contacto' then
    if char_length(btrim(coalesce(p_datos->'contacto'->>'telefono', ''))) not between 7 and 30 then
      raise exception 'El teléfono de contacto debe tener de 7 a 30 caracteres' using errcode = '22023';
    end if;
    if nullif(btrim(coalesce(p_datos->'contacto'->>'nombre', '')), '') is not null
       and char_length(btrim(p_datos->'contacto'->>'nombre')) not between 3 and 180 then
      raise exception 'El nombre de contacto debe tener de 3 a 180 caracteres' using errcode = '22023';
    end if;
  end if;
end;
$$;

-- Aplica los datos aprobados al meliponario (solo se llama al aprobar).
create or replace function private.aplicar_datos_meliponario(
  p_meliponario_id uuid,
  p_datos          jsonb
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_miel    boolean := coalesce((p_datos->>'ofrece_venta_miel')::boolean, false);
  v_visitas boolean := coalesce((p_datos->>'ofrece_visitas')::boolean, false);
  v_lat     double precision := (p_datos->'ubicacion'->>'latitud')::double precision;
  v_lon     double precision := (p_datos->'ubicacion'->>'longitud')::double precision;
  v_esp     jsonb;
begin
  update meliponarios set
    nombre               = btrim(p_datos->>'nombre'),
    descripcion          = nullif(btrim(coalesce(p_datos->>'descripcion', '')), ''),
    referencia_ubicacion = nullif(btrim(coalesce(p_datos->>'referencia_ubicacion', '')), ''),
    localidad_id         = (p_datos->>'localidad_id')::uuid,
    ofrece_venta_miel    = v_miel,
    ofrece_visitas       = v_visitas,
    categoria_marcador   = case
                             when v_miel and v_visitas then 'ambos'
                             when v_miel then 'miel'
                             when v_visitas then 'visitas'
                             else null   -- AJUSTAR al valor que usa actualizar_actividades_meliponario
                           end,
    fecha_actualizacion  = now()
  where id = p_meliponario_id;

  -- Contacto público (solo viene en solicitudes del dueño). Mientras siga
  -- la regla meliponarios_publicacion_autorizada_ck, se marcan las
  -- autorizaciones igual que configurar_publicacion_meliponario; con el
  -- flujo nuevo (archivo 20261110, sección 9) ya no hacen falta.
  if p_datos ? 'contacto' then
    update meliponarios m set
      telefono_contacto_publico      = btrim(p_datos->'contacto'->>'telefono'),
      nombre_contacto_publico        = coalesce(
        nullif(btrim(coalesce(p_datos->'contacto'->>'nombre', '')), ''),
        m.nombre_contacto_publico,
        (select left(btrim(concat_ws(' ', p.nombre, p.apellidos)), 180)
           from perfiles p where p.id = m.responsable_principal_id)),
      autorizacion_ubicacion_exacta  = true,
      autorizacion_contacto_publico  = true,
      fecha_autorizacion_publicacion = coalesce(m.fecha_autorizacion_publicacion, now())
    where m.id = p_meliponario_id;
  end if;

  insert into ubicaciones_meliponarios (meliponario_id, punto, metodo_captura, precision_metros, fecha_captura, fecha_actualizacion)
  values (
    p_meliponario_id,
    st_setsrid(st_makepoint(v_lon, v_lat), 4326),
    coalesce(p_datos->'ubicacion'->>'metodo_captura', 'mapa'),
    nullif(p_datos->'ubicacion'->>'precision_metros', '')::numeric,
    now(),
    now()
  )
  on conflict (meliponario_id) do update set
    punto               = excluded.punto,
    metodo_captura      = excluded.metodo_captura,
    precision_metros    = excluded.precision_metros,
    fecha_actualizacion = now();

  delete from meliponarios_especies_declaradas where meliponario_id = p_meliponario_id;

  for v_esp in select * from jsonb_array_elements(p_datos->'especies') loop
    insert into meliponarios_especies_declaradas (meliponario_id, especie_id, cantidad_cajas, cantidad_jobones)
    values (
      p_meliponario_id,
      (v_esp->>'especie_id')::uuid,
      greatest(coalesce((v_esp->>'cantidad_cajas')::integer, 0), 0),
      greatest(coalesce((v_esp->>'cantidad_jobones')::integer, 0), 0)
    );
  end loop;
end;
$$;

revoke all on function private.rol_edicion_aprobado(uuid)                 from public, anon, authenticated;
revoke all on function private.puede_revisar_cambio(uuid)                 from public, anon, authenticated;
revoke all on function private.resumen_datos_meliponario(uuid, jsonb)     from public, anon, authenticated;
revoke all on function private.validar_datos_meliponario(jsonb)           from public, anon, authenticated;
revoke all on function private.aplicar_datos_meliponario(uuid, jsonb)     from public, anon, authenticated;


-- Total de fotos con que quedaría el meliponario si se aplica la solicitud.
create or replace function private.total_fotos_solicitud(p_solicitud_cambio_id uuid)
returns integer
language sql
security definer
set search_path = public
stable
as $$
  select (case
            when sc.datos_propuestos ? 'fotos_conservar'
              then jsonb_array_length(sc.datos_propuestos->'fotos_conservar')
            else (select count(*) from imagenes_meliponario i
                  where i.meliponario_id = sc.meliponario_id)
          end
          + (select count(*) from imagenes_solicitud_cambio n
             where n.solicitud_cambio_id = sc.id))::integer
  from solicitudes_cambio_meliponario sc
  where sc.id = p_solicitud_cambio_id;
$$;

-- Recalcula la visibilidad con las REGLAS ACTUALES del backend (las de
-- private.sincronizar_visibilidad_solicitud). El archivo 20261110
-- (sección 9) la reemplaza por las reglas del flujo nuevo.
create or replace function private.recalcular_visibilidad_meliponario(p_meliponario_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_publicar boolean;
begin
  select
    m.autorizacion_ubicacion_exacta is true
    and m.autorizacion_contacto_publico is true
    and m.nombre_contacto_publico is not null
    and m.telefono_contacto_publico is not null
    and m.fecha_autorizacion_publicacion is not null
    and p.activo is true
    and exists (select 1 from ubicaciones_meliponarios u where u.meliponario_id = m.id)
    and exists (
      select 1 from solicitudes_meliponario s
      where s.meliponario_id = m.id and s.estado = 'aprobada'
        and s.numero_intento = (select max(s2.numero_intento)
                                from solicitudes_meliponario s2
                                where s2.meliponario_id = m.id))
  into v_publicar
  from meliponarios m
  join perfiles p on p.id = m.responsable_principal_id
  where m.id = p_meliponario_id;

  update meliponarios m
     set visibilidad = case when coalesce(v_publicar, false) then 'publico' else 'privado' end,
         fecha_actualizacion = now()
   where m.id = p_meliponario_id
     and m.visibilidad is distinct from
         (case when coalesce(v_publicar, false) then 'publico' else 'privado' end);
end;
$$;

-- ¿Puede el trabajador/coordinador ver las fotos de este meliponario?
--   Trabajador (rol 4) con visita técnica asignada vigente, o que tiene
--   tomada su solicitud de registro; coordinador (rol 3) de la zona.
create or replace function private.campo_puede_ver_meliponario(p_meliponario_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
           select 1 from asignaciones_visita_tecnica a
           where a.meliponario_id = p_meliponario_id
             and a.trabajador_id = auth.uid()
             and a.estado = 'asignada'
             and private.usuario_zona_meliponario(auth.uid(), 4::smallint, p_meliponario_id))
      or exists (
           select 1 from solicitudes_meliponario s
           where s.meliponario_id = p_meliponario_id
             and s.estado = 'en_revision'
             and s.trabajador_revisor_id = auth.uid())
      or private.usuario_zona_meliponario(auth.uid(), 3::smallint, p_meliponario_id);
$$;

-- Storage: fotos de meliponarios visibles para personal de campo.
create or replace function private.imagen_visible_para_campo(p_ruta text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from imagenes_meliponario i
    where i.ruta_storage = p_ruta
      and private.campo_puede_ver_meliponario(i.meliponario_id)
  );
$$;

-- Storage: subir una foto reservada en una solicitud propia «preparando».
create or replace function private.imagen_solicitud_mia(p_ruta text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from imagenes_solicitud_cambio n
    join solicitudes_cambio_meliponario sc on sc.id = n.solicitud_cambio_id
    where n.ruta_storage = p_ruta
      and sc.solicitado_por = auth.uid()
      and sc.estado = 'preparando'
  );
$$;

-- Storage: ver las fotos nuevas de una solicitud (quien la pidió o quien
-- puede revisarla, incluido el coordinador para las de verificación).
create or replace function private.imagen_solicitud_visible(p_ruta text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from imagenes_solicitud_cambio n
    join solicitudes_cambio_meliponario sc on sc.id = n.solicitud_cambio_id
    where n.ruta_storage = p_ruta
      and (sc.solicitado_por = auth.uid()
           or private.puede_revisar_cambio(sc.id)
           or private.usuario_zona_meliponario(auth.uid(), 3::smallint, sc.meliponario_id))
  );
$$;

revoke all on function private.total_fotos_solicitud(uuid)              from public, anon, authenticated;
revoke all on function private.recalcular_visibilidad_meliponario(uuid) from public, anon, authenticated;
revoke all on function private.campo_puede_ver_meliponario(uuid)        from public, anon, authenticated;
-- Las de Storage las evalúan las políticas como «authenticated».
revoke all on function private.imagen_visible_para_campo(text)  from public, anon;
revoke all on function private.imagen_solicitud_mia(text)       from public, anon;
revoke all on function private.imagen_solicitud_visible(text)   from public, anon;
grant execute on function private.imagen_visible_para_campo(text) to authenticated;
grant execute on function private.imagen_solicitud_mia(text)      to authenticated;
grant execute on function private.imagen_solicitud_visible(text)  to authenticated;

drop policy if exists kaabmap_fotos_leer_campo on storage.objects;
create policy kaabmap_fotos_leer_campo on storage.objects
  for select to authenticated
  using (bucket_id = 'kaabmap-meliponarios'
         and (private.imagen_visible_para_campo(name)
              or private.imagen_solicitud_visible(name)));

drop policy if exists kaabmap_fotos_insertar_solicitud on storage.objects;
create policy kaabmap_fotos_insertar_solicitud on storage.objects
  for insert to authenticated
  with check (bucket_id = 'kaabmap-meliponarios'
              and private.imagen_solicitud_mia(name));


-- ---------------------------------------------------------------------
-- 3. ABRIR EL FORMULARIO (cliente dueño o trabajador asignado)
-- ---------------------------------------------------------------------

-- Datos actuales en formato de formulario (también sirve de «actual»
-- y de historial en las solicitudes).
create or replace function private.datos_actuales_meliponario(p_meliponario_id uuid)
returns jsonb
language sql
security definer
set search_path = public, extensions
stable
as $$
  select jsonb_build_object(
    'id', m.id,
    'nombre', m.nombre,
    'descripcion', m.descripcion,
    'referencia_ubicacion', m.referencia_ubicacion,
    'localidad_id', m.localidad_id,
    'localidad', l.nombre,
    'municipio_id', l.municipio_id,
    'municipio', mu.nombre,
    'ofrece_venta_miel', m.ofrece_venta_miel,
    'ofrece_visitas', m.ofrece_visitas,
    'latitud',  st_y(um.punto::geometry),
    'longitud', st_x(um.punto::geometry),
    'ubicacion', jsonb_build_object(
      'latitud',  st_y(um.punto::geometry),
      'longitud', st_x(um.punto::geometry)),
    'metodo_captura', um.metodo_captura,
    'precision_metros', um.precision_metros,
    'responsable', jsonb_build_object('nombre', rp.nombre, 'apellidos', rp.apellidos),
    'especies', coalesce((
      select jsonb_agg(jsonb_build_object(
        'especie_id', d.especie_id,
        'cantidad_cajas', d.cantidad_cajas,
        'cantidad_jobones', d.cantidad_jobones))
      from meliponarios_especies_declaradas d
      where d.meliponario_id = m.id
    ), '[]'::jsonb)
  )
  from meliponarios m
  left join localidades l  on l.id = m.localidad_id
  left join municipios mu  on mu.id = l.municipio_id
  left join ubicaciones_meliponarios um on um.meliponario_id = m.id
  left join perfiles rp    on rp.id = m.responsable_principal_id
  where m.id = p_meliponario_id;
$$;

revoke all on function private.datos_actuales_meliponario(uuid) from public, anon, authenticated;

-- Incluye las fotos (el trabajador asignado no puede usar
-- listar_imagenes_meliponario si el meliponario es privado) y el total,
-- para que la app sepa si las vio todas.
create or replace function public.obtener_meliponario_para_edicion(p_meliponario_id uuid)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select private.datos_actuales_meliponario(p_meliponario_id)
         || jsonb_build_object(
              'fotos', coalesce((
                select jsonb_agg(jsonb_build_object(
                  'id', i.id, 'ruta_storage', i.ruta_storage,
                  'posicion', i.posicion, 'descripcion', i.descripcion)
                  order by i.posicion)
                from imagenes_meliponario i
                where i.meliponario_id = p_meliponario_id
              ), '[]'::jsonb),
              'total_fotos', (select count(*) from imagenes_meliponario i
                              where i.meliponario_id = p_meliponario_id))
  where private.rol_edicion_aprobado(p_meliponario_id) is not null;
$$;


-- ---------------------------------------------------------------------
-- 4. CREAR LA SOLICITUD (queda «preparando»)
--    Si ya había una «preparando» del mismo usuario (envío que falló a
--    la mitad), se reemplaza. Si hay una «pendiente», se rechaza.
-- ---------------------------------------------------------------------

create or replace function public.solicitar_cambio_meliponario(
  p_meliponario_id uuid,
  p_datos          jsonb,
  p_motivo         text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rol      text := private.rol_edicion_aprobado(p_meliponario_id);
  v_abierta  record;
  v_id       uuid;
  v_conserva integer;
begin
  if v_rol is null then
    raise exception 'Solo puedes cambiar un meliponario aprobado que sea tuyo o que tengas asignado'
      using errcode = '42501';
  end if;

  perform private.validar_datos_meliponario(p_datos);

  -- Las fotos a conservar deben ser de este meliponario.
  select count(*) into v_conserva
  from jsonb_array_elements(coalesce(p_datos->'fotos_conservar', '[]'::jsonb)) f
  where not exists (
    select 1 from imagenes_meliponario i
    where i.id = (f->>'imagen_id')::uuid and i.meliponario_id = p_meliponario_id
  );

  if v_conserva > 0 then
    raise exception 'Hay fotografías que no pertenecen a este meliponario' using errcode = '22023';
  end if;

  select id, estado, solicitado_por into v_abierta
  from solicitudes_cambio_meliponario
  where meliponario_id = p_meliponario_id
    and estado in ('preparando', 'pendiente')
  for update;

  if found then
    if v_abierta.estado = 'pendiente' or v_abierta.solicitado_por <> auth.uid() then
      raise exception 'Ya hay una solicitud de cambios en revisión para este meliponario'
        using errcode = '23505';
    end if;

    -- Reintento: se reemplaza la que quedó a medias.
    delete from imagenes_solicitud_cambio where solicitud_cambio_id = v_abierta.id;
    update solicitudes_cambio_meliponario
       set datos_propuestos = p_datos,
           motivo           = nullif(btrim(coalesce(p_motivo, '')), ''),
           fecha_creacion   = now()
     where id = v_abierta.id;
    return v_abierta.id;
  end if;

  insert into solicitudes_cambio_meliponario
    (meliponario_id, solicitado_por, rol_solicitante, datos_propuestos, motivo)
  values
    (p_meliponario_id, auth.uid(), v_rol, p_datos, nullif(btrim(coalesce(p_motivo, '')), ''))
  returning id into v_id;

  return v_id;
end;
$$;


-- ---------------------------------------------------------------------
-- 5. RESERVAR UNA FOTO NUEVA DE LA SOLICITUD
--    Regresa { bucket_id, ruta_storage } como reservar_imagen_meliponario.
-- ---------------------------------------------------------------------

create or replace function public.reservar_imagen_solicitud_cambio(
  p_solicitud_cambio_id uuid,
  p_tipo_mime           text,
  p_posicion            integer,
  p_descripcion         text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sc    record;
  v_total integer;
  v_ruta  text;
begin
  select * into v_sc
  from solicitudes_cambio_meliponario
  where id = p_solicitud_cambio_id
    and solicitado_por = auth.uid()
    and estado = 'preparando';

  if not found then
    raise exception 'La solicitud no existe o ya fue enviada' using errcode = '42501';
  end if;

  select private.total_fotos_solicitud(v_sc.id) into v_total;

  if v_total >= 5 then
    raise exception 'Máximo 5 fotografías por meliponario' using errcode = '22023';
  end if;

  v_ruta := format(
    '%s/cambios/%s/%s.%s',
    v_sc.meliponario_id,
    v_sc.id,
    gen_random_uuid(),
    case p_tipo_mime when 'image/png' then 'png' when 'image/webp' then 'webp' else 'jpg' end
  );

  insert into imagenes_solicitud_cambio (solicitud_cambio_id, ruta_storage, tipo_mime, descripcion, posicion)
  values (v_sc.id, v_ruta, p_tipo_mime,
          nullif(btrim(coalesce(p_descripcion, '')), ''), p_posicion);

  return jsonb_build_object('bucket_id', 'kaabmap-meliponarios', 'ruta_storage', v_ruta);
end;
$$;


-- ---------------------------------------------------------------------
-- 6. ENVIAR A REVISIÓN
-- ---------------------------------------------------------------------

create or replace function public.enviar_solicitud_cambio(p_solicitud_cambio_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sc    record;
  v_total integer;
begin
  select * into v_sc
  from solicitudes_cambio_meliponario
  where id = p_solicitud_cambio_id
    and solicitado_por = auth.uid()
    and estado = 'preparando'
  for update;

  if not found then
    raise exception 'La solicitud no existe o ya fue enviada' using errcode = '42501';
  end if;

  if v_sc.rol_solicitante = 'verificacion' then
    raise exception 'Las correcciones de una visita se aplican al enviar la ficha técnica'
      using errcode = '22023';
  end if;

  select private.total_fotos_solicitud(v_sc.id) into v_total;

  if v_total not between 2 and 5 then
    raise exception 'El meliponario debe quedar con entre 2 y 5 fotografías' using errcode = '22023';
  end if;

  update solicitudes_cambio_meliponario
     set estado = 'pendiente', fecha_envio = now()
   where id = v_sc.id;
end;
$$;


-- ---------------------------------------------------------------------
-- 7. MIS SOLICITUDES (la más reciente de cada meliponario)
-- ---------------------------------------------------------------------

create or replace function public.mis_solicitudes_cambio()
returns table (
  solicitud_cambio_id uuid,
  meliponario_id      uuid,
  nombre_meliponario  text,
  estado              text,
  fecha_solicitud     timestamptz,
  fecha_envio         timestamptz,
  fecha_resolucion    timestamptz,
  comentario_revisor  text
)
language sql
security definer
set search_path = public
stable
as $$
  select distinct on (sc.meliponario_id)
    sc.id, sc.meliponario_id, m.nombre, sc.estado,
    sc.fecha_creacion, sc.fecha_envio, sc.fecha_resolucion, sc.comentario_revisor
  from solicitudes_cambio_meliponario sc
  join meliponarios m on m.id = sc.meliponario_id
  where sc.solicitado_por = auth.uid()
    and sc.estado <> 'preparando'
  order by sc.meliponario_id, sc.fecha_creacion desc;
$$;


-- ---------------------------------------------------------------------
-- 8. BANDEJA DEL REVISOR (pendientes que puede revisar)
-- ---------------------------------------------------------------------

create or replace function public.bandeja_solicitudes_cambio()
returns table (
  solicitud_cambio_id uuid,
  meliponario_id      uuid,
  nombre_meliponario  text,
  localidad_nombre    text,
  solicitante_nombre  text,
  rol_solicitante     text,
  fecha_envio         timestamptz
)
language sql
security definer
set search_path = public
stable
as $$
  select sc.id, sc.meliponario_id, m.nombre, l.nombre,
         btrim(concat_ws(' ', p.nombre, p.apellidos)), sc.rol_solicitante, sc.fecha_envio
  from solicitudes_cambio_meliponario sc
  join meliponarios m     on m.id = sc.meliponario_id
  left join localidades l on l.id = m.localidad_id
  left join perfiles p    on p.id = sc.solicitado_por
  where sc.estado = 'pendiente'
    and private.puede_revisar_cambio(sc.id)
  order by sc.fecha_envio;
$$;


-- ---------------------------------------------------------------------
-- 9. DETALLE: ACTUAL FRENTE A PROPUESTO (solicitante o revisor)
-- ---------------------------------------------------------------------

create or replace function public.obtener_solicitud_cambio(p_solicitud_cambio_id uuid)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'solicitud_cambio_id', sc.id,
    'meliponario_id',      sc.meliponario_id,
    'estado',              sc.estado,
    'motivo',              sc.motivo,
    'rol_solicitante',     sc.rol_solicitante,
    'solicitante_nombre',  btrim(concat_ws(' ', p.nombre, p.apellidos)),
    'fecha_envio',         sc.fecha_envio,
    'comentario_revisor',  sc.comentario_revisor,
    'actual', private.resumen_datos_meliponario(
                m.localidad_id,
                coalesce(sc.datos_anteriores, private.datos_actuales_meliponario(m.id))),
    'propuesto', private.resumen_datos_meliponario(
                (sc.datos_propuestos->>'localidad_id')::uuid, sc.datos_propuestos),
    'fotos_actuales', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'ruta_storage', i.ruta_storage, 'posicion', i.posicion,
        'descripcion', i.descripcion,
        'se_conserva', exists (
          select 1 from jsonb_array_elements(coalesce(sc.datos_propuestos->'fotos_conservar', '[]'::jsonb)) f
          where (f->>'imagen_id')::uuid = i.id))
        order by i.posicion)
      from imagenes_meliponario i
      where i.meliponario_id = sc.meliponario_id
    ), '[]'::jsonb),
    'fotos_nuevas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', n.id, 'ruta_storage', n.ruta_storage, 'posicion', n.posicion,
        'descripcion', n.descripcion)
        order by n.posicion)
      from imagenes_solicitud_cambio n
      where n.solicitud_cambio_id = sc.id
    ), '[]'::jsonb)
  )
  from solicitudes_cambio_meliponario sc
  join meliponarios m  on m.id = sc.meliponario_id
  left join perfiles p on p.id = sc.solicitado_por
  where sc.id = p_solicitud_cambio_id
    and (sc.solicitado_por = auth.uid() or private.puede_revisar_cambio(sc.id));
$$;


-- ---------------------------------------------------------------------
-- 10a. APLICAR UNA SOLICITUD (datos + fotos). No cambia su estado.
--      La usan resolver_solicitud_cambio (cliente) y
--      guardar_ficha_tecnica (verificación del trabajador).
-- ---------------------------------------------------------------------

create or replace function private.aplicar_solicitud_cambio(p_solicitud_cambio_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sc record;
  v_n  record;
begin
  select * into v_sc
  from solicitudes_cambio_meliponario
  where id = p_solicitud_cambio_id
  for update;

  -- Se vuelve a validar por si cambió la cobertura mientras esperaba.
  perform private.validar_datos_meliponario(v_sc.datos_propuestos);

  update solicitudes_cambio_meliponario
     set datos_anteriores = private.datos_actuales_meliponario(v_sc.meliponario_id)
   where id = v_sc.id;

  perform private.aplicar_datos_meliponario(v_sc.meliponario_id, v_sc.datos_propuestos);

  -- Fotos: quitar las no conservadas, ordenar las que se quedan y
  -- pasar las nuevas al meliponario. Sin «fotos_conservar» las fotos
  -- actuales no se tocan.
  if v_sc.datos_propuestos ? 'fotos_conservar' then
  delete from imagenes_meliponario i
  where i.meliponario_id = v_sc.meliponario_id
    and not exists (
      select 1 from jsonb_array_elements(coalesce(v_sc.datos_propuestos->'fotos_conservar', '[]'::jsonb)) f
      where (f->>'imagen_id')::uuid = i.id
    );
  -- Pendiente para backend: borrar de Storage los objetos de las fotos quitadas.

  update imagenes_meliponario i
     set posicion    = (f->>'posicion')::integer,
         descripcion = nullif(btrim(coalesce(f->>'descripcion', '')), '')
    from jsonb_array_elements(coalesce(v_sc.datos_propuestos->'fotos_conservar', '[]'::jsonb)) f
   where i.id = (f->>'imagen_id')::uuid
     and i.meliponario_id = v_sc.meliponario_id;
  end if;

  -- Fotos nuevas: una por una, cada una en la primera posición libre (1 a 5).
  for v_n in
    select * from imagenes_solicitud_cambio
    where solicitud_cambio_id = v_sc.id
    order by posicion
  loop
    insert into imagenes_meliponario (meliponario_id, ruta_storage, descripcion, posicion)
    values (
      v_sc.meliponario_id, v_n.ruta_storage, v_n.descripcion,
      (select min(g.pos) from generate_series(1, 5) g(pos)
       where not exists (select 1 from imagenes_meliponario i
                         where i.meliponario_id = v_sc.meliponario_id and i.posicion = g.pos))
    );
  end loop;

  -- La visibilidad pública depende de estos datos (contacto, ubicación).
  perform private.recalcular_visibilidad_meliponario(v_sc.meliponario_id);
end;
$$;

revoke all on function private.aplicar_solicitud_cambio(uuid) from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 10. RESOLVER: APROBAR (aplica todo) O RECHAZAR (no cambia nada)
-- ---------------------------------------------------------------------

create or replace function public.resolver_solicitud_cambio(
  p_solicitud_cambio_id uuid,
  p_decision            text,
  p_comentario          text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sc         record;
  v_comentario text := nullif(btrim(coalesce(p_comentario, '')), '');
begin
  if p_decision not in ('aprobar', 'rechazar') then
    raise exception 'Decisión no válida' using errcode = '22023';
  end if;

  if not private.puede_revisar_cambio(p_solicitud_cambio_id) then
    raise exception 'No puedes revisar esta solicitud de cambios' using errcode = '42501';
  end if;

  select * into v_sc
  from solicitudes_cambio_meliponario
  where id = p_solicitud_cambio_id and estado = 'pendiente'
  for update;

  if not found then
    raise exception 'La solicitud ya fue resuelta' using errcode = '22023';
  end if;

  if p_decision = 'rechazar' then
    if v_comentario is null or char_length(v_comentario) < 5 then
      raise exception 'Explica por qué se rechazan los cambios' using errcode = '22023';
    end if;

    update solicitudes_cambio_meliponario
       set estado = 'rechazada', revisado_por = auth.uid(),
           comentario_revisor = v_comentario, fecha_resolucion = now()
     where id = v_sc.id;
    -- Pendiente para backend: borrar de Storage las fotos nuevas de la solicitud.
    return;
  end if;

  perform private.aplicar_solicitud_cambio(v_sc.id);

  update solicitudes_cambio_meliponario
     set estado = 'aprobada', revisado_por = auth.uid(),
         comentario_revisor = v_comentario, fecha_resolucion = now()
   where id = v_sc.id;
end;
$$;


-- ---------------------------------------------------------------------
-- 11. PERMISOS
-- ---------------------------------------------------------------------

revoke all on function public.obtener_meliponario_para_edicion(uuid)                       from public, anon;
revoke all on function public.solicitar_cambio_meliponario(uuid, jsonb, text)              from public, anon;
revoke all on function public.reservar_imagen_solicitud_cambio(uuid, text, integer, text)  from public, anon;
revoke all on function public.enviar_solicitud_cambio(uuid)                                from public, anon;
revoke all on function public.mis_solicitudes_cambio()                                     from public, anon;
revoke all on function public.bandeja_solicitudes_cambio()                                 from public, anon;
revoke all on function public.obtener_solicitud_cambio(uuid)                               from public, anon;
revoke all on function public.resolver_solicitud_cambio(uuid, text, text)                  from public, anon;

grant execute on function public.obtener_meliponario_para_edicion(uuid)                      to authenticated;
grant execute on function public.solicitar_cambio_meliponario(uuid, jsonb, text)             to authenticated;
grant execute on function public.reservar_imagen_solicitud_cambio(uuid, text, integer, text) to authenticated;
grant execute on function public.enviar_solicitud_cambio(uuid)                               to authenticated;
grant execute on function public.mis_solicitudes_cambio()                                    to authenticated;
grant execute on function public.bandeja_solicitudes_cambio()                                to authenticated;
grant execute on function public.obtener_solicitud_cambio(uuid)                              to authenticated;
grant execute on function public.resolver_solicitud_cambio(uuid, text, text)                 to authenticated;
