import AsyncStorage from "@react-native-async-storage/async-storage";

import { getSesionConRespaldo, supabase } from "../lib/supabase";
import { getMisMeliponariosRequest } from "./meliponariosApi";
import { getBandejaSolicitudesTerritorialesRequest } from "./territorialApi";
import { agendaRequest, bandejaRevisionesRequest } from "./coordinacionApi";
import {
  DIAS_MAX_CALENDARIO,
  formatearProgramacion,
  getMisVisitasAsignadasRequest,
  hoyMexico,
  sumarDias,
  visitasClienteRequest,
} from "./fichaTecnicaApi";


/* =====================================================
   NOTIFICACIONES DENTRO DE LA APP

   Se generan con los datos que ya existen en Supabase (estado de
   cada solicitud, bandeja del trabajador y formularios técnicos de
   los meliponarios asignados). Lo que el usuario ya leyó se guarda
   en el teléfono.

   Cada notificación tiene un id estable que incluye el estado y el
   intento: si la solicitud cambia de estado, aparece una nueva.

   Forma: {
     id, tipo, titulo, mensaje, fecha,
     destino: { tab, screen, params }  // a dónde lleva al tocarla
   }
===================================================== */

const FIELD_WORKER_ROLE_ID = 4;
const COORDINATOR_ROLE_ID = 3;

const nombre = (m) => m?.nombre || m?.nombre_meliponario || "tu meliponario";


/* PARA QUIEN REGISTRA MELIPONARIOS */

function notificacionesDeRegistros(registros, visitasCliente = []) {
  const lista = [];
  const destino = { tab: "Mis registros", screen: "MyMeliponarios" };

  for (const m of registros) {
    const s = m.solicitud ?? null;
    const estado = s?.estado ?? m.solicitud_estado ?? null;
    const intento = s?.numero_intento ?? 0;
    const base = `${m.id}:${intento}`;

    if (estado === null || estado === "borrador") {
      lista.push({
        id: `borrador:${m.id}`,
        tipo: "borrador",
        titulo: "Borrador sin enviar",
        mensaje: `«${nombre(m)}» está guardado como borrador. Envíalo a revisión cuando esté completo.`,
        fecha: m.fecha_actualizacion ?? m.fecha_creacion,
        destino,
      });
      continue;
    }

    if (estado === "enviada" || estado === "en_revision") {
      lista.push({
        id: `enviada:${base}`,
        tipo: "enviada",
        titulo: "Registro enviado",
        mensaje: `Recibimos «${nombre(m)}». Un trabajador de campo de tu zona lo revisará.`,
        fecha: s?.fecha_envio,
        destino,
      });
    }

    if (estado === "en_revision") {
      lista.push({
        id: `en_revision:${base}`,
        tipo: "revision",
        titulo: "Registro en revisión",
        mensaje: `Un trabajador de campo ya está revisando «${nombre(m)}».`,
        fecha: s?.fecha_envio,
        destino,
      });
    }

    if (estado === "aprobada") {
      lista.push({
        id: `aprobada:${base}`,
        tipo: "aprobada",
        titulo: "Registro aprobado",
        mensaje:
          m.visibilidad === "publico"
            ? `«${nombre(m)}» fue aprobado.`
            : `«${nombre(m)}» fue aprobado. El siguiente paso es la visita técnica; en Mis registros ves qué le falta para aparecer en el mapa.`,
        fecha: s?.fecha_resolucion,
        destino,
      });
    }

    if (estado === "correccion") {
      lista.push({
        id: `correccion:${base}`,
        tipo: "correccion",
        titulo: "Te pidieron correcciones",
        mensaje: `Revisa y corrige los datos de «${nombre(m)}», y vuelve a enviarlo.`,
        // Al pedir corrección el backend no llena fecha_resolucion.
        fecha: s?.fecha_resolucion ?? s?.fecha_actualizacion,
        destino,
      });
    }

    if (estado === "rechazada") {
      lista.push({
        id: `rechazada:${base}`,
        tipo: "rechazada",
        titulo: "Registro rechazado",
        mensaje: `La solicitud de «${nombre(m)}» no fue aprobada.`,
        fecha: s?.fecha_resolucion,
        destino,
      });
    }

    if (m.visibilidad === "publico") {
      lista.push({
        id: `publico:${m.id}`,
        tipo: "publico",
        titulo: "Tu meliponario ya es público",
        mensaje: `El coordinador aprobó la ficha técnica de «${nombre(m)}» y ya aparece en el inicio y en el mapa.`,
        fecha: m.fecha_publicacion_inicial ?? s?.fecha_resolucion,
        destino,
      });
    }
  }

  // Visitas técnicas programadas por el trabajador de campo.
  // El id incluye día y hora: si se reprograma aparece un aviso nuevo.
  for (const v of visitasCliente) {
    if (v.estado_asignacion === "cancelada") continue;
    lista.push({
      id: `visita-cliente:${v.asignacion_id}:${v.fecha_programada}:${v.hora_programada ?? ""}`,
      tipo: "visita",
      titulo: "Visita técnica programada",
      mensaje: v.fecha_programada
        ? `El trabajador de campo visitará «${nombre(v)}» el ${formatearProgramacion(v.fecha_programada, v.hora_programada)}.`
        : `Se asignó una visita técnica a «${nombre(v)}». El trabajador de campo programará el día y aquí lo verás.`,
      fecha: v.fecha_programada,
      destino,
    });
  }

  return lista;
}


