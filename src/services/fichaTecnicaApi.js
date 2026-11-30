import AsyncStorage from "@react-native-async-storage/async-storage";

import { supabase } from "../lib/supabase";
import { guardarMonitoreoRequest, hayMonitoreo } from "./evidenciasVisitaApi";


/* =====================================================
   PREGUNTAS DEL FORMULARIO TÉCNICO
   Los «id» y los «value» son exactamente los que acepta el backend
   (guardar_formulario_tecnico_detallado). No cambiarlos.

   tipo «multiple»: se pueden marcar varias casillas.
   tipo «sino»: Sí / No (se envía como booleano).
   otro: la opción pide escribir la respuesta.
   exclusiva: al marcarla se desmarcan las demás.
   visibleSi: la pregunta solo aparece con esa condición.
===================================================== */

export const PREGUNTAS = [
  {
    id: "material_techo",
    titulo: "¿De qué está hecho el techo del meliponario?",
    tipo: "multiple",
    opciones: [
      { value: "aluminio", label: "Lámina de aluminio" },
      { value: "carton", label: "Lámina de cartón" },
      { value: "plastico", label: "Lámina de plástico" },
      { value: "concreto", label: "Concreto" },
      { value: "asbesto", label: "Asbesto" },
      { value: "madera", label: "Madera" },
      { value: "palma_guano_zacate", label: "Palma de guano o zacate" },
      { value: "otro", label: "Otro", otro: true },
    ],
  },
  {
    id: "material_piso",
    titulo: "¿De qué está hecho el piso del meliponario?",
    tipo: "multiple",
    opciones: [
      { value: "tierra", label: "Tierra" },
      { value: "firme", label: "Firme (tierra o grava compactada y nivelada)" },
      { value: "concreto", label: "Concreto" },
      { value: "otro", label: "Otro", otro: true },
    ],
  },
  {
    id: "sella_orilla_tapa",
    titulo: "¿Sella la orilla de la tapa de las cajas?",
    tipo: "sino",
  },
  {
    id: "material_sellado_tapa",
    titulo: "¿Con qué sella la orilla de las cajas?",
    tipo: "multiple",
    visibleSi: (r) => r.sella_orilla_tapa?.valor === true,
    opciones: [
      { value: "propoleo_natural", label: "Nada, ellas cierran con su propóleo" },
      { value: "plastilina", label: "Plastilina" },
      { value: "cinta_adhesiva", label: "Cinta adhesiva" },
      { value: "otro", label: "Otro", otro: true },
    ],
  },
  {
    id: "usa_material_bajo_tapa",
    titulo: "¿Utiliza algún material debajo de la tapa para cubrir a las abejas?",
    tipo: "sino",
  },
  {
    id: "material_bajo_tapa",
    titulo: "¿Qué material utiliza debajo de la tapa?",
    tipo: "multiple",
    visibleSi: (r) => r.usa_material_bajo_tapa?.valor === true,
    opciones: [
      { value: "acetato", label: "Acetato transparente" },
      { value: "carton", label: "Cartón" },
      { value: "otro", label: "Otro", otro: true },
    ],
  },
  {
    id: "alimenta_temporada",
    titulo:
      "¿Alimentan a las abejas en temporada de lluvias/nortes o cuando están débiles?",
    tipo: "sino",
  },
  // Independientes de la pregunta anterior: responder «No» no las oculta.
  {
    id: "alimentacion_energetica",
    titulo: "¿Con qué alimentan a las abejas? (alimentación energética)",
    tipo: "multiple",
    opciones: [
      { value: "jarabe_azucar", label: "Jarabe de azúcar" },
      { value: "fructosa", label: "Fructosa" },
      { value: "miel_apis", label: "Miel de Apis" },
      { value: "miel_melipona", label: "Miel de Melipona" },
      { value: "otro", label: "Otro", otro: true },
      { value: "ninguna", label: "Ninguna", exclusiva: true },
    ],
  },
  {
    id: "alimentacion_proteica",
    titulo: "¿Con qué alimentan a las abejas? (alimentación proteica)",
    tipo: "multiple",
    opciones: [
      { value: "soya", label: "Soya" },
      { value: "suero_leche", label: "Suero de leche" },
      { value: "torta_proteica", label: "Torta proteica" },
      { value: "polen_apis", label: "Polen de Apis" },
      { value: "otro", label: "Otro", otro: true },
    ],
  },
  {
    id: "metodo_cosecha",
    titulo: "¿Con qué cosecha la miel?",
    tipo: "multiple",
    opciones: [
      { value: "jeringa", label: "Jeringa" },
      { value: "manguera_bomba_vacio", label: "Manguera y bomba de vacío" },
      {
        value: "perforacion_escurrimiento",
        label: "Agujereando hobones/cajas y por escurrimiento hacia un recipiente",
      },
      { value: "otro", label: "Otro", otro: true },
    ],
  },
];

