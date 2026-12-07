import { DIAS_MAX_CALENDARIO, aFechaTexto, hoyMexico, deFechaTexto } from "../fichaTecnicaApi";

/*
 * Periodos de los reportes. Las fechas se manejan como días locales
 * (YYYY-MM-DD) para no desplazar fechas por la zona horaria.
 */
export const PERIODOS = [
  { value: "mes", label: "Este mes" },
  { value: "anterior", label: "Mes anterior" },
  { value: "semestre", label: "Este semestre" },
  { value: "anio", label: "Este año" },
  { value: "todo", label: "Todo" },
];

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/*
 * Regresa { desde, hasta, etiqueta, meses } con desde/hasta como
 * "YYYY-MM-DD" (hasta incluido) o null si no hay límite.
 * meses: lista de { clave: "YYYY-MM", etiqueta: "nov 26" } para las
 * gráficas por mes (en «Todo», los últimos 12 meses).
 */
export function rangoPeriodo(periodo, granularidad = "auto") {
  const hoy = deFechaTexto(hoyMexico());
  const y = hoy.getFullYear();
  const m = hoy.getMonth();
  let desde = null;
  let hasta = null;

  if (periodo === "mes") {
    desde = new Date(y, m, 1);
    hasta = new Date(y, m + 1, 0);
  } else if (periodo === "anterior") {
    desde = new Date(y, m - 1, 1);
    hasta = new Date(y, m, 0);
  } else if (periodo === "semestre") {
    const inicio = m < 6 ? 0 : 6;
    desde = new Date(y, inicio, 1);
    hasta = new Date(y, inicio + 6, 0);
  } else if (periodo === "anio") {
    desde = new Date(y, 0, 1);
    hasta = new Date(y, 11, 31);
  } else if (/^m\d+$/.test(String(periodo))) {
    // «mN»: los últimos N meses, contando el actual (m1 = este mes).
    const n = Math.min(24, Math.max(1, Number(periodo.slice(1))));
    desde = new Date(y, m - (n - 1), 1);
    hasta = new Date(y, m + 1, 0);
  }

  /*
   * Agrupación: «semana» = 4 semanas por mes (1–7, 8–14, 15–21 y 22 al
   * fin de mes), así 6 meses son 24 semanas; «mes» = mes por mes.
   * «auto»: semanas en los periodos de un mes, meses en los demás.
   */
  const unMes = periodo === "mes" || periodo === "anterior" || periodo === "m1";
  const porDia = granularidad === "dia" && Boolean(desde);
  const porSemana = !porDia && (granularidad === "semana" || (granularidad !== "mes" && unMes));
  const primerMes = desde ?? new Date(y, m - 11, 1);
  const ultimoMes = hasta ?? new Date(y, m, 1);
  const meses = [];

  const DIAS_SEM = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
  if (porDia) {
    for (let d = new Date(desde); d <= hasta; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      meses.push({
        clave: aFechaTexto(d),
        etiqueta: `${d.getDate()} ${MESES[d.getMonth()]}`,
        corta: `${d.getDate()} ${MESES[d.getMonth()]}`,
        detalle: `${DIAS_SEM[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`,
      });
    }
  }

  for (let d = new Date(primerMes.getFullYear(), primerMes.getMonth(), 1); !porDia && d <= ultimoMes; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const nombre = `${MESES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`;
    if (!porSemana) {
      meses.push({ clave: ym, etiqueta: nombre, corta: nombre });
      continue;
    }
    const fin = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    [[1, 7], [8, 14], [15, 21], [22, fin]].forEach(([a, b], n) => {
      meses.push({
        clave: `${ym}-S${n + 1}`,
        etiqueta: unMes ? `Semana ${n + 1} (${a}–${b} ${MESES[d.getMonth()]})` : `S${n + 1} ${nombre}`,
        corta: unMes ? `Sem ${n + 1}` : `S${n + 1} ${MESES[d.getMonth()]}`,
        detalle: `Semana ${n + 1} · ${a}–${b} ${MESES[d.getMonth()]} ${d.getFullYear()}`,
      });
    });
  }

  const clave = porDia
    ? (valor) => diaTexto(valor)
    : porSemana
    ? (valor) => {
        const dia = diaTexto(valor);
        if (!dia) return null;
        return `${dia.slice(0, 7)}-S${Math.min(4, Math.ceil(Number(dia.slice(8, 10)) / 7))}`;
      }
    : claveMes;

  const nMeses = /^m\d+$/.test(String(periodo)) ? Number(periodo.slice(1)) : null;
  const label =
    nMeses === 1
      ? "Este mes"
      : nMeses
        ? `Últimos ${nMeses} meses`
        : PERIODOS.find((p) => p.value === periodo)?.label ?? "Todo";
  const detalle = desde
    ? `${label} (${desde.getDate()} ${MESES[desde.getMonth()]} ${desde.getFullYear()} – ${hasta.getDate()} ${MESES[hasta.getMonth()]} ${hasta.getFullYear()})`
    : "Todo el historial";

  return {
    desde: desde ? aFechaTexto(desde) : null,
    hasta: hasta ? aFechaTexto(hasta) : null,
    etiqueta: detalle,
    meses,
    porSemana,
    porDia,
    clave,
    unidad: porDia ? "día" : porSemana ? "semana" : "mes",
  };
}

// ¿Una fecha (timestamp o YYYY-MM-DD) cae dentro del rango?
export function dentro(valor, { desde, hasta }) {
  if (!desde && !hasta) return true;
  if (!valor) return false;
  const dia = String(valor).length > 10 ? aFechaTexto(new Date(valor)) : String(valor).slice(0, 10);
  return (!desde || dia >= desde) && (!hasta || dia <= hasta);
}

// Timestamp o "YYYY-MM-DD" → "YYYY-MM-DD" (día local).
function diaTexto(valor) {
  if (!valor) return null;
  return String(valor).length > 10 ? aFechaTexto(new Date(valor)) : String(valor).slice(0, 10);
}

export function claveMes(valor) {
  const dia = diaTexto(valor);
  return dia ? dia.slice(0, 7) : null;
}

/*
 * Los calendarios del backend aceptan máximo 63 días por consulta:
 * se piden en tramos. Sin límite («Todo») se usan los últimos
 * 12 meses y los 2 siguientes.
 */
export async function calendarioPorTramos(consulta, { desde, hasta }) {
  const hoy = deFechaTexto(hoyMexico());
  const ini = desde ?? aFechaTexto(new Date(hoy.getFullYear(), hoy.getMonth() - 11, 1));
  const fin = hasta ?? aFechaTexto(new Date(hoy.getFullYear(), hoy.getMonth() + 3, 0));

  const tramos = [];
  for (let d = deFechaTexto(ini); aFechaTexto(d) <= fin; ) {
    const f = new Date(d);
    f.setDate(f.getDate() + DIAS_MAX_CALENDARIO - 1);
    const finTramo = aFechaTexto(f) < fin ? aFechaTexto(f) : fin;
    tramos.push([aFechaTexto(d), finTramo]);
    d = new Date(f);
    d.setDate(d.getDate() + 1);
  }

  const resultados = await Promise.all(tramos.map(([a, b]) => consulta(a, b).catch(() => [])));
  const vistos = new Set();
  return resultados.flat().filter((v) => {
    const k = String(v.asignacion_id ?? `${v.meliponario_id}-${v.fecha_programada}`);
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}