/* PARA EL TRABAJADOR DE CAMPO */

function notificacionesDeTrabajador(bandeja, visitas, userId) {
  const lista = [];
  const destino = {
    tab: "Mis inspecciones",
    screen: "InspectionsMain",
    params: { apartado: "bandeja" },
  };
  const destinoVisitas = {
    tab: "Mis inspecciones",
    screen: "InspectionsMain",
    params: { apartado: "asignados" },
  };

  for (const s of bandeja) {
    const mia = String(s.trabajador_revisor_id ?? "") === String(userId);

    if (!s.trabajador_revisor_id) {
      lista.push({
        id: `nueva:${s.solicitud_id}`,
        tipo: "nueva",
        titulo: "Nueva solicitud en tu zona",
        mensaje: `«${nombre(s)}» (${s.localidad_nombre || "sin localidad"}) espera revisión.`,
        fecha: s.fecha_envio,
        destino,
      });
    } else if (mia && s.estado === "en_revision") {
      lista.push({
        id: `mia:${s.solicitud_id}`,
        tipo: "revision",
        titulo: "Tienes una revisión abierta",
        mensaje: `Termina la revisión de «${nombre(s)}»: aprueba, pide correcciones o rechaza.`,
        fecha: s.fecha_envio,
        destino,
      });
    }
  }

  // Validación de la ficha técnica por el coordinador de campo.
  for (const v of visitas) {
    if (v.estado_ficha === "devuelta") {
      lista.push({
        id: `ficha-devuelta:${v.asignacion_id}:${v.comentario_coordinador ?? ""}`,
        tipo: "correccion",
        titulo: "Ficha técnica devuelta",
        mensaje:
          `El coordinador pidió corregir la ficha de «${nombre(v)}»` +
          (v.comentario_coordinador ? `: «${v.comentario_coordinador}»` : "."),
        // El backend no envía cuándo se devolvió: se usa la primera vez
        // que este teléfono la detecta (ver fechasVistas).
        fecha: v.fecha_asignacion,
        fechaVista: true,
        destino: destinoVisitas,
      });
    } else if (v.estado_ficha === "aprobada") {
      lista.push({
        id: `ficha-aprobada:${v.asignacion_id}`,
        tipo: "aprobada",
        titulo: "Ficha técnica aprobada",
        mensaje: `El coordinador aprobó la ficha de «${nombre(v)}».`,
        fecha: v.fecha_asignacion,
        fechaVista: true,
        destino: destinoVisitas,
      });
    }
  }

  // Meliponarios que el coordinador de campo asignó y aún no tienen ficha enviada.
  for (const v of visitas) {
    if (v.ficha_id) continue;

    lista.push({
      id: `visita:${v.asignacion_id}`,
      tipo: "inspeccion",
      titulo: "Nuevo meliponario asignado",
      mensaje: `El coordinador te asignó «${nombre(v)}» (${v.localidad_nombre || "sin localidad"}) para una visita técnica. ${v.fecha_programada ? `Programada: ${formatearProgramacion(v.fecha_programada, v.hora_programada)}. En el lugar` : "Programa el día de la visita y, en el lugar,"} llena y envía el formulario técnico.`,
      fecha: v.fecha_asignacion,
      destino: destinoVisitas,
    });
  }

  return lista;
}