// Nombre del campo «Otro» de cada pregunta en el backend.
const CAMPO_OTRO = {
  material_techo: "material_techo_otro",
  material_piso: "material_piso_otro",
  material_sellado_tapa: "material_sellado_tapa_otro",
  material_bajo_tapa: "material_bajo_tapa_otro",
  metodo_cosecha: "metodo_cosecha_otro",
  alimentacion_energetica: "alimentacion_energetica_otro",
  alimentacion_proteica: "alimentacion_proteica_otro",
};

export function preguntasVisibles(respuestas) {
  return PREGUNTAS.filter((p) => !p.visibleSi || p.visibleSi(respuestas ?? {}));
}

export function preguntaRespondida(pregunta, valor) {
  return pregunta.tipo === "sino"
    ? typeof valor?.valor === "boolean"
    : Boolean(valor?.seleccion?.length);
}


/* =====================================================
   VALIDAR, ARMAR Y LEER
   respuestas = { [id]: { seleccion: [..], otro: "texto" } | { valor: bool } }
   especies   = [{ especie_id, nombre, cantidad_cajas, cantidad_jobones }]
===================================================== */

export function validarFicha(respuestas, especies) {
  for (const p of preguntasVisibles(respuestas)) {
    const r = respuestas?.[p.id];

    if (!preguntaRespondida(p, r)) return `Falta responder: ${p.titulo}`;

    if (p.tipo === "multiple" && r.seleccion.includes("otro")) {
      const texto = String(r.otro ?? "").trim();
      if (!texto) return `Escribe la respuesta de «Otro» en: ${p.titulo}`;
      if (texto.length > 300) return `«Otro» admite máximo 300 caracteres en: ${p.titulo}`;
    }
  }

  if (!especies?.length) {
    return "Registra al menos una especie observada con sus cajas u hobones.";
  }

  const sinColonias = especies.find(
    (e) => Number(e.cantidad_cajas || 0) + Number(e.cantidad_jobones || 0) <= 0
  );
  if (sinColonias) {
    return `Indica al menos una caja tecnificada o un hobón para ${sinColonias.nombre ?? "cada especie"}.`;
  }

  return null;
}

export function construirDatosFicha(respuestas, especies, observaciones) {
  const visibles = new Set(preguntasVisibles(respuestas).map((p) => p.id));
  const datos = {};

  for (const p of PREGUNTAS) {
    const r = respuestas?.[p.id];

    if (p.tipo === "sino") {
      datos[p.id] = typeof r?.valor === "boolean" ? r.valor : null;
      continue;
    }

    const seleccion = visibles.has(p.id) ? [...new Set(r?.seleccion ?? [])] : [];
    datos[p.id] = seleccion;

    const campo = CAMPO_OTRO[p.id];
    if (campo) {
      datos[campo] = seleccion.includes("otro")
        ? String(r?.otro ?? "").trim() || null
        : null;
    }
  }

  datos.especies = (especies ?? []).map((e) => ({
    especie_id: e.especie_id,
    cantidad_cajas: Math.max(0, Math.trunc(Number(e.cantidad_cajas) || 0)),
    cantidad_jobones: Math.max(0, Math.trunc(Number(e.cantidad_jobones) || 0)),
  }));

  datos.observaciones_generales = String(observaciones ?? "").trim() || null;

  return datos;
}

