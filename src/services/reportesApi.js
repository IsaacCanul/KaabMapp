import { Alert, Platform } from "react-native";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { File, Paths } from "expo-file-system";
import * as FSLegacy from "expo-file-system/legacy";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as IntentLauncher from "expo-intent-launcher";

import { getSesionConRespaldo, supabase } from "../lib/supabase";
import { getMisMeliponariosRequest } from "./meliponariosApi";
import { DISPONIBILIDAD_PRODUCTO, listarProductosMeliponarioRequest } from "./meliponariosPublicosApi";
import { infoEstadoOperativo } from "./meliponarioClienteApi";
import {
  PREGUNTAS,
  TIPOS_VISITA,
  calendarioTrabajadorRequest,
  formatearProgramacion,
  getMisVisitasAsignadasRequest,
  hoyMexico,
  obtenerFichaTecnicaRequest,
  visitasClienteRequest,
} from "./fichaTecnicaApi";
import { getBandejaSolicitudesTerritorialesRequest, getMisZonasActivasRequest } from "./territorialApi";
import { ETAPAS, agendaRequest, bandejaRevisionesRequest, calendarioRequest, misGruposRequest } from "./coordinacionApi";
import { PERIODOS, calendarioPorTramos, claveMes, dentro, rangoPeriodo } from "./reportes/periodos";
import {
  COLORES,
  SERIES_COLONIAS,
  SERIE_UNICA,
  barras,
  columnas,
  contarPor,
  esc,
  linea,
  ordenarDesc,
  partesDe,
  porMes,
  segmentada,
  graficaCategoria,
  graficaTiempo,
} from "./reportes/graficas";

export { PERIODOS };


/* =====================================================
   REPORTES EN PDF (uno por rol)

   1. Cliente: «Reporte de mis meliponarios».
   2. Trabajador de campo: «Reporte de actividad de campo».
   3. Coordinador de campo: «Reporte de coordinación de campo».

   Periodos: este mes, mes anterior, este semestre, este año o todo.
   Se arman con los mismos servicios que usa la app (lo que el
   backend permite ver a cada rol). En el teléfono se genera un PDF
   y se comparte; en web se abre el diálogo de impresión.
===================================================== */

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

const fecha = (v) => {
  if (!v) return "—";
  const d = new Date(String(v).length === 10 ? `${v}T12:00:00` : v);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
};

