import { supabase } from "../lib/supabase";
import { getMisZonasActivasRequest } from "./territorialApi";
import { obtenerFichaTecnicaRequest } from "./fichaTecnicaApi";
import { listarEvidenciasRequest, obtenerMonitoreoRequest } from "./evidenciasVisitaApi";


/* =====================================================
   COORDINADOR DE CAMPO (rol 3)

   Todo pasa por las RPC del backend con la sesión del usuario;
   la app no escribe directo en tablas. El backend decide qué
   grupos, zonas, trabajadores y meliponarios ve el coordinador.
   El coordinador asigna visitas (sin fecha: la pone el trabajador),
   revisa fichas técnicas y administra la zona de sus grupos.
===================================================== */

export const ROL_COORDINADOR = 3;

export const ETAPAS = {
  primera_visita_pendiente: { label: "Pendiente de primera visita", bg: "#FFF0CE", fg: "#926000" },
  captura_tecnica: { label: "Visita asignada · captura técnica", bg: "#E7F0FB", fg: "#1F5FAD" },
  revision_tecnica: { label: "Formulario en revisión", bg: "#EDE7FB", fg: "#5B3FB0" },
  correccion_solicitada: { label: "Corrección solicitada", bg: "#FCE9E7", fg: "#B42318" },
  verificado: { label: "Verificado técnicamente", bg: "#E5F3DF", fg: "#257849" },
};

export const TIPOS_VISITA_COORD = [
  { value: "levantamiento_tecnico", label: "Primera visita técnica", sub: "Aún no hay ficha técnica aprobada." },
  { value: "seguimiento", label: "Seguimiento / actualización", sub: "Ya existe una ficha aprobada." },
  { value: "correccion_datos", label: "Corrección de datos", sub: "Ya existe una ficha aprobada." },
];

const MENSAJES = {
  "42501": "No tienes permiso para esta acción con ese grupo, zona o meliponario.",
  "55000": "Resuelve o cierra la visita activa del grupo antes de cambiar su zona.",
  "23505": "Ya existe un grupo con ese nombre en la zona. Solicita a administración que cambie el nombre del grupo.",
  "22023": "Faltan datos o no son válidos.",
  PGRST202: "Esta función todavía no está disponible en el servidor.",
};

function error(e, accion) {
  const base = MENSAJES[e?.code];
  const detalle = String(e?.message ?? "").trim();
  return new Error(base ? `${base}${detalle && e?.code !== "PGRST202" ? ` (${detalle})` : ""}` : `${accion}: ${detalle || "no se pudo completar."}`);
}

async function rpc(nombre, args, accion) {
  const { data, error: e } = await supabase.rpc(nombre, args);
  if (e) throw error(e, accion);
  return data;
}

const lista = (d) => (Array.isArray(d) ? d : []);


/* ---------- Zonas y grupos ---------- */

export function misZonasRequest() {
  return getMisZonasActivasRequest();
}

/*
 * Grupos a cargo del coordinador: el roster viene de la RPC; el
 * nombre y la zona del grupo se leen de grupos_trabajo solo si RLS
 * lo permite (si no, se muestran con lo que haya).
 */
export async function misGruposRequest() {
  const [filas, zonas] = await Promise.all([
    rpc("coord_mis_grupos_trabajadores", {}, "Cargar tus grupos"),
    misZonasRequest().catch(() => []),
  ]);

  const porGrupo = new Map();
  for (const f of lista(filas)) {
    const g = porGrupo.get(f.grupo_id) ?? { id: f.grupo_id, integrantes: [] };
    if (f.usuario_id) {
      g.integrantes.push({
        id: f.usuario_id,
        nombre: [f.nombre, f.apellidos].filter(Boolean).join(" ") || "Trabajador",
        desde: f.fecha_inicio,
      });
    }
    porGrupo.set(f.grupo_id, g);
  }

  const ids = [...porGrupo.keys()].filter(Boolean);
  if (ids.length) {
    const { data } = await supabase.from("grupos_trabajo").select("*").in("id", ids);
    for (const meta of data ?? []) {
      const g = porGrupo.get(meta.id);
      if (!g) continue;
      g.nombre = meta.nombre ?? null;
      g.zona_id = meta.zona_id ?? null;
      g.activo = meta.activo ?? meta.estado !== "archivado";
      g.zona_nombre = zonas.find((z) => String(z.id) === String(meta.zona_id))?.nombre ?? null;
    }
  }

  return {
    zonas,
    grupos: [...porGrupo.values()].map((g, i) => ({
      ...g,
      nombre: g.nombre || `Grupo ${i + 1}`,
    })),
  };
}

export function cambiarZonaGrupoRequest(grupoId, zonaId) {
  if (!grupoId || !zonaId) throw new Error("Selecciona un grupo y una zona.");
  return rpc("coord_asignar_zona_grupo", { p_grupo_id: grupoId, p_zona_id: zonaId }, "Cambiar la zona del grupo");
}