// Convierte lo que devuelve obtener_formulario_tecnico al formato de la pantalla.
export function desdeFormularioServidor(formulario) {
  const visita = formulario?.visita ?? {};
  const respuestas = {};

  for (const id of ["sella_orilla_tapa", "usa_material_bajo_tapa", "alimenta_temporada"]) {
    if (typeof visita[id] === "boolean") respuestas[id] = { valor: visita[id] };
  }

  for (const r of formulario?.respuestas ?? []) {
    const actual = respuestas[r.pregunta] ?? { seleccion: [], otro: "" };
    actual.seleccion.push(r.opcion);
    if (r.opcion === "otro") actual.otro = r.respuesta_otro ?? "";
    respuestas[r.pregunta] = actual;
  }

  for (const a of formulario?.alimentacion ?? []) {
    const id = a.tipo === "energetica" ? "alimentacion_energetica" : "alimentacion_proteica";
    const actual = respuestas[id] ?? { seleccion: [], otro: "" };
    actual.seleccion.push(a.opcion);
    if (a.opcion === "otro") actual.otro = a.detalle_otro ?? "";
    respuestas[id] = actual;
  }

  const especies = (formulario?.especies ?? []).map((e) => ({
    especie_id: e.especie_id,
    nombre: e.nombre_comun || e.nombre_cientifico || "Especie",
    nombre_cientifico: e.nombre_cientifico ?? "",
    cantidad_cajas: Number(e.cantidad_cajas ?? 0),
    cantidad_jobones: Number(e.cantidad_jobones ?? 0),
  }));

  return {
    respuestas,
    especies,
    observaciones: visita.observaciones_generales ?? "",
    estado: visita.estado ?? null,
    revisiones: formulario?.revisiones ?? [],
  };
}


/* =====================================================
   SUPABASE
===================================================== */

const esFaltaBackend = (error) =>
  error?.code === "PGRST202" || error?.code === "42883";

function errorLegible(error, accion) {
  if (esFaltaBackend(error)) {
    return new Error(`${accion}: el servidor todavía no tiene disponible esta función.`);
  }
  return new Error(error?.message || `${accion}: no se pudo completar.`);
}

// Formulario guardado en el servidor (borrador, enviado, devuelto o aprobado).
export async function obtenerFichaTecnicaRequest(visitaTecnicaId) {
  if (!visitaTecnicaId) return null;
  const { data, error } = await supabase.rpc("obtener_formulario_tecnico", {
    p_visita_tecnica_id: visitaTecnicaId,
  });
  if (error) throw errorLegible(error, "Cargar el formulario técnico");
  return data ? desdeFormularioServidor(data) : null;
}

// Guarda el borrador en el servidor. Devuelve el id del formulario.
export async function guardarBorradorServidorRequest(
  asignacionId,
  { respuestas, especies, observaciones }
) {
  const { data, error } = await supabase.rpc("guardar_formulario_tecnico_detallado", {
    p_asignacion_id: asignacionId,
    p_datos: construirDatosFicha(respuestas, especies, observaciones),
  });
  if (error) throw errorLegible(error, "Guardar el borrador");
  return data;
}

// Guarda y envía el formulario al coordinador de campo.
export async function enviarFichaTecnicaRequest(asignacionId, captura) {
  const problema = validarFicha(captura.respuestas, captura.especies);
  if (problema) throw new Error(problema);

  const visitaId = await guardarBorradorServidorRequest(asignacionId, captura);

  // El monitoreo solo se puede guardar antes de enviar (borrador o corrección).
  if (hayMonitoreo(captura.monitoreo)) {
    await guardarMonitoreoRequest(asignacionId, captura.monitoreo);
  }

  const { error } = await supabase.rpc("enviar_formulario_tecnico_detallado", {
    p_visita_tecnica_id: visitaId,
  });
  if (error) throw errorLegible(error, "Enviar el formulario");

  await borrarBorradorFicha(asignacionId);
  return visitaId;
}

// Estado del formulario técnico en el backend:
// borrador | enviada | en_revision | correccion | aprobada.
const ESTADO_FICHA = {
  borrador: "borrador",
  enviada: "enviada",
  en_revision: "enviada",
  correccion: "devuelta",
  aprobada: "aprobada",
};

export const TIPOS_VISITA = {
  levantamiento_tecnico: "Primera visita (levantamiento técnico)",
  correccion_datos: "Visita de corrección de datos",
  seguimiento: "Visita de seguimiento",
};

export async function getMisVisitasAsignadasRequest() {
  let { data, error } = await supabase.rpc(
    "mis_visitas_tecnicas_trabajador_detalle"
  );

  // Respaldo: lista básica sin estado del formulario.
  if (error && esFaltaBackend(error)) {
    ({ data, error } = await supabase.rpc("mis_visitas_tecnicas_asignadas", {}));
  }

  if (error) throw error;

  const visitas = (Array.isArray(data) ? data : []).map((v) => {
    const estado = v.estado_formulario ?? null;
    return {
      ...v,
      tipo_visita: v.tipo_visita ?? "levantamiento_tecnico",
      visita_tecnica_id: v.visita_tecnica_id ?? null,
      estado_formulario: estado,
      // Compatibilidad con las pantallas: null = sin capturar.
      ficha_id: estado && estado !== "borrador" ? v.visita_tecnica_id : null,
      estado_ficha: estado ? ESTADO_FICHA[estado] ?? estado : null,
      comentario_coordinador: v.comentario_correccion ?? null,
      fecha_programada: v.fecha_programada ?? null,
      hora_programada: horaCorta(v.hora_programada),
    };
  });

  return { visitas, fichaDisponible: true, agendaDisponible: true };
}