const ahora = () =>
  new Date().toLocaleString("es-MX", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

async function usuarioActual() {
  const { data } = await getSesionConRespaldo();
  const user = data?.session?.user;
  if (!user) throw new Error("Inicia sesión para generar reportes.");
  const { data: perfil } = await supabase.from("perfiles").select("nombre, apellidos").eq("id", user.id).maybeSingle();
  return [perfil?.nombre, perfil?.apellidos].filter(Boolean).join(" ") || user.email || "Usuario";
}


/* =====================================================
   PLANTILLA
===================================================== */

function documento({ titulo, subtitulo, usuario, periodo, cuerpo }) {
  // (el periodo ya incluye la agrupación cuando viene del dashboard)
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)}</title>
<style>
  @page { size: A4; margin: 16mm 14mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #15261F; font-size: 11px; margin: 0; }
  .banda { background: #06492E; color: #fff; padding: 18px 20px; border-radius: 12px; }
  .marca { font-size: 11px; letter-spacing: 2px; color: #CFE3D5; font-weight: 700; }
  h1 { font-size: 22px; margin: 4px 0 2px; }
  .sub { color: #CFE3D5; font-size: 12px; }
  .meta { display: flex; flex-wrap: wrap; gap: 6px 22px; margin: 12px 2px 4px; color: #4F5A55; }
  .meta b { color: #06492E; }
  h2 { font-size: 14px; color: #06492E; margin: 20px 0 8px; padding-bottom: 4px; border-bottom: 2px solid #E4A916; page-break-after: avoid; break-after: avoid; }
  h3 { font-size: 12px; color: #06492E; margin: 14px 0 6px; page-break-after: avoid; break-after: avoid; }
  .bloque { page-break-inside: avoid; break-inside: avoid; }
  .kpis { display: flex; flex-wrap: wrap; gap: 8px; }
  .kpi { flex: 1 1 22%; min-width: 110px; border: 1px solid #E6E1D5; border-radius: 10px; padding: 10px; background: #FCFAF2; }
  .kpi .n { font-size: 20px; font-weight: 800; color: #075A3D; }
  .kpi .l { font-size: 10px; color: #747A76; font-weight: 700; text-transform: uppercase; letter-spacing: .4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 4px; }
  tr { page-break-inside: avoid; }
  th { background: #E7F0E8; color: #06492E; text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .3px; padding: 7px 6px; }
  td { padding: 6px; border-bottom: 1px solid #EEEAE0; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; }
  .chip { display: inline-block; padding: 2px 7px; border-radius: 9px; font-size: 10px; font-weight: 700; background: #F1EFE7; }
  .ok { background: #E5F3DF; color: #257849; } .warn { background: #FFF0CE; color: #926000; }
  .bad { background: #FCE9E7; color: #B42318; } .info { background: #E7F0FB; color: #1F5FAD; }
  .ficha { border: 1px solid #E6E1D5; border-radius: 10px; padding: 10px 12px; margin-top: 10px; page-break-inside: avoid; }
  .ficha dl { display: grid; grid-template-columns: 38% 62%; gap: 4px 8px; margin: 6px 0 0; }
  .ficha dt { color: #747A76; } .ficha dd { margin: 0; font-weight: 600; }
  .grafica { border: 1px solid #E6E1D5; border-radius: 10px; padding: 10px 12px 6px; margin-top: 10px; page-break-inside: avoid; break-inside: avoid; }
  .g-titulo { font-size: 12px; font-weight: 800; color: #06492E; }
  .g-nota { font-size: 9.5px; color: #747A76; margin: 2px 0 6px; }
  .vacio { color: #747A76; font-style: italic; padding: 6px 0; }
  .pie { margin-top: 26px; padding-top: 8px; border-top: 1px solid #E6E1D5; color: #747A76; font-size: 9.5px; }
</style></head>
<body>
  <div class="banda">
    <div class="marca">KAABMAP · MELIPONARIOS DE YUCATÁN</div>
    <h1>${esc(titulo)}</h1>
    <div class="sub">${esc(subtitulo)}</div>
  </div>
  <div class="meta">
    <span><b>Generado por:</b> ${esc(usuario)}</span>
    <span><b>Fecha:</b> ${esc(ahora())}</span>
    <span><b>Periodo:</b> ${esc(periodo)}</span>
  </div>
  ${cuerpo}
  <div class="pie">
    Reporte generado desde la aplicación KaabMap con la información registrada al
    momento de su generación. Solo incluye lo que la cuenta tiene permitido consultar.
  </div>
</body></html>`;
}

const kpis = (l) =>
  `<div class="kpis">${l.map(([n, t]) => `<div class="kpi"><div class="n">${esc(n)}</div><div class="l">${esc(t)}</div></div>`).join("")}</div>`;

const tabla = (enc, filas, vacio = "Sin datos.") =>
  filas.length
    ? `<table><thead><tr>${enc.map((h) => `<th${h.startsWith("#") ? ' class="num"' : ""}>${esc(h.replace(/^#/, ""))}</th>`).join("")}</tr></thead><tbody>${filas.join("")}</tbody></table>`
    : `<div class="vacio">${esc(vacio)}</div>`;

const chip = (t, c = "") => `<span class="chip ${c}">${esc(t)}</span>`;
const claseRegistro = (e) => (e === "aprobada" ? "ok" : e === "rechazada" ? "bad" : e === "correccion" ? "warn" : e ? "info" : "");
const claseFicha = (e) => (e === "aprobada" ? "ok" : e === "correccion" ? "bad" : e === "borrador" ? "warn" : e ? "info" : "warn");
const seccionGraficas = (lista) => {
  const g = lista.filter(Boolean).join("");
  return g ? `<h2>Gráficas</h2>${g}` : "";
};


/* =====================================================
   1. CLIENTE
===================================================== */

export async function datosReporteCliente(periodo = "anio", granularidad = "auto") {
  const rango = rangoPeriodo(periodo, granularidad);
  const [usuario, meliponarios] = await Promise.all([usuarioActual(), getMisMeliponariosRequest()]);
  const ids = meliponarios.map((m) => m.id);

  const [especiesRes, productos, visitas] = await Promise.all([
    ids.length
      ? supabase
          .from("meliponarios_especies_declaradas")
          .select("meliponario_id, cantidad_cajas, cantidad_jobones, especies(nombre_comun, nombre_cientifico)")
          .in("meliponario_id", ids)
      : Promise.resolve({ data: [] }),
    Promise.all(
      meliponarios.map((m) =>
        listarProductosMeliponarioRequest(m.id).then((l) => [String(m.id), l]).catch(() => [String(m.id), []])
      )
    ),
    calendarioPorTramos(visitasClienteRequest, rango),
  ]);

  const especies = {};
  for (const e of especiesRes.data ?? []) {
    (especies[String(e.meliponario_id)] ??= []).push({
      nombre: e.especies?.nombre_comun || e.especies?.nombre_cientifico || "Especie",
      cientifico: e.especies?.nombre_cientifico ?? "",
      cajas: Number(e.cantidad_cajas ?? 0),
      hobones: Number(e.cantidad_jobones ?? 0),
    });
  }

  return { usuario, rango, meliponarios, especies, productos: Object.fromEntries(productos), visitas };
}

export function htmlReporteCliente({ usuario, rango, meliponarios, especies, productos, visitas }, opciones = {}) {
  const todas = Object.values(especies).flat();
  const sumaE = (f) => todas.reduce((t, e) => t + f(e), 0);
  const registradosPeriodo = meliponarios.filter((m) => dentro(m.fecha_creacion, rango));
  const listaProductos = Object.values(productos).flat();

  // Acumulado: los registrados antes del periodo más los de cada mes.
  const previos = rango.desde ? meliponarios.filter((m) => m.fecha_creacion && m.fecha_creacion.slice(0, 10) < rango.desde).length : 0;
  const nuevosPorMes = porMes(meliponarios, (m) => rango.clave(m.fecha_creacion), rango.meses);
  let acum = rango.desde ? previos : meliponarios.filter((m) => claveMes(m.fecha_creacion) < rango.meses[0]?.clave).length;
  const acumulado = nuevosPorMes.map((n) => (acum += n));

  const resumen = kpis([
    [meliponarios.length, "Meliponarios"],
    [registradosPeriodo.length, "Registrados en el periodo"],
    [meliponarios.filter((m) => m.solicitud_estado === "aprobada").length, "Aprobados"],
    [meliponarios.filter((m) => m.visibilidad === "publico").length, "Públicos en el mapa"],
    [sumaE((e) => e.cajas), "Cajas tecnificadas"],
    [sumaE((e) => e.hobones), "Hobones"],
    [listaProductos.filter((p) => p.estado === "disponible").length, "Productos disponibles"],
    [visitas.length, "Visitas técnicas en el periodo"],
  ]);

  const graficas = seccionGraficas([
    barras({
      titulo: "Colonias por meliponario",
      nota: "Inventario actual: cajas tecnificadas y hobones de cada meliponario.",
      series: SERIES_COLONIAS,
      filas: ordenarDesc(
        meliponarios.map((m) => {
          const e = especies[String(m.id)] ?? [];
          return { etiqueta: m.nombre || "Meliponario", valores: [e.reduce((t, x) => t + x.cajas, 0), e.reduce((t, x) => t + x.hobones, 0)] };
        })
      ),
    }),
    barras({
      titulo: "Colonias por especie",
      series: SERIES_COLONIAS,
      filas: ordenarDesc(
        [...todas.reduce((mp, e) => {
          const p = mp.get(e.nombre) ?? [0, 0];
          mp.set(e.nombre, [p[0] + e.cajas, p[1] + e.hobones]);
          return mp;
        }, new Map())].map(([etiqueta, valores]) => ({ etiqueta, valores }))
      ),
    }),
    segmentada({
      titulo: "Estado de registro de tus meliponarios",
      partes: partesDe(meliponarios, (m) => ESTADO_REGISTRO[m.solicitud_estado ?? "borrador"] ?? "Borrador", Object.values(ESTADO_REGISTRO)),
    }),
    segmentada({
      titulo: "Estado operativo",
      partes: partesDe(meliponarios, (m) => infoEstadoOperativo(m.estado_operativo ?? "activo").label),
    }),
    segmentada({
      titulo: "Disponibilidad de productos",
      partes: ["disponible", "bajo_pedido", "no_disponible"].map((e, i) => ({
        etiqueta: DISPONIBILIDAD_PRODUCTO[e].label,
        valor: listaProductos.filter((p) => p.estado === e).length,
        color: [COLORES.cajas, COLORES.hobones, COLORES.categorias[1]][i],
      })),
    }),
    columnas({
      titulo: `Meliponarios registrados por ${rango.unidad}`,
      nota: rango.etiqueta,
      meses: rango.meses,
      valores: nuevosPorMes,
    }),
    linea({
      titulo: "Total de meliponarios registrados (acumulado)",
      nota: `Cuántos meliponarios tenías registrados al cierre de cada ${rango.unidad}.`,
      meses: rango.meses,
      valores: acumulado,
    }),
    barras({
      titulo: "Meliponarios por municipio",
      series: SERIE_UNICA,
      filas: ordenarDesc(contarPor(meliponarios, (m) => m.municipio || "Sin municipio")),
    }),
  ]);

  const filas = meliponarios.map((m) => {
    const e = especies[String(m.id)] ?? [];
    const est = m.solicitud_estado ?? "borrador";
    return `<tr>
      <td><b>${esc(m.nombre || "Meliponario")}</b><br><span style="color:#747A76">${esc([m.localidad, m.municipio].filter(Boolean).join(", ") || "Sin localidad")}</span></td>
      <td>${esc(fecha(m.fecha_creacion))}</td>
      <td>${chip(ESTADO_REGISTRO[est] ?? est, claseRegistro(est))}</td>
      <td>${chip(m.visibilidad === "publico" ? "Público" : "Privado", m.visibilidad === "publico" ? "ok" : "")}</td>
      <td>${esc(infoEstadoOperativo(m.estado_operativo ?? "activo").label)}</td>
      <td class="num">${e.reduce((t, x) => t + x.cajas, 0)}</td>
      <td class="num">${e.reduce((t, x) => t + x.hobones, 0)}</td>
    </tr>`;
  });

  const detalleEspecies = meliponarios
    .filter((m) => (especies[String(m.id)] ?? []).length)
    .map(
      (m) => `<div class="bloque"><h3>${esc(m.nombre)}</h3>${tabla(
        ["Especie", "Nombre científico", "#Cajas", "#Hobones"],
        especies[String(m.id)].map((e) => `<tr><td>${esc(e.nombre)}</td><td><i>${esc(e.cientifico)}</i></td><td class="num">${e.cajas}</td><td class="num">${e.hobones}</td></tr>`)
      )}</div>`
    )
    .join("");

  const filasProductos = meliponarios.flatMap((m) =>
    (productos[String(m.id)] ?? []).map((p) => {
      const info = DISPONIBILIDAD_PRODUCTO[p.estado] ?? { label: p.estado };
      return `<tr><td>${esc(m.nombre)}</td><td>${esc(p.nombre)}</td><td>${chip(info.label, p.estado === "disponible" ? "ok" : p.estado === "bajo_pedido" ? "warn" : "bad")}</td></tr>`;
    })
  );

  const filasVisitas = visitas.map(
    (v) => `<tr><td>${esc(v.nombre_meliponario)}</td><td>${esc(TIPOS_VISITA[v.tipo_visita] ?? "Visita técnica")}</td><td>${esc(formatearProgramacion(v.fecha_programada, v.hora_programada))}</td><td>${esc(v.estado_asignacion ?? "—")}</td></tr>`
  );

  const cuerpo = `
    <h2>Resumen</h2>${resumen}
    ${opciones.graficas ?? graficas}
    ${opciones.detalle === false ? "" : `
    <h2>Meliponarios</h2>
    ${tabla(["Meliponario", "Registro", "Estado", "Visibilidad", "Operación", "#Cajas", "#Hobones"], filas, "Todavía no tienes meliponarios registrados.")}
    <h2>Especies por meliponario</h2>
    ${detalleEspecies || '<div class="vacio">No hay especies declaradas.</div>'}
    <h2>Productos ofrecidos</h2>
    ${tabla(["Meliponario", "Producto", "Disponibilidad"], filasProductos, "No ofreces productos del catálogo todavía.")}
    <h2>Visitas técnicas del periodo</h2>
    ${tabla(["Meliponario", "Tipo de visita", "Fecha y hora", "Estado"], filasVisitas, "No hubo visitas técnicas programadas en el periodo.")}
    `}
  `;

  return documento({
    titulo: "Reporte de mis meliponarios",
    subtitulo: "Inventario de colonias, estado de registro, productos y visitas técnicas",
    usuario,
    periodo: rango.etiqueta,
    cuerpo,
  });
}


/* =====================================================
   2. TRABAJADOR DE CAMPO
===================================================== */

export async function datosReporteTrabajador(periodo = "mes", granularidad = "auto") {
  const rango = rangoPeriodo(periodo, granularidad);
  const [usuario, zonasRes, bandejaRes, visitasRes, calendario] = await Promise.all([
    usuarioActual(),
    getMisZonasActivasRequest().catch(() => []),
    getBandejaSolicitudesTerritorialesRequest().catch(() => []),
    getMisVisitasAsignadasRequest().catch(() => ({ visitas: [] })),
    calendarioPorTramos(calendarioTrabajadorRequest, rango),
  ]);

  const solicitudes = (Array.isArray(bandejaRes) ? bandejaRes : []).filter((s) => dentro(s.fecha_envio ?? s.fecha_creacion, rango));
  const visitas = (visitasRes.visitas ?? []).filter(
    (v) => dentro(v.fecha_asignacion, rango) || dentro(v.fecha_programada, rango)
  );

  const fichas = await Promise.all(
    visitas
      .filter((v) => v.visita_tecnica_id && v.estado_formulario && v.estado_formulario !== "borrador")
      .map((v) =>
        obtenerFichaTecnicaRequest(v.visita_tecnica_id)
          .then((ficha) => (ficha ? { visita: v, ficha } : null))
          .catch(() => null)
      )
  );

  return { usuario, rango, zonas: zonasRes, solicitudes, visitas, calendario, fichas: fichas.filter(Boolean) };
}

function textoRespuesta(p, r) {
  if (!r) return "—";
  if (p.tipo === "sino") return r.valor === true ? "Sí" : r.valor === false ? "No" : "—";
  const l = (r.seleccion ?? []).map((v) => (v === "otro" && r.otro ? `Otro: ${r.otro}` : p.opciones?.find((o) => o.value === v)?.label ?? v));
  return l.length ? l.join(", ") : "—";
}

export function htmlReporteTrabajador({ usuario, rango, zonas, solicitudes, visitas: activas, calendario, fichas }, opciones = {}) {
  const n = (l, f) => l.filter(f).length;
  // La bandeja solo trae asignaciones activas; las ya completadas vienen
  // del calendario. Se unen por asignación para no contar dos veces.
  const porId = new Map(calendario.map((v) => [String(v.asignacion_id), v]));
  for (const v of activas) porId.set(String(v.asignacion_id), { ...porId.get(String(v.asignacion_id)), ...v });
  const visitas = [...porId.values()];
  const etapa = (v) => (!v.estado_formulario ? "Por capturar" : ESTADO_FICHA[v.estado_formulario] ?? v.estado_formulario);

  const colonias = new Map();
  for (const { ficha } of fichas) {
    for (const e of ficha.especies) {
      const p = colonias.get(e.nombre) ?? [0, 0];
      colonias.set(e.nombre, [p[0] + e.cantidad_cajas, p[1] + e.cantidad_jobones]);
    }
  }

  const resumen = kpis([
    [zonas.length, "Zonas activas"],
    [visitas.length, "Visitas del periodo"],
    [activas.length, "Asignaciones activas"],
    [n(visitas, (v) => !v.fecha_programada), "Por programar"],
    [n(visitas, (v) => ["enviada", "en_revision"].includes(v.estado_formulario)), "Fichas en validación"],
    [n(visitas, (v) => v.estado_formulario === "aprobada"), "Fichas aprobadas"],
    [n(solicitudes, (s) => ["enviada", "en_revision"].includes(s.estado)), "Solicitudes pendientes"],
    [n(solicitudes, (s) => s.estado === "aprobada"), "Registros aprobados"],
  ]);

  const graficas = seccionGraficas([
    segmentada({
      titulo: "Estado de las fichas técnicas",
      partes: partesDe(visitas, etapa, ["Por capturar", ...new Set(Object.values(ESTADO_FICHA))]),
    }),
    columnas({
      titulo: `Visitas programadas por ${rango.unidad}`,
      nota: rango.etiqueta,
      meses: rango.meses,
      valores: porMes(calendario, (v) => rango.clave(v.fecha_programada), rango.meses),
    }),
    segmentada({
      titulo: "Visitas por tipo",
      partes: partesDe(visitas, (v) => TIPOS_VISITA[v.tipo_visita] ?? "Visita técnica"),
    }),
    barras({
      titulo: "Visitas por localidad",
      series: SERIE_UNICA,
      filas: ordenarDesc(contarPor(visitas, (v) => v.localidad_nombre || "Sin localidad")),
    }),
    segmentada({
      titulo: "Solicitudes de registro por resultado",
      partes: partesDe(solicitudes, (s) => ESTADO_REGISTRO[s.estado] ?? s.estado),
    }),
    barras({
      titulo: "Colonias observadas por especie",
      nota: "Según las fichas técnicas capturadas.",
      series: SERIES_COLONIAS,
      filas: ordenarDesc([...colonias].map(([etiqueta, valores]) => ({ etiqueta, valores }))),
    }),
  ]);

  const filasVisitas = [...visitas]
    .sort((a, b) => String(a.fecha_programada ?? "9").localeCompare(String(b.fecha_programada ?? "9")))
    .map(
      (v) => `<tr>
        <td><b>${esc(v.nombre_meliponario || "Meliponario")}</b><br><span style="color:#747A76">${esc(v.localidad_nombre || "")}</span></td>
        <td>${esc(TIPOS_VISITA[v.tipo_visita] ?? "Visita técnica")}</td>
        <td>${esc(fecha(v.fecha_asignacion))}</td>
        <td>${v.fecha_programada ? esc(formatearProgramacion(v.fecha_programada, v.hora_programada)) : chip("Sin programar", "warn")}</td>
        <td>${chip(etapa(v), claseFicha(v.estado_formulario))}</td>
      </tr>`
    );

  const filasSolicitudes = solicitudes.map(
    (s) => `<tr><td>${esc(s.nombre_meliponario || "Meliponario")}</td><td>${esc(s.localidad_nombre || "—")}</td><td>${esc(fecha(s.fecha_envio ?? s.fecha_creacion))}</td><td>${chip(ESTADO_REGISTRO[s.estado] ?? s.estado, claseRegistro(s.estado))}</td></tr>`
  );

  const detalleFichas = fichas
    .map(({ visita, ficha }) => {
      const cajas = ficha.especies.reduce((t, e) => t + e.cantidad_cajas, 0);
      const hob = ficha.especies.reduce((t, e) => t + e.cantidad_jobones, 0);
      const esp = ficha.especies.length ? ficha.especies.map((e) => `${e.nombre} (${e.cantidad_cajas} cajas, ${e.cantidad_jobones} hobones)`).join("; ") : "—";
      return `<div class="ficha">
        <b>${esc(visita.nombre_meliponario)}</b> · ${esc(visita.localidad_nombre || "")}
        &nbsp;${chip(ESTADO_FICHA[visita.estado_formulario] ?? visita.estado_formulario, claseFicha(visita.estado_formulario))}
        <dl>
          <dt>Tipo de visita</dt><dd>${esc(TIPOS_VISITA[visita.tipo_visita] ?? "Visita técnica")}</dd>
          <dt>Especies observadas</dt><dd>${esc(esp)}</dd>
          <dt>Total de colonias</dt><dd>${cajas} cajas tecnificadas · ${hob} hobones</dd>
          ${PREGUNTAS.map((p) => `<dt>${esc(p.titulo)}</dt><dd>${esc(textoRespuesta(p, ficha.respuestas[p.id]))}</dd>`).join("")}
          <dt>Observaciones</dt><dd>${esc(ficha.observaciones || "—")}</dd>
        </dl>
      </div>`;
    })
    .join("");

  const cuerpo = `
    <h2>Resumen</h2>${resumen}
    <div class="meta"><span><b>Zonas:</b> ${esc(zonas.map((z) => z.nombre).join(", ") || "Sin zonas activas")}</span></div>
    ${opciones.graficas ?? graficas}
    ${opciones.detalle === false ? "" : `
    <h2>Visitas técnicas</h2>
    ${tabla(["Meliponario", "Tipo", "Asignada", "Programada", "Ficha técnica"], filasVisitas, "No hay visitas en el periodo.")}
    <h2>Solicitudes de registro en mis zonas</h2>
    ${tabla(["Meliponario", "Localidad", "Fecha", "Estado"], filasSolicitudes, "No hay solicitudes en el periodo.")}
    <h2>Fichas técnicas capturadas</h2>
    ${detalleFichas || '<div class="vacio">No hay fichas enviadas en el periodo.</div>'}
    `}
  `;

  return documento({
    titulo: "Reporte de actividad de campo",
    subtitulo: "Visitas técnicas, fichas capturadas y revisión de registros en mis zonas",
    usuario,
    periodo: rango.etiqueta,
    cuerpo,
  });
}


/* =====================================================
   3. COORDINADOR DE CAMPO
===================================================== */

export async function datosReporteCoordinador(periodo = "mes", granularidad = "auto") {
  const rango = rangoPeriodo(periodo, granularidad);
  const [usuario, agenda, bandeja, grupos, calendario] = await Promise.all([
    usuarioActual(),
    agendaRequest().catch(() => []),
    bandejaRevisionesRequest().catch(() => []),
    misGruposRequest().catch(() => ({ grupos: [], zonas: [] })),
    calendarioPorTramos(calendarioRequest, rango),
  ]);
  return { usuario, rango, agenda, bandeja, grupos: grupos.grupos, zonas: grupos.zonas, calendario };
}

export function htmlReporteCoordinador({ usuario, rango, agenda, bandeja, grupos, zonas, calendario }, opciones = {}) {
  const n = (l, f) => l.filter(f).length;
  const trabajadores = new Set(grupos.flatMap((g) => g.integrantes.map((t) => t.id)));
  const etapaLabel = (a) => ETAPAS[a.estado_tecnico]?.label ?? "Sin etapa";

  const resumen = kpis([
    [zonas.length, "Zonas a cargo"],
    [grupos.length, "Grupos"],
    [trabajadores.size, "Trabajadores"],
    [agenda.length, "Meliponarios en agenda"],
    [n(agenda, (a) => a.estado_tecnico === "primera_visita_pendiente"), "Primeras visitas pendientes"],
    [bandeja.length, "Fichas por revisar"],
    [n(agenda, (a) => a.estado_tecnico === "verificado" || a.verificado_tecnicamente), "Verificados"],
    [calendario.length, "Visitas programadas en el periodo"],
  ]);

  const graficas = seccionGraficas([
    segmentada({
      titulo: "Meliponarios por etapa técnica",
      nota: `Agenda actual · ${agenda.length} meliponarios`,
      partes: partesDe(agenda, etapaLabel, Object.values(ETAPAS).map((e) => e.label)),
    }),
    barras({
      titulo: "Meliponarios por zona",
      series: SERIE_UNICA,
      filas: ordenarDesc(contarPor(agenda, (a) => a.zona_nombre || "Sin zona")),
    }),
    columnas({
      titulo: `Visitas programadas por ${rango.unidad}`,
      nota: rango.etiqueta,
      meses: rango.meses,
      valores: porMes(calendario, (v) => rango.clave(v.fecha_programada), rango.meses),
    }),
    barras({
      titulo: "Visitas por trabajador",
      nota: "Visitas con día y hora en el periodo.",
      series: SERIE_UNICA,
      filas: ordenarDesc(contarPor(calendario, (v) => v.trabajador_nombre || "Trabajador")),
    }),
    segmentada({
      titulo: "Visitas por tipo",
      partes: partesDe(calendario, (v) => TIPOS_VISITA[v.tipo_visita] ?? "Visita técnica"),
    }),
    segmentada({
      titulo: "Estado de la ficha en las visitas del periodo",
      partes: partesDe(calendario, (v) => (v.estado_formulario ? ESTADO_FICHA[v.estado_formulario] ?? v.estado_formulario : "Sin capturar")),
    }),
  ]);

  const filasGrupos = grupos.map(
    (g) => `<tr><td><b>${esc(g.nombre)}</b></td><td>${esc(g.zona_nombre ?? "—")}</td><td>${esc(g.integrantes.map((t) => t.nombre).join(", ") || "—")}</td></tr>`
  );

  const filasVisitas = calendario.map(
    (v) => `<tr><td>${esc(formatearProgramacion(v.fecha_programada, v.hora_programada))}</td><td><b>${esc(v.nombre_meliponario)}</b><br><span style="color:#747A76">${esc(v.localidad_nombre || "")}</span></td><td>${esc(v.trabajador_nombre || "—")}</td><td>${esc(TIPOS_VISITA[v.tipo_visita] ?? "Visita técnica")}</td><td>${chip(v.estado_formulario ? ESTADO_FICHA[v.estado_formulario] ?? v.estado_formulario : "Sin capturar", claseFicha(v.estado_formulario))}</td></tr>`
  );

  const filasBandeja = bandeja.map(
    (f) => `<tr><td>${esc(f.nombre_meliponario ?? "Meliponario")}</td><td>${esc(f.trabajador_nombre ?? "—")}</td><td>${esc(fecha(f.fecha_visita))}</td><td>${esc(fecha(f.fecha_envio))}</td><td>${chip(ESTADO_FICHA[f.estado] ?? f.estado, claseFicha(f.estado))}</td></tr>`
  );

  const pendientes = agenda
    .filter((a) => a.estado_tecnico === "primera_visita_pendiente")
    .map((a) => `<tr><td>${esc(a.nombre)}</td><td>${esc(a.localidad || "—")}</td><td>${esc(a.zona_nombre || "—")}</td></tr>`);

  const cuerpo = `
    <h2>Resumen</h2>${resumen}
    <div class="meta"><span><b>Zonas:</b> ${esc(zonas.map((z) => z.nombre).join(", ") || "Sin zonas")}</span></div>
    ${opciones.graficas ?? graficas}
    ${opciones.detalle === false ? "" : `
    <h2>Grupos de trabajo</h2>
    ${tabla(["Grupo", "Zona", "Trabajadores"], filasGrupos, "No tienes grupos a tu cargo.")}
    <h2>Visitas programadas en el periodo</h2>
    ${tabla(["Fecha y hora", "Meliponario", "Trabajador", "Tipo", "Ficha"], filasVisitas, "No hay visitas programadas en el periodo.")}
    <h2>Fichas técnicas por revisar</h2>
    ${tabla(["Meliponario", "Trabajador", "Visita", "Enviada", "Estado"], filasBandeja, "No hay fichas pendientes de revisión.")}
    <h2>Meliponarios pendientes de primera visita</h2>
    ${tabla(["Meliponario", "Localidad", "Zona"], pendientes, "No hay meliponarios pendientes de primera visita.")}
    `}
  `;

  return documento({
    titulo: "Reporte de coordinación de campo",
    subtitulo: "Agenda territorial, visitas técnicas, revisiones y grupos de trabajo",
    usuario,
    periodo: rango.etiqueta,
    cuerpo,
  });
}


/* =====================================================
   PDF DESDE EL DASHBOARD
   Exporta lo que la persona eligió: periodo, agrupación (días,
   semanas o meses), las tarjetas marcadas y su tipo de gráfica,
   y si incluye las tablas de detalle.
===================================================== */

const HTML_POR_ROL = {
  cliente: htmlReporteCliente,
  trabajador: htmlReporteTrabajador,
  coordinador: htmlReporteCoordinador,
};

export function htmlDesdeDashboard(rol, datos, ind, { tipos, incluidas, detalle }) {
  const meses = datos.rango.meses;
  const tiempo = ind.tiempo
    .filter((g) => incluidas.has(g.id))
    .map((g) => graficaTiempo({ titulo: g.titulo, nota: g.nota, meses, valores: g.valores, tipo: tipos[g.id] }))
    .join("");
  const categorias = ind.categorias
    .filter((g) => incluidas.has(g.id) && g.partes.length)
    .map((g) => graficaCategoria({ titulo: g.titulo, nota: g.nota, partes: g.partes, series: g.series, tipo: tipos[g.id] }))
    .join("");

  const graficas =
    (tiempo ? `<h2>Evolución en el periodo</h2>${tiempo}` : "") +
    (categorias ? `<h2>Distribución</h2>${categorias}` : "");

  const unidad = datos.rango.unidad === "día" ? "días" : datos.rango.unidad === "semana" ? "semanas" : "meses";
  const conAgrupacion = { ...datos, rango: { ...datos.rango, etiqueta: `${datos.rango.etiqueta} · comparado por ${unidad}` } };
  return HTML_POR_ROL[rol](conAgrupacion, { graficas, detalle });
}


/* =====================================================
   GENERAR Y COMPARTIR
===================================================== */

// Web: imprime el reporte desde un marco oculto (no la pantalla actual).
function imprimirEnWeb(html) {
  return new Promise((resolve, reject) => {
    try {
      const marco = document.createElement("iframe");
      marco.setAttribute("aria-hidden", "true");
      Object.assign(marco.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });
      document.body.appendChild(marco);
      const doc = marco.contentWindow.document;
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        marco.contentWindow.focus();
        marco.contentWindow.print();
        setTimeout(() => marco.remove(), 1000);
        resolve();
      }, 350);
    } catch (e) {
      reject(e);
    }
  });
}

/* ---------- Descargar en Android (carpeta elegida una vez) ---------- */

const CLAVE_CARPETA = "kaabmap:reportes:carpeta";

// "content://…/tree/primary%3ADownload" → "Download".
const nombreCarpeta = (uri) => {
  const parte = decodeURIComponent(String(uri ?? "")).split(/[:/]/).filter(Boolean).pop();
  return parte || "la carpeta elegida";
};

/*
 * Android no deja escribir directo en Descargas. Con el Storage Access
 * Framework la persona elige la carpeta una sola vez (se abre en
 * Descargas); la app recuerda ese permiso y después guarda directo.
 */
async function guardarEnCarpetaAndroid(base64, nombre) {
  const SAF = FSLegacy.StorageAccessFramework;
  const escribir = async (carpeta) => {
    const uri = await SAF.createFileAsync(carpeta, nombre.replace(/\.pdf$/i, ""), "application/pdf");
    await FSLegacy.writeAsStringAsync(uri, base64, { encoding: FSLegacy.EncodingType.Base64 });
    return uri;
  };

  let carpeta = null;
  try {
    carpeta = await AsyncStorage.getItem(CLAVE_CARPETA);
  } catch {
    carpeta = null;
  }

  if (carpeta) {
    try {
      return { uri: await escribir(carpeta), carpeta: nombreCarpeta(carpeta) };
    } catch {
      // Se revocó el permiso o ya no existe la carpeta: se vuelve a pedir.
      await AsyncStorage.removeItem(CLAVE_CARPETA).catch(() => {});
    }
  }

  // Android no permite usar Descargas tal cual: se pide una subcarpeta.
  const seguir = await new Promise((resolve) =>
    Alert.alert(
      "Elige dónde guardar tus reportes",
      "Android no deja guardar directo en Descargas. En la siguiente pantalla toca «Crear carpeta», ponle por nombre KaabMap y luego «Usar esta carpeta» y «Permitir».\n\nSolo se hace una vez.",
      [
        { text: "Cancelar", style: "cancel", onPress: () => resolve(false) },
        { text: "Continuar", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    )
  );
  if (!seguir) throw new Error("No se descargó el reporte.");

  const permiso = await SAF.requestDirectoryPermissionsAsync(SAF.getUriForDirectoryInRoot("Download"));
  if (!permiso.granted) {
    throw new Error("No se guardó: elige una carpeta para descargar el reporte.");
  }
  await AsyncStorage.setItem(CLAVE_CARPETA, permiso.directoryUri).catch(() => {});
  return { uri: await escribir(permiso.directoryUri), carpeta: nombreCarpeta(permiso.directoryUri) };
}

/*
 * Abre el PDF descargado con el menú «Abrir con» de Android (lector de
 * PDF, Drive…). Se da permiso temporal de lectura a la app elegida.
 */
export async function abrirPdfAndroid(uri) {
  try {
    await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
      data: uri,
      type: "application/pdf",
      flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
    });
  } catch (e) {
    throw new Error(
      /No Activity|ActivityNotFound/i.test(String(e?.message))
        ? "No hay una app para abrir PDF en este teléfono. Instala un lector de PDF o usa «Compartir»."
        : `No se pudo abrir el PDF: ${e?.message ?? "error desconocido"}`
    );
  }
}

// Olvida la carpeta elegida; la próxima descarga vuelve a preguntar.
export async function olvidarCarpetaReportes() {
  await AsyncStorage.removeItem(CLAVE_CARPETA).catch(() => {});
}

/*
 * modo "descargar" (Android): guarda el PDF en la carpeta elegida.
 * modo "compartir": abre el menú del sistema (WhatsApp, correo, Drive…).
 * En iOS «descargar» también usa el menú del sistema («Guardar en Archivos»).
 * En web se abre el diálogo de impresión («Guardar como PDF»).
 *
 * Teléfono: expo-print entrega el PDF en base64 y se escribe en la
 * caché de la propia app con un nombre legible. No se comparte el
 * archivo que deja expo-print porque, en Expo Go, está fuera de las
 * carpetas que la app puede leer ("Not allowed to read file").
 */
export async function generarPdf(html, nombreArchivo, modo = "compartir") {
  if (Platform.OS === "web") {
    await imprimirEnWeb(html);
    return { web: true };
  }

  const { base64 } = await Print.printToFileAsync({ html, base64: true });
  if (!base64) throw new Error("No se pudo generar el PDF.");

  const nombre = `${String(nombreArchivo || "Reporte_KaabMap")
    .normalize("NFD")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")}_${hoyMexico()}.pdf`;

  if (modo === "descargar" && Platform.OS === "android") {
    const r = await guardarEnCarpetaAndroid(base64, nombre);
    // Android agrega «(1)», «(2)»… si ya existe un archivo con ese nombre.
    const real = decodeURIComponent(r.uri).split(/[/:]/).pop() || nombre;
    return { descargado: true, ...r, nombre: real };
  }

  const archivo = new File(Paths.cache, nombre);
  if (archivo.exists) archivo.delete();
  archivo.create();
  await archivo.write(base64, { encoding: "base64" });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(archivo.uri, {
      mimeType: "application/pdf",
      UTI: "com.adobe.pdf",
      dialogTitle: "Compartir reporte de KaabMap",
    });
  }

  return { uri: archivo.uri, nombre };
}
