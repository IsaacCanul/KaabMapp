import { DISPONIBILIDAD_PRODUCTO } from "../meliponariosPublicosApi";
import { infoEstadoOperativo } from "../meliponarioClienteApi";
import { TIPOS_VISITA } from "../fichaTecnicaApi";
import { ETAPAS } from "../coordinacionApi";
import { dentro } from "./periodos";

/*
 * Indicadores del dashboard a partir de los mismos datos de los
 * reportes en PDF. Para cada rol regresa:
 *   kpis:       [[valor, etiqueta]]
 *   tiempo:     [{ id, titulo, nota, valores[], acumulable }]  (uno por tramo de rango.meses)
 *   categorias: [{ id, titulo, nota, partes: [{ etiqueta, valor, valores? }], series? }]
 */

const ESTADO_REGISTRO = {
  borrador: "Borrador",
  enviada: "Enviado a revisión",
  en_revision: "En revisión",
  correccion: "Corrección solicitada",
  aprobada: "Aprobado",
  rechazada: "Rechazado",
};

const ESTADO_FICHA = {
  borrador: "Borrador",
  enviada: "Enviada · en validación",
  en_revision: "En revisión",
  correccion: "Devuelta para corregir",
  aprobada: "Aprobada",
};

export const SERIES_COLONIAS = ["Cajas tecnificadas", "Hobones"];

