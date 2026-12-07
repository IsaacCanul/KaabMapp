/*
 * GRÁFICAS SVG PARA LOS REPORTES EN PDF
 *
 * - barras: comparar y ordenar categorías (horizontal; nombres largos).
 * - segmentada: cómo se reparte un total (barra al 100 %).
 * - columnas: cantidades por mes (evolución en el periodo).
 * - linea: acumulado en el tiempo (un solo eje).
 *
 * Colores validados para daltonismo. Como algunos no alcanzan 3:1
 * de contraste, cada marca lleva su número escrito o una leyenda
 * con cantidades, y los datos completos están en las tablas.
 */

export const COLORES = {
  cajas: "#1E8F5A",
  hobones: "#D99A00",
  unica: "#1E8F5A",
  // Orden fijo de las categorías (nunca se ciclan).
  categorias: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#6a4ce2"],
};

const TINTA = "#15261F";
const TINTA_SUAVE = "#5B6560";
const REJILLA = "#E6E1D5";
const ANCHO = 680;
const MAX_FILAS = 12;
const FUENTE = "-apple-system, Segoe UI, Roboto, Arial, sans-serif";

export const esc = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const recortar = (t, max = 30) => {
  const s = String(t ?? "");
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

const suma = (vals) => vals.reduce((t, v) => t + (Number(v) || 0), 0);

function marco(titulo, nota, alto, contenido) {
  return `<div class="grafica">
    <div class="g-titulo">${esc(titulo)}</div>
    ${nota ? `<div class="g-nota">${esc(nota)}</div>` : ""}
    <svg viewBox="0 0 ${ANCHO} ${alto}" width="100%" role="img" aria-label="${esc(titulo)}" font-family="${FUENTE}">${contenido}</svg>
  </div>`;
}

// Rectángulo con el extremo de datos redondeado (4 px) y la base recta.
function barraH(x, y, w, h, color, redondear) {
  if (w <= 0) return "";
  const r = redondear ? Math.min(4, w, h / 2) : 0;
  return `<path d="M${x},${y} h${w - r} q${r},0 ${r},${r} v${h - 2 * r} q0,${r} ${-r},${r} h${-(w - r)} z" fill="${color}"/>`;
}

function barraV(x, base, w, h, color) {
  if (h <= 0) return "";
  const r = Math.min(4, h, w / 2);
  return `<path d="M${x},${base} v${-(h - r)} q0,${-r} ${r},${-r} h${w - 2 * r} q${r},0 ${r},${r} v${h - r} z" fill="${color}"/>`;
}

function leyenda(series, y = 4, x0 = 0, conValores = null) {
  let x = x0;
  return series
    .map((s, i) => {
      const texto = conValores ? `${s.nombre}: ${conValores[i]}` : s.nombre;
      const pieza = `<rect x="${x}" y="${y}" width="10" height="10" rx="2" fill="${s.color}"/><text x="${x + 15}" y="${y + 9}" font-size="10.5" fill="${TINTA}">${esc(texto)}</text>`;
      x += 26 + texto.length * 5.8;
      return pieza;
    })
    .join("");
}

/* ---------- 1. Barras horizontales (apiladas si hay varias series) ---------- */

export function barras({ titulo, nota, filas, series, mostrarCeros = false }) {
  let datos = filas.filter((f) => mostrarCeros || f.valores.some((v) => v > 0));
  if (!datos.length) return "";

  if (datos.length > MAX_FILAS) {
    const resto = datos.slice(MAX_FILAS - 1);
    datos = [
      ...datos.slice(0, MAX_FILAS - 1),
      { etiqueta: `Otros (${resto.length})`, valores: series.map((_, i) => suma(resto.map((f) => f.valores[i]))) },
    ];
  }

  const ETIQ = 210, VALOR = 44, FILA = 24, ALTO_B = 13, GAP = 2;
  const area = ANCHO - ETIQ - VALOR;
  const max = Math.max(1, ...datos.map((f) => suma(f.valores)));
  const top = series.length > 1 ? 22 : 0;
  const alto = top + datos.length * FILA + 6;

  const cuerpo = datos
    .map((f, i) => {
      const yb = top + i * FILA + (FILA - ALTO_B) / 2;
      const total = suma(f.valores);
      const ultimo = f.valores.reduce((u, v, k) => (v > 0 ? k : u), -1);
      let x = ETIQ;
      const segs = f.valores
        .map((v, k) => {
          if (v <= 0) return "";
          const w = Math.max(2, (v / max) * area - (k < ultimo ? GAP : 0));
          const seg = barraH(x, yb, w, ALTO_B, series[k].color, k === ultimo);
          x += w + (k < ultimo ? GAP : 0);
          return seg;
        })
        .join("");
      const desglose = series.length > 1 ? ` (${series.map((s, k) => `${s.nombre}: ${f.valores[k]}`).join(", ")})` : "";
      return `<g><title>${esc(`${f.etiqueta}: ${total}${desglose}`)}</title>
        <text x="${ETIQ - 8}" y="${yb + ALTO_B - 2}" font-size="10.5" text-anchor="end" fill="${TINTA}">${esc(recortar(f.etiqueta))}</text>
        ${segs}
        <text x="${(total > 0 ? x : ETIQ) + 6}" y="${yb + ALTO_B - 2}" font-size="10.5" font-weight="700" fill="${TINTA}">${total}</text></g>`;
    })
    .join("");

  const base = `<line x1="${ETIQ}" y1="${top}" x2="${ETIQ}" y2="${alto - 4}" stroke="#D9D4C7"/>`;
  return marco(titulo, nota, alto, (series.length > 1 ? leyenda(series, 4, ETIQ) : "") + base + cuerpo);
}

/* ---------- 2. Barra segmentada al 100 % (partes de un total) ---------- */

export function segmentada({ titulo, nota, partes }) {
  const datos = partes.filter((p) => p.valor > 0);
  const total = suma(datos.map((p) => p.valor));
  if (!total) return "";

  const ALTO_B = 26, GAP = 2;
  const usable = ANCHO - GAP * (datos.length - 1);
  let x = 0;
  const segs = datos
    .map((p, i) => {
      const w = Math.max(3, (p.valor / total) * usable);
      const color = p.color ?? COLORES.categorias[i % COLORES.categorias.length];
      const pct = Math.round((p.valor / total) * 100);
      const r = i === 0 || i === datos.length - 1 ? 4 : 0;
      const seg = `<g><title>${esc(`${p.etiqueta}: ${p.valor} (${pct} %)`)}</title><rect x="${x}" y="0" width="${w}" height="${ALTO_B}" rx="${r}" fill="${color}"/>${
        w > 34 ? `<text x="${x + w / 2}" y="17" font-size="10.5" font-weight="700" text-anchor="middle" fill="#FFFFFF">${pct}%</text>` : ""
      }</g>`;
      x += w + GAP;
      return { seg, color, pct };
    });

  // Leyenda en filas: nombre, cantidad y porcentaje (identidad sin depender del color).
  const porFila = 2;
  const filasLeyenda = Math.ceil(datos.length / porFila);
  const ley = datos
    .map((p, i) => {
      const cx = (i % porFila) * (ANCHO / porFila);
      const cy = ALTO_B + 14 + Math.floor(i / porFila) * 18;
      return `<rect x="${cx}" y="${cy}" width="10" height="10" rx="2" fill="${segs[i].color}"/><text x="${cx + 15}" y="${cy + 9}" font-size="10.5" fill="${TINTA}">${esc(recortar(p.etiqueta, 34))}: <tspan font-weight="700">${p.valor}</tspan> (${segs[i].pct} %)</text>`;
    })
    .join("");

  const alto = ALTO_B + 14 + filasLeyenda * 18 + 2;
  return marco(titulo, nota ?? `Total: ${total}`, alto, segs.map((s) => s.seg).join("") + ley);
}

/* ---------- 3. Columnas por mes ---------- */

export function columnas({ titulo, nota, meses, valores, color = COLORES.unica }) {
  if (!meses.length || !suma(valores)) return "";
  const IZQ = 30, ABAJO = 22, ARRIBA = 16, ALTO_AREA = 130;
  const ancho = ANCHO - IZQ;
  const paso = ancho / meses.length;
  const w = Math.min(34, paso * 0.6);
  const max = Math.max(1, ...valores);
  const base = ARRIBA + ALTO_AREA;
  const cada = Math.max(1, Math.ceil(meses.length / 12));
  const texto = (m) => (meses.length > 12 ? m.corta ?? m.etiqueta : m.etiqueta);

  const cols = meses
    .map((m, i) => {
      const v = valores[i] || 0;
      const h = (v / max) * ALTO_AREA;
      const x = IZQ + i * paso + (paso - w) / 2;
      return `<g><title>${esc(`${m.etiqueta}: ${v}`)}</title>${barraV(x, base, w, h, color)}${
        v > 0 ? `<text x="${x + w / 2}" y="${base - h - 4}" font-size="10" font-weight="700" text-anchor="middle" fill="${TINTA}">${v}</text>` : ""
      }${i % cada === 0 ? `<text x="${x + w / 2}" y="${base + 14}" font-size="9.5" text-anchor="middle" fill="${TINTA_SUAVE}">${esc(texto(m))}</text>` : ""}</g>`;
    })
    .join("");

  const eje = `<line x1="${IZQ}" y1="${base}" x2="${ANCHO}" y2="${base}" stroke="#D9D4C7"/>`;
  return marco(titulo, nota, base + ABAJO, eje + cols);
}

/* ---------- 4. Línea de acumulado ---------- */

export function linea({ titulo, nota, meses, valores, color = COLORES.categorias[0], area = false }) {
  if (meses.length < 2 || !suma(valores)) return "";
  const IZQ = 34, DER = 20, ABAJO = 22, ARRIBA = 16, ALTO_AREA = 120;
  const ancho = ANCHO - IZQ - DER;
  const max = Math.max(1, ...valores);
  const base = ARRIBA + ALTO_AREA;
  const pts = valores.map((v, i) => [IZQ + (i / (meses.length - 1)) * ancho, base - (v / max) * ALTO_AREA]);

  const rejilla = [0, 0.5, 1]
    .map((f) => {
      const y = base - f * ALTO_AREA;
      return `<line x1="${IZQ}" y1="${y}" x2="${ANCHO - DER}" y2="${y}" stroke="${REJILLA}" stroke-width="1"/><text x="${IZQ - 6}" y="${y + 3}" font-size="9.5" text-anchor="end" fill="${TINTA_SUAVE}">${Math.round(max * f)}</text>`;
    })
    .join("");

  const relleno = area
    ? `<polygon points="${pts[0][0]},${base} ${pts.map((p) => p.join(",")).join(" ")} ${pts[pts.length - 1][0]},${base}" fill="${color}" opacity="0.18"/>`
    : "";
  const trazo = `${relleno}<polyline points="${pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  const ultimo = pts[pts.length - 1];
  const puntos = pts
    .map((p, i) => `<g><title>${esc(`${meses[i].etiqueta}: ${valores[i]}`)}</title><circle cx="${p[0]}" cy="${p[1]}" r="${meses.length > 14 ? 2.5 : 4}" fill="${color}" stroke="#FFFFFF" stroke-width="${meses.length > 14 ? 1 : 2}"/></g>`)
    .join("");
  const etiquetas = meses
    .map((m, i) => (i % Math.max(1, Math.ceil(meses.length / 12)) === 0 ? `<text x="${pts[i][0]}" y="${base + 14}" font-size="9.5" text-anchor="middle" fill="${TINTA_SUAVE}">${esc(meses.length > 12 ? m.corta ?? m.etiqueta : m.etiqueta)}</text>` : ""))
    .join("");
  const final = `<text x="${Math.min(ultimo[0], ANCHO - DER - 4)}" y="${ultimo[1] - 9}" font-size="10.5" font-weight="700" text-anchor="end" fill="${TINTA}">${valores[valores.length - 1]}</text>`;

  return marco(titulo, nota, base + ABAJO, rejilla + trazo + puntos + etiquetas + final);
}

/* ---------- 5. Escalones y puntos (tiempo) ---------- */

function ejeTiempo(meses, max, IZQ, base, ALTO_AREA, cx) {
  const rejilla = [0, 0.5, 1]
    .map((f) => {
      const y = base - f * ALTO_AREA;
      return `<line x1="${IZQ}" y1="${y}" x2="${ANCHO - 8}" y2="${y}" stroke="${REJILLA}" stroke-width="1"/><text x="${IZQ - 6}" y="${y + 3}" font-size="9.5" text-anchor="end" fill="${TINTA_SUAVE}">${Math.round(max * f)}</text>`;
    })
    .join("");
  const cada = Math.max(1, Math.ceil(meses.length / 12));
  const etiquetas = meses
    .map((m, i) => (i % cada === 0 ? `<text x="${cx(i)}" y="${base + 14}" font-size="9.5" text-anchor="middle" fill="${TINTA_SUAVE}">${esc(meses.length > 12 ? m.corta ?? m.etiqueta : m.etiqueta)}</text>` : ""))
    .join("");
  return rejilla + etiquetas;
}

export function escalones({ titulo, nota, meses, valores, color = COLORES.unica }) {
  if (!meses.length || !suma(valores)) return "";
  const IZQ = 34, ABAJO = 22, ARRIBA = 16, ALTO_AREA = 120;
  const paso = (ANCHO - IZQ - 8) / meses.length;
  const max = Math.max(1, ...valores);
  const base = ARRIBA + ALTO_AREA;
  const y = (v) => base - (v / max) * ALTO_AREA;
  const cx = (i) => IZQ + paso * i + paso / 2;
  const d = valores.map((v, i) => `${i === 0 ? "M" : "L"}${cx(i) - paso / 2},${y(v)} H${cx(i) + paso / 2}`).join(" ");
  const textos = valores
    .map((v, i) => (v > 0 && (meses.length <= 14 || v === max) ? `<text x="${cx(i)}" y="${y(v) - 5}" font-size="10" font-weight="700" text-anchor="middle" fill="${TINTA}">${v}</text>` : ""))
    .join("");
  return marco(titulo, nota, base + ABAJO, `${ejeTiempo(meses, max, IZQ, base, ALTO_AREA, cx)}<path d="${d} V${base} H${cx(0) - paso / 2} Z" fill="${color}" opacity="0.12"/><path d="${d}" fill="none" stroke="${color}" stroke-width="2"/>${textos}`);
}

export function puntos({ titulo, nota, meses, valores, color = COLORES.unica }) {
  if (!meses.length || !suma(valores)) return "";
  const IZQ = 34, ABAJO = 22, ARRIBA = 18, ALTO_AREA = 120;
  const paso = (ANCHO - IZQ - 8) / meses.length;
  const max = Math.max(1, ...valores);
  const base = ARRIBA + ALTO_AREA;
  const y = (v) => base - (v / max) * ALTO_AREA;
  const cx = (i) => IZQ + paso * i + paso / 2;
  const marcas = valores
    .map((v, i) =>
      v > 0
        ? `<g><title>${esc(`${meses[i].etiqueta}: ${v}`)}</title><line x1="${cx(i)}" x2="${cx(i)}" y1="${base}" y2="${y(v)}" stroke="${color}" stroke-width="2" opacity="0.5"/><circle cx="${cx(i)}" cy="${y(v)}" r="5" fill="${color}" stroke="#FFFFFF" stroke-width="2"/>${
            meses.length <= 14 || v === max ? `<text x="${cx(i)}" y="${y(v) - 9}" font-size="10" font-weight="700" text-anchor="middle" fill="${TINTA}">${v}</text>` : ""
          }</g>`
        : `<circle cx="${cx(i)}" cy="${base}" r="2" fill="${REJILLA}"/>`
    )
    .join("");
  return marco(titulo, nota, base + ABAJO, ejeTiempo(meses, max, IZQ, base, ALTO_AREA, cx) + marcas);
}

/* ---------- 6. Columnas, medidores y tabla (categorías) ---------- */

export function columnasCategorias({ titulo, nota, partes, series }) {
  const datos = partes.filter((p) => p.valor > 0).slice(0, 12);
  if (!datos.length) return "";
  const colores = series ? [COLORES.cajas, COLORES.hobones] : [COLORES.unica];
  const ALTO_AREA = 130, ARRIBA = series ? 30 : 18, ABAJO = 26;
  const paso = ANCHO / datos.length;
  const w = Math.max(10, Math.min(40, paso * 0.55));
  const max = Math.max(1, ...datos.map((p) => p.valor));
  const base = ARRIBA + ALTO_AREA;
  const cols = datos
    .map((p, i) => {
      const x = paso * i + (paso - w) / 2;
      let yAcum = base;
      const segs = (p.valores ?? [p.valor])
        .map((v, k) => {
          const h = (v / max) * ALTO_AREA;
          if (h <= 0) return "";
          yAcum -= h;
          return `<rect x="${x}" y="${yAcum}" width="${w}" height="${Math.max(1, h - 1)}" fill="${colores[k]}"/>`;
        })
        .join("");
      return `<g><title>${esc(`${p.etiqueta}: ${p.valor}`)}</title>${segs}<text x="${x + w / 2}" y="${yAcum - 5}" font-size="10" font-weight="700" text-anchor="middle" fill="${TINTA}">${p.valor}</text><text x="${x + w / 2}" y="${base + 14}" font-size="9" text-anchor="middle" fill="${TINTA_SUAVE}">${esc(recortar(p.etiqueta, Math.max(8, Math.floor(paso / 6))))}</text></g>`;
    })
    .join("");
  const ley = series ? leyenda(series.map((nombre, i) => ({ nombre, color: colores[i] })), 4, 0) : "";
  return marco(titulo, nota, base + ABAJO, `${ley}<line x1="0" x2="${ANCHO}" y1="${base}" y2="${base}" stroke="#D9D4C7"/>${cols}`);
}

export function medidores({ titulo, nota, partes }) {
  const datos = partes.filter((p) => p.valor > 0).slice(0, 12);
  const total = suma(datos.map((p) => p.valor));
  if (!total) return "";
  const FILA = 30;
  const filas = datos
    .map((p, i) => {
      const y = i * FILA;
      const pct = Math.round((p.valor / total) * 100);
      return `<text x="0" y="${y + 11}" font-size="11" fill="${TINTA}">${esc(recortar(p.etiqueta, 60))}</text><text x="${ANCHO}" y="${y + 11}" font-size="11" font-weight="700" text-anchor="end" fill="${TINTA}">${pct}% · ${p.valor}</text><rect x="0" y="${y + 16}" width="${ANCHO}" height="8" rx="4" fill="#EEEAE0"/><rect x="0" y="${y + 16}" width="${Math.max(4, (pct / 100) * ANCHO)}" height="8" rx="4" fill="${COLORES.unica}"/>`;
    })
    .join("");
  return marco(titulo, nota ?? `Total: ${total}`, datos.length * FILA + 4, filas);
}

export function tablaCategorias({ titulo, nota, partes, series }) {
  if (!partes.length) return "";
  const total = suma(partes.map((p) => p.valor)) || 1;
  const enc = `<tr><th>Categoría</th>${series ? series.map((n) => `<th class="num">${esc(n)}</th>`).join("") : ""}<th class="num">Total</th><th class="num">%</th></tr>`;
  const filas = partes
    .map(
      (p) => `<tr><td>${esc(p.etiqueta)}</td>${series ? (p.valores ?? []).map((v) => `<td class="num">${v}</td>`).join("") : ""}<td class="num"><b>${p.valor}</b></td><td class="num">${Math.round((p.valor / total) * 100)}%</td></tr>`
    )
    .join("");
  return `<div class="grafica"><div class="g-titulo">${esc(titulo)}</div>${nota ? `<div class="g-nota">${esc(nota)}</div>` : ""}<table><thead>${enc}</thead><tbody>${filas}</tbody></table></div>`;
}

/* ---------- Selección por tipo (lo que eligió la persona en el dashboard) ---------- */

export function graficaTiempo({ titulo, nota, meses, valores, tipo }) {
  if (tipo === "acumulado") {
    let c = 0;
    return linea({ titulo: `${titulo} (acumulado)`, nota, meses, valores: valores.map((v) => (c += v)), area: true });
  }
  if (tipo === "linea") return linea({ titulo, nota, meses, valores });
  if (tipo === "area") return linea({ titulo, nota, meses, valores, area: true });
  if (tipo === "escalon") return escalones({ titulo, nota, meses, valores });
  if (tipo === "puntos") return puntos({ titulo, nota, meses, valores });
  return columnas({ titulo, nota, meses, valores });
}

export function graficaCategoria({ titulo, nota, partes, series, tipo }) {
  if (tipo === "segmentada" && !series) return segmentada({ titulo, nota, partes });
  if (tipo === "medidores" && !series) return medidores({ titulo, nota, partes });
  if (tipo === "columnas") return columnasCategorias({ titulo, nota, partes, series });
  if (tipo === "tabla") return tablaCategorias({ titulo, nota, partes, series });
  return barras({
    titulo,
    nota,
    series: series ? series.map((nombre, i) => ({ nombre, color: [COLORES.cajas, COLORES.hobones][i] })) : SERIE_UNICA,
    filas: partes.map((p) => ({ etiqueta: p.etiqueta, valores: p.valores ?? [p.valor] })),
  });
}

/* ---------- Utilidades de datos ---------- */

export const ordenarDesc = (filas) => [...filas].sort((a, b) => suma(b.valores) - suma(a.valores));

export function contarPor(lista, clave) {
  const m = new Map();
  for (const x of lista) {
    const k = clave(x);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].map(([etiqueta, n]) => ({ etiqueta, valores: [n] }));
}

export function partesDe(lista, clave, orden = null) {
  const filas = contarPor(lista, clave);
  const ordenadas = orden
    ? orden.map((e) => filas.find((f) => f.etiqueta === e)).filter(Boolean)
    : ordenarDesc(filas);
  return ordenadas.map((f) => ({ etiqueta: f.etiqueta, valor: f.valores[0] }));
}

export function porMes(lista, fechaDe, meses) {
  const conteo = new Map(meses.map((m) => [m.clave, 0]));
  for (const x of lista) {
    const k = fechaDe(x);
    if (k && conteo.has(k)) conteo.set(k, conteo.get(k) + 1);
  }
  return meses.map((m) => conteo.get(m.clave));
}

export const SERIES_COLONIAS = [
  { nombre: "Cajas tecnificadas", color: COLORES.cajas },
  { nombre: "Hobones", color: COLORES.hobones },
];
export const SERIE_UNICA = [{ nombre: "Total", color: COLORES.unica }];