/* =====================================================
   AGENDA DE VISITAS
   El coordinador asigna la visita (sin fecha) desde el panel.
   El trabajador asignado programa el día y, si quiere, la hora.
   El cliente consulta las visitas de sus meliponarios.
   Fecha (date) y hora (time) se manejan como texto: no se
   convierten a UTC. Estas funciones no envían avisos push.
===================================================== */

const ZONA = "America/Mexico_City";
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIAS_SEMANA = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

export const DIAS_MAX_CALENDARIO = 63;

export const ESTADOS_ASIGNACION = {
  activa: "Activa",
  completada: "Completada",
  cancelada: "Cancelada",
};

export function aFechaTexto(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Día actual en la Ciudad de México (YYYY-MM-DD).
export function hoyMexico() {
  try {
    const partes = new Intl.DateTimeFormat("en-CA", {
      timeZone: ZONA,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const v = (t) => partes.find((p) => p.type === t)?.value;
    if (v("year") && v("month") && v("day")) return `${v("year")}-${v("month")}-${v("day")}`;
  } catch {
    // Sin soporte de zonas horarias: se usa la fecha del teléfono.
  }
  return aFechaTexto(new Date());
}

// Hora actual en la Ciudad de México (HH:mm).
export function horaMexico() {
  try {
    const partes = new Intl.DateTimeFormat("en-GB", {
      timeZone: ZONA,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());
    const v = (t) => partes.find((p) => p.type === t)?.value;
    if (v("hour") && v("minute")) return `${v("hour")}:${v("minute")}`;
  } catch {
    // Sin soporte de zonas horarias: se usa la hora del teléfono.
  }
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/*
 * ¿Se puede llenar el formulario técnico ahora?
 * Solo el día acordado y, si se fijó hora, a partir de esa hora.
 * Las correcciones que pide el coordinador se pueden hacer cualquier día.
 * Regresa { abierta, razon }.
 */
export function ventanaFormulario(visita) {
  const estado = visita?.estado_formulario ?? null;
  if (estado && estado !== "borrador") return { abierta: true, razon: "" };

  const fecha = visita?.fecha_programada;
  const hora = horaCorta(visita?.hora_programada);

  if (!fecha) {
    return {
      abierta: false,
      razon: "Primero programa el día de la visita. El formulario se llena el día acordado.",
    };
  }

  const hoy = hoyMexico();
  const cuando = formatearProgramacion(fecha, hora);

  if (hoy < fecha) {
    return {
      abierta: false,
      razon: `Podrás llenarlo el día de la visita: ${hora ? cuando : cuando.replace(" · Hora pendiente", "")}.`,
    };
  }

  if (hoy > fecha) {
    return {
      abierta: false,
      razon: "La fecha acordada ya pasó. Cambia la programación para llenar el formulario.",
    };
  }

  if (hora && horaMexico() < hora) {
    return { abierta: false, razon: `Podrás llenarlo hoy a partir de las ${hora}.` };
  }

  return { abierta: true, razon: "" };
}

// "YYYY-MM-DD" -> Date local (sin desplazamiento de zona).
export function deFechaTexto(texto) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(texto ?? ""));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

export function sumarDias(texto, dias) {
  const d = deFechaTexto(texto);
  d.setDate(d.getDate() + dias);
  return aFechaTexto(d);
}

function horaCorta(valor) {
  const m = /^(\d{2}):(\d{2})/.exec(String(valor ?? ""));
  return m ? `${m[1]}:${m[2]}` : null;
}

// "5 dic 2026 · 10:30" o "5 dic 2026 · Hora pendiente".
export function formatearProgramacion(fecha, hora, { conDia = true } = {}) {
  const d = deFechaTexto(fecha);
  if (!d) return "";
  const dia = `${conDia ? `${DIAS_SEMANA[d.getDay()]} ` : ""}${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
  const h = horaCorta(hora);
  return `${dia} · ${h ?? "Hora pendiente"}`;
}

function mensajeAgenda(error, porDefecto) {
  if (esFaltaBackend(error)) {
    return "La agenda de visitas todavía no está disponible en el servidor.";
  }
  const m = String(error?.message ?? "");
  if (/pasad|anterior|past/i.test(m)) return "La fecha no puede ser anterior a hoy.";
  if (/63|rango/i.test(m)) return "Consulta un periodo de máximo 63 días.";
  return m || porDefecto;
}

// Trabajador asignado: programar o cambiar el día y la hora.
export async function programarVisitaRequest(asignacionId, { fecha, hora, motivo }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fecha ?? ""))) {
    throw new Error("Elige el día de la visita.");
  }
  if (fecha < hoyMexico()) throw new Error("La fecha no puede ser anterior a hoy.");

  const nota = String(motivo ?? "").trim();
  if (nota && (nota.length < 10 || nota.length > 1000)) {
    throw new Error("El motivo del cambio debe tener entre 10 y 1000 caracteres.");
  }

  const { data, error } = await supabase.rpc("trabajador_programar_visita_tecnica", {
    p_asignacion_id: asignacionId,
    p_fecha_programada: fecha,
    p_hora_programada: horaCorta(hora),
    p_motivo: nota || null,
  });

  if (error) throw new Error(mensajeAgenda(error, "No se pudo programar la visita."));
  return data;
}

async function calendario(rpc, inicio, fin) {
  const { data, error } = await supabase.rpc(rpc, {
    p_fecha_inicio: inicio,
    p_fecha_fin: fin,
  });
  if (error) throw new Error(mensajeAgenda(error, "No se pudo consultar el calendario."));
  return (Array.isArray(data) ? data : [])
    .map((v) => ({ ...v, hora_programada: horaCorta(v.hora_programada) }))
    .sort((a, b) =>
      `${a.fecha_programada} ${a.hora_programada ?? "99"}`.localeCompare(
        `${b.fecha_programada} ${b.hora_programada ?? "99"}`
      )
    );
}

// Trabajador: visitas con fecha dentro del rango (máx. 63 días).
export function calendarioTrabajadorRequest(inicio, fin) {
  return calendario("mis_visitas_tecnicas_calendario", inicio, fin);
}

// Cliente: visitas programadas a sus propios meliponarios.
export function visitasClienteRequest(inicio, fin) {
  return calendario("cliente_mis_visitas_tecnicas", inicio, fin);
}

/* =====================================================
   BORRADOR LOCAL
   En campo puede no haber señal: lo capturado se guarda
   en el teléfono hasta que se envía.
===================================================== */

// Un borrador por visita asignada.
const clave = (id) => `kaabmap:ficha-tecnica:visita:${id}`;

export async function leerBorradorFicha(asignacionId) {
  try {
    const valor = await AsyncStorage.getItem(clave(asignacionId));
    return valor ? JSON.parse(valor) : null;
  } catch {
    return null;
  }
}

export async function guardarBorradorFicha(asignacionId, borrador) {
  try {
    await AsyncStorage.setItem(
      clave(asignacionId),
      JSON.stringify({ ...borrador, guardado: new Date().toISOString() })
    );
  } catch {
    // Sin almacenamiento disponible: el formulario sigue funcionando.
  }
}

export async function borrarBorradorFicha(asignacionId) {
  try {
    await AsyncStorage.removeItem(clave(asignacionId));
  } catch {
    // Nada que hacer.
  }
}


/* =====================================================
   VERIFICACIÓN DE DATOS (por visita, en el teléfono)
   { estado: "sin_cambios" | "con_correcciones", draft, fecha }
   Se aplica al enviar la ficha técnica y luego se borra.
===================================================== */

const claveVerificacion = (id) => `kaabmap:verificacion:visita:${id}`;

export async function leerVerificacionLocal(asignacionId) {
  try {
    const valor = await AsyncStorage.getItem(claveVerificacion(asignacionId));
    return valor ? JSON.parse(valor) : null;
  } catch {
    return null;
  }
}

export async function guardarVerificacionLocal(asignacionId, verificacion) {
  if (!asignacionId) throw new Error("La verificación no tiene visita asignada.");

  try {
    await AsyncStorage.setItem(
      claveVerificacion(asignacionId),
      JSON.stringify(verificacion)
    );
  } catch {
    throw new Error("No se pudo guardar la verificación en este teléfono.");
  }
}

export async function borrarVerificacionLocal(asignacionId) {
  try {
    await AsyncStorage.removeItem(claveVerificacion(asignacionId));
  } catch {
    // Nada que hacer.
  }
}