/* PARA EL COORDINADOR DE CAMPO */

function notificacionesDeCoordinador(agenda, bandeja) {
  const lista = [];

  // Registros aprobados que esperan la primera visita técnica.
  for (const a of agenda) {
    if (a.estado_tecnico !== "primera_visita_pendiente") continue;
    lista.push({
      id: `coord-primera:${a.meliponario_id}`,
      tipo: "inspeccion",
      titulo: "Meliponario por asignar",
      mensaje: `«${a.nombre || "Meliponario"}» (${a.localidad || "sin localidad"}) ya fue aprobado y espera su primera visita técnica. Asígnala a un trabajador de tu grupo.`,
      fecha: a.fecha_aprobacion ?? null,
      destino: { tab: "Coordinación", screen: "CoordVisitas" },
    });
  }

  // Fichas técnicas enviadas por los trabajadores.
  for (const f of bandeja) {
    const id = f.visita_tecnica_id ?? f.id;
    const fecha = f.fecha_envio ?? f.fecha_actualizacion ?? null;
    lista.push({
      id: `coord-ficha:${id}:${fecha ?? ""}`,
      tipo: "revision",
      titulo: "Ficha técnica por revisar",
      mensaje: `${f.trabajador_nombre ?? ([f.trabajador_nombres ?? f.nombre_trabajador, f.trabajador_apellidos].filter(Boolean).join(" ") || "Un trabajador")} envió la ficha de «${f.nombre_meliponario ?? f.meliponario_nombre ?? "un meliponario"}». Revísala para aprobarla o pedir corrección.`,
      fecha,
      destino: { tab: "Coordinación", screen: "CoordRevisiones" },
    });
  }

  return lista;
}


/* =====================================================
   CONSULTA
===================================================== */

async function usuarioActual() {
  const { data } = await getSesionConRespaldo();
  return data?.session?.user ?? null;
}

async function rolActual(userId) {
  const { data } = await supabase
    .from("perfiles")
    .select("rol_id")
    .eq("id", userId)
    .maybeSingle();

  return Number(data?.rol_id ?? 0);
}

/**
 * Regresa { autenticado, notificaciones } ordenadas de la más nueva
 * a la más vieja, cada una con su campo «leida».
 */