function contar(lista, clave, orden = null) {
  const m = new Map();
  for (const x of lista) {
    const k = clave(x);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  const partes = [...m.entries()].map(([etiqueta, valor]) => ({ etiqueta, valor }));
  if (orden) return orden.map((e) => partes.find((p) => p.etiqueta === e)).filter(Boolean);
  return partes.sort((a, b) => b.valor - a.valor);
}

function serie(lista, fechaDe, rango) {
  const conteo = new Map(rango.meses.map((t) => [t.clave, 0]));
  for (const x of lista) {
    const k = rango.clave(fechaDe(x));
    if (k && conteo.has(k)) conteo.set(k, conteo.get(k) + 1);
  }
  return rango.meses.map((t) => conteo.get(t.clave));
}

const nombreUnidad = (rango) => rango.unidad ?? (rango.porSemana ? "semana" : "mes");


/* ---------- Cliente ---------- */

function cliente({ rango, meliponarios, especies, productos, visitas }) {
  const todas = Object.values(especies).flat();
  const listaProductos = Object.values(productos).flat();
  const u = nombreUnidad(rango);

  const registrados = serie(meliponarios, (m) => m.fecha_creacion, rango);
  const previos = meliponarios.filter((m) => {
    const k = rango.clave(m.fecha_creacion);
    return k && k < rango.meses[0]?.clave;
  }).length;
  let acum = previos;
  const acumulado = registrados.map((n) => (acum += n));

  const porEspecie = new Map();
  for (const e of todas) {
    const p = porEspecie.get(e.nombre) ?? [0, 0];
    porEspecie.set(e.nombre, [p[0] + e.cajas, p[1] + e.hobones]);
  }

  return {
    kpis: [
      [meliponarios.length, "Meliponarios"],
      [meliponarios.filter((m) => dentro(m.fecha_creacion, rango)).length, "Registrados en el periodo"],
      [meliponarios.filter((m) => m.visibilidad === "publico").length, "Públicos"],
      [todas.reduce((t, e) => t + e.cajas, 0), "Cajas tecnificadas"],
      [todas.reduce((t, e) => t + e.hobones, 0), "Hobones"],
      [visitas.length, "Visitas técnicas"],
    ],
    tiempo: [
      { id: "registrados", titulo: `Meliponarios registrados por ${u}`, valores: registrados },
      { id: "acumulado", titulo: "Total registrado (acumulado)", nota: `Al cierre de cada ${u}.`, valores: acumulado, acumulado: true },
      { id: "visitas", titulo: `Visitas técnicas por ${u}`, valores: serie(visitas, (v) => v.fecha_programada, rango) },
    ],
    categorias: [
      {
        id: "colonias_meliponario",
        titulo: "Colonias por meliponario",
        series: SERIES_COLONIAS,
        partes: meliponarios
          .map((m) => {
            const e = especies[String(m.id)] ?? [];
            const valores = [e.reduce((t, x) => t + x.cajas, 0), e.reduce((t, x) => t + x.hobones, 0)];
            return { etiqueta: m.nombre || "Meliponario", valores, valor: valores[0] + valores[1] };
          })
          .filter((p) => p.valor > 0)
          .sort((a, b) => b.valor - a.valor),
      },
      {
        id: "colonias_especie",
        titulo: "Colonias por especie",
        series: SERIES_COLONIAS,
        partes: [...porEspecie]
          .map(([etiqueta, valores]) => ({ etiqueta, valores, valor: valores[0] + valores[1] }))
          .sort((a, b) => b.valor - a.valor),
      },
      { id: "registro", titulo: "Estado de registro", partes: contar(meliponarios, (m) => ESTADO_REGISTRO[m.solicitud_estado ?? "borrador"], Object.values(ESTADO_REGISTRO)) },
      { id: "operacion", titulo: "Estado operativo", partes: contar(meliponarios, (m) => infoEstadoOperativo(m.estado_operativo ?? "activo").label) },
      { id: "municipio", titulo: "Meliponarios por municipio", partes: contar(meliponarios, (m) => m.municipio || "Sin municipio") },
      {
        id: "productos",
        titulo: "Disponibilidad de productos",
        partes: ["disponible", "bajo_pedido", "no_disponible"]
          .map((e) => ({ etiqueta: DISPONIBILIDAD_PRODUCTO[e].label, valor: listaProductos.filter((p) => p.estado === e).length }))
          .filter((p) => p.valor > 0),
      },
    ],
  };
}


/* ---------- Trabajador de campo ---------- */

function trabajador({ rango, zonas, solicitudes, visitas: activas, calendario }) {
  const porId = new Map(calendario.map((v) => [String(v.asignacion_id), v]));
  for (const v of activas) porId.set(String(v.asignacion_id), { ...porId.get(String(v.asignacion_id)), ...v });
  const visitas = [...porId.values()];
  const u = nombreUnidad(rango);
  const etapa = (v) => (!v.estado_formulario ? "Por capturar" : ESTADO_FICHA[v.estado_formulario] ?? v.estado_formulario);

  return {
    kpis: [
      [zonas.length, "Zonas activas"],
      [visitas.length, "Visitas del periodo"],
      [activas.length, "Asignaciones activas"],
      [visitas.filter((v) => !v.fecha_programada).length, "Por programar"],
      [visitas.filter((v) => v.estado_formulario === "aprobada").length, "Fichas aprobadas"],
      [solicitudes.length, "Solicitudes revisadas"],
    ],
    tiempo: [
      { id: "programadas", titulo: `Visitas programadas por ${u}`, valores: serie(calendario, (v) => v.fecha_programada, rango) },
      { id: "asignadas", titulo: `Visitas asignadas por ${u}`, valores: serie(visitas, (v) => v.fecha_asignacion, rango) },
      { id: "solicitudes", titulo: `Solicitudes de registro por ${u}`, valores: serie(solicitudes, (s) => s.fecha_envio ?? s.fecha_creacion, rango) },
    ],
    categorias: [
      { id: "fichas", titulo: "Estado de las fichas técnicas", partes: contar(visitas, etapa, ["Por capturar", ...new Set(Object.values(ESTADO_FICHA))]) },
      { id: "tipo", titulo: "Visitas por tipo", partes: contar(visitas, (v) => TIPOS_VISITA[v.tipo_visita] ?? "Visita técnica") },
      { id: "localidad", titulo: "Visitas por localidad", partes: contar(visitas, (v) => v.localidad_nombre || "Sin localidad") },
      { id: "solicitudes_estado", titulo: "Solicitudes por resultado", partes: contar(solicitudes, (s) => ESTADO_REGISTRO[s.estado] ?? s.estado) },
    ],
  };
}


/* ---------- Coordinador de campo ---------- */

function coordinador({ rango, agenda, bandeja, grupos, zonas, calendario }) {
  const u = nombreUnidad(rango);
  const trabajadores = new Set(grupos.flatMap((g) => g.integrantes.map((t) => t.id)));
  return {
    kpis: [
      [zonas.length, "Zonas a cargo"],
      [trabajadores.size, "Trabajadores"],
      [agenda.length, "Meliponarios en agenda"],
      [agenda.filter((a) => a.estado_tecnico === "primera_visita_pendiente").length, "Primeras visitas pendientes"],
      [bandeja.length, "Fichas por revisar"],
      [calendario.length, "Visitas en el periodo"],
    ],
    tiempo: [
      { id: "programadas", titulo: `Visitas programadas por ${u}`, valores: serie(calendario, (v) => v.fecha_programada, rango) },
      {
        id: "aprobadas",
        titulo: `Visitas con ficha aprobada por ${u}`,
        nota: "Según la fecha programada de la visita.",
        valores: serie(calendario.filter((v) => v.estado_formulario === "aprobada"), (v) => v.fecha_programada, rango),
      },
    ],
    categorias: [
      { id: "etapas", titulo: "Meliponarios por etapa técnica", partes: contar(agenda, (a) => ETAPAS[a.estado_tecnico]?.label ?? "Sin etapa", Object.values(ETAPAS).map((e) => e.label)) },
      { id: "zonas", titulo: "Meliponarios por zona", partes: contar(agenda, (a) => a.zona_nombre || "Sin zona") },
      { id: "trabajador", titulo: "Visitas por trabajador", partes: contar(calendario, (v) => v.trabajador_nombre || "Trabajador") },
      { id: "tipo", titulo: "Visitas por tipo", partes: contar(calendario, (v) => TIPOS_VISITA[v.tipo_visita] ?? "Visita técnica") },
      { id: "fichas", titulo: "Estado de la ficha en las visitas", partes: contar(calendario, (v) => (v.estado_formulario ? ESTADO_FICHA[v.estado_formulario] ?? v.estado_formulario : "Sin capturar")) },
    ],
  };
}

export function indicadores(rol, datos) {
  const f = rol === "trabajador" ? trabajador : rol === "coordinador" ? coordinador : cliente;
  return f(datos);
}
