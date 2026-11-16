// =====================================================================
// EDGE FUNCTION «enviar-push»  (PROPUESTA PARA EL EQUIPO DE BACKEND)
//
// La llama un Database Webhook de Supabase:
//   tabla public.notificaciones_push, evento INSERT.
// Busca los teléfonos del destinatario (public.dispositivos_push) y
// envía la notificación con el servicio de Expo. Marca el resultado
// en la fila y borra los tokens que Expo reporta como inválidos.
//
// Variables (las pone Supabase): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
// Opcional: EXPO_ACCESS_TOKEN si se activa la seguridad de push en EAS.
// Ver migración 20261110000000_agenda_verificacion_push.sql.
//
// Está en JavaScript para no obligar al proyecto de la app a instalar
// TypeScript. Supabase la acepta igual; si el equipo prefiere TS, basta
// con renombrarla a index.ts.
// =====================================================================

import { createClient } from "jsr:@supabase/supabase-js@2";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

Deno.serve(async (req) => {
  const payload = await req.json().catch(() => null);
  const fila = payload?.record;

  if (payload?.type !== "INSERT" || !fila?.id || fila.estado !== "pendiente") {
    return new Response("ignorado", { status: 200 });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL"),
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
  );

  const { data: dispositivos } = await supabase
    .from("dispositivos_push")
    .select("token")
    .eq("usuario_id", fila.usuario_id);

  if (!dispositivos?.length) {
    await supabase
      .from("notificaciones_push")
      .update({ estado: "sin_dispositivo", fecha_envio: new Date().toISOString() })
      .eq("id", fila.id);
    return new Response("sin dispositivos", { status: 200 });
  }

  const mensajes = dispositivos.map((d) => ({
    to: d.token,
    title: fila.titulo,
    body: fila.cuerpo,
    data: fila.datos ?? {},
    sound: "default",
    channelId: "default",
  }));

  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const tokenExpo = Deno.env.get("EXPO_ACCESS_TOKEN");
  if (tokenExpo) headers.Authorization = `Bearer ${tokenExpo}`;

  try {
    const res = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(mensajes),
    });
    const cuerpo = await res.json();
    const tickets = cuerpo?.data ?? [];

    // Tokens que ya no sirven (app desinstalada, etc.).
    const invalidos = tickets
      .map((t, i) => (t.details?.error === "DeviceNotRegistered" ? mensajes[i].to : null))
      .filter(Boolean);
    if (invalidos.length) {
      await supabase.from("dispositivos_push").delete().in("token", invalidos);
    }

    const ok = res.ok && tickets.some((t) => t.status === "ok");
    await supabase
      .from("notificaciones_push")
      .update({
        estado: ok ? "enviada" : "error",
        detalle_error: ok ? null : JSON.stringify(cuerpo).slice(0, 500),
        fecha_envio: new Date().toISOString(),
      })
      .eq("id", fila.id);

    return new Response(ok ? "enviada" : "error", { status: 200 });
  } catch (e) {
    await supabase
      .from("notificaciones_push")
      .update({ estado: "error", detalle_error: String(e).slice(0, 500) })
      .eq("id", fila.id);
    return new Response("error", { status: 500 });
  }
});