export async function getNotificacionesRequest() {
  const user = await usuarioActual();

  if (!user) {
    return { autenticado: false, notificaciones: [] };
  }

  let lista;
  const rol = await rolActual(user.id);

  if (rol === COORDINATOR_ROLE_ID) {
    const [agenda, bandeja] = await Promise.allSettled([
      agendaRequest(),
      bandejaRevisionesRequest(),
    ]);
    lista = notificacionesDeCoordinador(
      agenda.status === "fulfilled" ? agenda.value : [],
      bandeja.status === "fulfilled" ? bandeja.value : []
    );
  } else if (rol === FIELD_WORKER_ROLE_ID) {
    const [bandeja, visitas] = await Promise.allSettled([
      getBandejaSolicitudesTerritorialesRequest(),
      getMisVisitasAsignadasRequest(),
    ]);

    lista = notificacionesDeTrabajador(
      bandeja.status === "fulfilled" && Array.isArray(bandeja.value) ? bandeja.value : [],
      visitas.status === "fulfilled" ? visitas.value.visitas : [],
      user.id
    );
  } else {
    const hoy = hoyMexico();
    const [registros, visitasCliente] = await Promise.all([
      getMisMeliponariosRequest(),
      visitasClienteRequest(hoy, sumarDias(hoy, DIAS_MAX_CALENDARIO - 1)).catch(() => []),
    ]);
    lista = notificacionesDeRegistros(registros, visitasCliente);
  }

  const leidas = await leerLeidas(user.id);
  const vistas = await fechasVistas(user.id, lista);

  const notificaciones = lista
    .map(({ fechaVista, ...n }) => ({
      ...n,
      fecha: fechaVista ? vistas[n.id] ?? n.fecha : n.fecha,
      leida: leidas.has(n.id),
    }))
    .sort((a, b) => tiempo(b.fecha) - tiempo(a.fecha));

  return { autenticado: true, notificaciones };
}

export async function contarNoLeidasRequest() {
  try {
    const { notificaciones } = await getNotificacionesRequest();
    return notificaciones.filter((n) => !n.leida).length;
  } catch {
    return 0;
  }
}

function tiempo(fecha) {
  const t = fecha ? new Date(fecha).getTime() : 0;
  return Number.isFinite(t) ? t : 0;
}


/* =====================================================
   LEÍDAS (en el teléfono, por usuario)
===================================================== */

const clave = (userId) => `kaabmap:notificaciones-leidas:${userId}`;

async function leerLeidas(userId) {
  try {
    const valor = await AsyncStorage.getItem(clave(userId));
    return new Set(valor ? JSON.parse(valor) : []);
  } catch {
    return new Set();
  }
}

async function escribirLeidas(userId, set) {
  try {
    // Límite para que la lista no crezca sin fin.
    await AsyncStorage.setItem(clave(userId), JSON.stringify([...set].slice(-500)));
  } catch {
    // Sin almacenamiento: la notificación seguirá como no leída.
  }
}

/*
 * Primera vez que el teléfono detectó cada aviso marcado con fechaVista
 * (el backend no entrega la fecha de esos eventos).
 */
const claveVistas = (userId) => `kaabmap:notificaciones-vistas:${userId}`;

async function fechasVistas(userId, lista) {
  const ids = lista.filter((n) => n.fechaVista).map((n) => n.id);
  if (!ids.length) return {};
  try {
    const valor = await AsyncStorage.getItem(claveVistas(userId));
    const vistas = valor ? JSON.parse(valor) : {};
    const ahora = new Date().toISOString();
    let cambio = false;
    for (const id of ids) {
      if (!vistas[id]) {
        vistas[id] = ahora;
        cambio = true;
      }
    }
    if (cambio) {
      // Límite para que no crezca sin fin.
      const recortado = Object.fromEntries(Object.entries(vistas).slice(-300));
      await AsyncStorage.setItem(claveVistas(userId), JSON.stringify(recortado));
      return recortado;
    }
    return vistas;
  } catch {
    return {};
  }
}

export async function marcarLeidasRequest(ids) {
  const user = await usuarioActual();
  if (!user || !ids?.length) return;

  const leidas = await leerLeidas(user.id);
  ids.forEach((id) => leidas.add(id));
  await escribirLeidas(user.id, leidas);
}


/* =====================================================
   TIEMPO RELATIVO
===================================================== */

export function tiempoRelativo(fecha) {
  const t = tiempo(fecha);
  if (!t) return "";

  const min = Math.round((Date.now() - t) / 60000);

  if (min < 1) return "Justo ahora";
  if (min < 60) return `Hace ${min} min`;

  const horas = Math.round(min / 60);
  if (horas < 24) return `Hace ${horas} h`;

  const dias = Math.round(horas / 24);
  if (dias === 1) return "Ayer";
  if (dias < 7) return `Hace ${dias} días`;

  return new Date(t).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