export async function propagarZonaRosterRequest(grupoId) {
  const r = await rpc("asignar_grupo_trabajo_zona", { p_grupo_id: grupoId }, "Asignar el roster a la zona");
  return {
    creadas: Number(r?.asignaciones_creadas ?? 0),
    vigentes: Number(r?.asignaciones_ya_vigentes ?? 0),
  };
}

export async function historialGrupoRequest(grupoId) {
  const d = await rpc("historial_grupo_trabajo", { p_grupo_id: grupoId }, "Cargar el historial del grupo");
  return lista(d).sort(
    (a, b) => new Date(b.fecha ?? b.fecha_evento ?? b.creado_en ?? 0) - new Date(a.fecha ?? a.fecha_evento ?? a.creado_en ?? 0)
  );
}


/* ---------- Agenda y asignación de visitas ---------- */

export async function agendaRequest() {
  return lista(await rpc("coord_agenda_visitas_tecnicas", {}, "Cargar la agenda"));
}

export async function trabajadoresElegiblesRequest(meliponarioId, grupoId) {
  const d = await rpc(
    "coord_trabajadores_grupo_visita",
    { p_meliponario_id: meliponarioId, p_grupo_id: grupoId },
    "Cargar trabajadores"
  );
  return lista(d).map((t) => ({
    id: t.usuario_id,
    nombre: [t.nombre, t.apellidos].filter(Boolean).join(" ") || "Trabajador",
  }));
}

export function asignarVisitaRequest({ meliponarioId, grupoId, trabajadorId, tipo, motivo }) {
  const texto = String(motivo ?? "").trim();
  if (texto.length < 10 || texto.length > 1000) {
    throw new Error("El motivo debe tener entre 10 y 1000 caracteres.");
  }
  // Sin fecha ni hora: las programa el trabajador asignado.
  return rpc(
    "coord_asignar_visita_grupo",
    {
      p_meliponario_id: meliponarioId,
      p_grupo_id: grupoId,
      p_trabajador_id: trabajadorId,
      p_tipo_visita: tipo,
      p_motivo: texto,
    },
    "Asignar la visita"
  );
}

export async function calendarioRequest(inicio, fin) {
  const d = await rpc(
    "coord_calendario_visitas_tecnicas",
    { p_fecha_inicio: inicio, p_fecha_fin: fin },
    "Cargar el calendario"
  );
  return lista(d).sort((a, b) =>
    `${a.fecha_programada} ${a.hora_programada ?? "99"}`.localeCompare(`${b.fecha_programada} ${b.hora_programada ?? "99"}`)
  );
}

export async function historialMeliponarioRequest(meliponarioId) {
  const [visitas, horarios] = await Promise.all([
    rpc("coord_historial_visitas_tecnicas", { p_meliponario_id: meliponarioId }, "Cargar el historial"),
    rpc("coord_historial_programacion_visitas", { p_meliponario_id: meliponarioId }, "Cargar los horarios"),
  ]);
  return {
    visitas: lista(visitas).sort((a, b) => new Date(b.fecha_asignacion) - new Date(a.fecha_asignacion)),
    horarios: lista(horarios).sort((a, b) => new Date(b.fecha_cambio) - new Date(a.fecha_cambio)),
  };
}


/* ---------- Revisión de formularios técnicos ---------- */

export async function bandejaRevisionesRequest() {
  const d = lista(await rpc("coord_bandeja_formularios_tecnicos", {}, "Cargar la bandeja"));
  // No se muestran borradores.
  return d.filter((f) => (f.estado ?? f.estado_formulario) !== "borrador");
}

export async function abrirRevisionRequest(visitaTecnicaId) {
  // Reclamar la revisión; si ya era de este coordinador, se sigue.
  try {
    await rpc("coord_tomar_formulario_tecnico", { p_visita_tecnica_id: visitaTecnicaId }, "Tomar el formulario");
  } catch (e) {
    console.warn("TOMAR FORMULARIO", e?.message);
  }

  const [ficha, monitoreo, evidencias] = await Promise.all([
    obtenerFichaTecnicaRequest(visitaTecnicaId),
    obtenerMonitoreoRequest(visitaTecnicaId).catch(() => null),
    listarEvidenciasRequest(visitaTecnicaId).catch((e) => ({ error: e?.message ?? "No se pudieron cargar las fotos." })),
  ]);

  return { ficha, monitoreo, evidencias };
}

export function resolverRevisionRequest(visitaTecnicaId, decision, comentario) {
  const texto = String(comentario ?? "").trim();
  if (!["aprobar", "solicitar_correccion"].includes(decision)) throw new Error("Decisión no válida.");
  if (texto.length < 10 || texto.length > 2000) {
    throw new Error("El comentario debe tener entre 10 y 2000 caracteres.");
  }
  return rpc(
    "coord_resolver_formulario_tecnico",
    { p_visita_tecnica_id: visitaTecnicaId, p_decision: decision, p_comentario: texto },
    "Resolver el formulario"
  );
}
