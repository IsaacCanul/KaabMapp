import React, { useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Svg, { Circle, Line, Path, Polygon, Rect, Text as SvgText } from "react-native-svg";

/*
 * Gráficas del dashboard (react-native-svg).
 * - Tiempo: columnas, línea o área.
 * - Categorías: barras horizontales o barra segmentada al 100 %.
 * Colores validados para daltonismo. Cada marca lleva su número o
 * una leyenda con cantidades; al tocar una marca se muestra su valor.
 */

export const COLORES = {
  principal: "#1E8F5A",
  secundario: "#D99A00",
  categorias: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#6a4ce2"],
};
const TINTA = "#15261F";
const SUAVE = "#5B6560";
const REJILLA = "#E6E1D5";

/* ---------- Evolución en el tiempo ---------- */

export const TIPOS_TIEMPO = [
  ["columnas", "Columnas", "bar-chart-outline"],
  ["linea", "Línea", "trending-up-outline"],
  ["area", "Área", "analytics-outline"],
  ["escalon", "Escalones", "stats-chart-outline"],
  ["puntos", "Puntos", "ellipsis-horizontal-circle-outline"],
  ["acumulado", "Acumulado", "trending-up"],
];

export function GraficaTiempo({ tramos, valores: base0, tipo = "columnas", color = COLORES.principal }) {
  // «Acumulado»: suma corrida a lo largo del periodo.
  let corrida = 0;
  const valores = tipo === "acumulado" ? base0.map((v) => (corrida += v)) : base0;
  const [ancho, setAncho] = useState(0);
  const [sel, setSel] = useState(null);
  const n = tramos.length;
  const max = Math.max(1, ...valores);
  const scroll = useRef(null);
  // Hasta ~25 tramos caben sin desplazar; con más, se abre al final (lo más reciente).
  const MIN_TRAMO = 13;
  const IZQ = 26, ARRIBA = 18, ALTO = 150, ABAJO = 34;
  const total = Math.max(ancho, IZQ + n * MIN_TRAMO + 8);
  const paso = (total - IZQ - 8) / n;
  const base = ARRIBA + ALTO;
  const y = (v) => base - (v / max) * ALTO;
  const cx = (i) => IZQ + paso * i + paso / 2;
  const cadaN = Math.max(1, Math.ceil(n / Math.max(1, Math.floor((total - IZQ) / 56))));
  const tocar = (i) => setSel((s) => (s === i ? null : i));

  const ticks = [0, 0.5, 1].map((f) => Math.round(max * f)).filter((v, i, a) => a.indexOf(v) === i);

  let marcas = null;
  if (tipo === "columnas") {
    const w = Math.max(5, Math.min(26, paso * 0.62));
    marcas = valores.map((v, i) => {
      const h = (v / max) * ALTO;
      const x = cx(i) - w / 2;
      const r = Math.min(4, h, w / 2);
      return (
        <React.Fragment key={i}>
          {h > 0 && (
            <Path
              d={`M${x},${base} v${-(h - r)} q0,${-r} ${r},${-r} h${w - 2 * r} q${r},0 ${r},${r} v${h - r} z`}
              fill={color}
              opacity={sel === null || sel === i ? 1 : 0.45}
            />
          )}
          {v > 0 && (n <= 14 || sel === i || v === max) && (
            <SvgText fontFamily="Arial" x={cx(i)} y={y(v) - 5} fontSize="10" fontWeight="700" fill={TINTA} textAnchor="middle">{v}</SvgText>
          )}
          <Rect x={cx(i) - paso / 2} y={ARRIBA - 10} width={paso} height={ALTO + 10} fill="transparent" onPress={() => tocar(i)} />
        </React.Fragment>
      );
    });
  } else if (tipo === "puntos") {
    // Paleta: tallo fino desde la base y punto con el valor.
    marcas = valores.map((v, i) => (
      <React.Fragment key={i}>
        {v > 0 && <Line x1={cx(i)} x2={cx(i)} y1={base} y2={y(v)} stroke={color} strokeWidth={2} opacity={0.5} />}
        <Circle cx={cx(i)} cy={y(v)} r={sel === i ? 7 : v > 0 ? 5 : 2.5} fill={v > 0 ? color : REJILLA} stroke="white" strokeWidth={2} />
        {v > 0 && (n <= 14 || sel === i || v === max) && (
          <SvgText fontFamily="Arial" x={cx(i)} y={y(v) - 9} fontSize="10" fontWeight="700" fill={TINTA} textAnchor="middle">{v}</SvgText>
        )}
        <Rect x={cx(i) - paso / 2} y={ARRIBA - 10} width={paso} height={ALTO + 10} fill="transparent" onPress={() => tocar(i)} />
      </React.Fragment>
    ));
  } else if (tipo === "escalon") {
    // Escalones: cada tramo es un tramo plano a su altura.
    const d = valores
      .map((v, i) => `${i === 0 ? "M" : "L"}${cx(i) - paso / 2},${y(v)} H${cx(i) + paso / 2}`)
      .join(" ");
    marcas = (
      <>
        <Path d={`${d} V${base} H${cx(0) - paso / 2} Z`} fill={color} opacity={0.12} />
        <Path d={d} stroke={color} strokeWidth={2} fill="none" />
        {valores.map((v, i) => (
          <React.Fragment key={i}>
            {(sel === i || (n <= 14 && v > 0)) && (
              <SvgText fontFamily="Arial" x={cx(i)} y={y(v) - 5} fontSize="10" fontWeight="700" fill={TINTA} textAnchor="middle">{v}</SvgText>
            )}
            <Rect x={cx(i) - paso / 2} y={ARRIBA - 10} width={paso} height={ALTO + 10} fill="transparent" onPress={() => tocar(i)} />
          </React.Fragment>
        ))}
      </>
    );
  } else {
    const pts = valores.map((v, i) => [cx(i), y(v)]);
    const linea = pts.map((p) => p.join(",")).join(" ");
    marcas = (
      <>
        {(tipo === "area" || tipo === "acumulado") && (
          <Polygon points={`${cx(0)},${base} ${linea} ${cx(n - 1)},${base}`} fill={color} opacity={0.18} />
        )}
        <Path d={`M${pts.map((p) => p.join(",")).join(" L")}`} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p, i) => (
          <React.Fragment key={i}>
            <Circle cx={p[0]} cy={p[1]} r={sel === i ? 6 : n > 14 ? 2.5 : 4} fill={color} stroke="white" strokeWidth={n > 14 && sel !== i ? 1 : 2} />
            <Rect x={p[0] - paso / 2} y={ARRIBA - 10} width={paso} height={ALTO + 10} fill="transparent" onPress={() => tocar(i)} />
          </React.Fragment>
        ))}
        {n > 0 && (
          <SvgText fontFamily="Arial" x={Math.min(pts[n - 1][0], total - 10)} y={pts[n - 1][1] - 9} fontSize="10" fontWeight="700" fill={TINTA} textAnchor="end">
            {valores[n - 1]}
          </SvgText>
        )}
      </>
    );
  }

  return (
    <View onLayout={(e) => setAncho(e.nativeEvent.layout.width)}>
      <Text style={s.tooltip}>
        {sel !== null
          ? `${tramos[sel].detalle ?? tramos[sel].etiqueta}: ${valores[sel]}`
          : "Toca una barra o un punto para ver su valor."}
      </Text>
      {ancho > 0 && (
        <ScrollView
          ref={scroll}
          horizontal
          showsHorizontalScrollIndicator={total > ancho}
          scrollEnabled={total > ancho}
          onContentSizeChange={() => total > ancho && scroll.current?.scrollToEnd({ animated: false })}
        >
          <Svg width={total} height={base + ABAJO}>
            {ticks.map((v) => (
              <React.Fragment key={v}>
                <Line x1={IZQ} x2={total - 4} y1={y(v)} y2={y(v)} stroke={REJILLA} strokeWidth={1} />
                <SvgText fontFamily="Arial" x={IZQ - 5} y={y(v) + 3} fontSize="9" fill={SUAVE} textAnchor="end">{v}</SvgText>
              </React.Fragment>
            ))}
            {marcas}
            {tramos.map((t, i) =>
              i % cadaN === 0 ? (
                <SvgText fontFamily="Arial" key={t.clave} x={cx(i)} y={base + 14} fontSize="9" fill={SUAVE} textAnchor="middle">
                  {t.corta ?? t.etiqueta}
                </SvgText>
              ) : null
            )}
          </Svg>
        </ScrollView>
      )}
    </View>
  );
}

/* ---------- Barras horizontales (apiladas si hay dos series) ---------- */

export function GraficaBarras({ partes, series }) {
  const [sel, setSel] = useState(null);
  const lista = partes.slice(0, 12);
  const max = Math.max(1, ...lista.map((p) => p.valor));
  const colores = series ? [COLORES.principal, COLORES.secundario] : [COLORES.principal];

  return (
    <View>
      {series && (
        <View style={s.leyenda}>
          {series.map((nombre, i) => (
            <View key={nombre} style={s.leyendaItem}>
              <View style={[s.punto, { backgroundColor: colores[i] }]} />
              <Text style={s.leyendaText}>{nombre}</Text>
            </View>
          ))}
        </View>
      )}
      {lista.map((p, i) => {
        const valores = p.valores ?? [p.valor];
        return (
          <TouchableOpacity key={`${i}-${p.etiqueta}`} style={s.barraFila} onPress={() => setSel(sel === i ? null : i)} activeOpacity={0.7}>
            <Text style={s.barraEtiqueta} numberOfLines={1}>{p.etiqueta}</Text>
            <View style={s.barraPista}>
              <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", width: `${(p.valor / max) * 100}%`, gap: 2 }}>
                {valores.map((v, k) =>
                  v > 0 ? (
                    <View
                      key={k}
                      style={{
                        flex: v,
                        height: 14,
                        backgroundColor: colores[k],
                        borderTopRightRadius: k === valores.length - 1 || !valores.slice(k + 1).some((x) => x > 0) ? 4 : 0,
                        borderBottomRightRadius: k === valores.length - 1 || !valores.slice(k + 1).some((x) => x > 0) ? 4 : 0,
                      }}
                    />
                  ) : null
                )}
              </View>
              </View>
              <Text style={s.barraValor}>{p.valor}</Text>
            </View>
            {sel === i && series && (
              <Text style={s.desglose}>{series.map((nombre, k) => `${nombre}: ${valores[k]}`).join(" · ")}</Text>
            )}
          </TouchableOpacity>
        );
      })}
      {partes.length > 12 && <Text style={s.mas}>Y {partes.length - 12} más.</Text>}
    </View>
  );
}

/* ---------- Columnas por categoría ---------- */

export function GraficaColumnas({ partes, series }) {
  const [ancho, setAncho] = useState(0);
  const [sel, setSel] = useState(null);
  const lista = partes.slice(0, 12);
  const max = Math.max(1, ...lista.map((p) => p.valor));
  const colores = series ? [COLORES.principal, COLORES.secundario] : [COLORES.principal];
  const ALTO = 140, ARRIBA = 18, ABAJO = 22;
  const base = ARRIBA + ALTO;
  const paso = ancho / Math.max(1, lista.length);
  const w = Math.max(8, Math.min(34, paso * 0.6));

  return (
    <View onLayout={(e) => setAncho(e.nativeEvent.layout.width)}>
      <Text style={s.tooltip}>
        {sel !== null
          ? `${lista[sel].etiqueta}: ${lista[sel].valor}${
              series ? ` (${series.map((n, k) => `${n}: ${lista[sel].valores[k]}`).join(", ")})` : ""
            }`
          : "Toca una columna para ver su valor."}
      </Text>
      {ancho > 0 && (
        <Svg width={ancho} height={base + ABAJO}>
          <Line x1={0} x2={ancho} y1={base} y2={base} stroke={REJILLA} />
          {lista.map((p, i) => {
            const x = paso * i + (paso - w) / 2;
            let yAcum = base;
            const valores = p.valores ?? [p.valor];
            return (
              <React.Fragment key={`${i}-${p.etiqueta}`}>
                {valores.map((v, k) => {
                  const h = (v / max) * ALTO;
                  if (h <= 0) return null;
                  yAcum -= h;
                  return <Rect key={k} x={x} y={yAcum} width={w} height={Math.max(1, h - (k < valores.length - 1 ? 1 : 0))} fill={colores[k]} rx={k === valores.length - 1 ? 3 : 0} opacity={sel === null || sel === i ? 1 : 0.45} />;
                })}
                <SvgText fontFamily="Arial" x={x + w / 2} y={base - (p.valor / max) * ALTO - 5} fontSize="10" fontWeight="700" fill={TINTA} textAnchor="middle">{p.valor}</SvgText>
                <SvgText fontFamily="Arial" x={x + w / 2} y={base + 14} fontSize="9" fill={SUAVE} textAnchor="middle">
                  {String(p.etiqueta).length > 12 ? `${String(p.etiqueta).slice(0, 11)}…` : p.etiqueta}
                </SvgText>
                <Rect x={paso * i} y={ARRIBA - 10} width={paso} height={ALTO + 30} fill="transparent" onPress={() => setSel(sel === i ? null : i)} />
              </React.Fragment>
            );
          })}
        </Svg>
      )}
      {partes.length > 12 && <Text style={s.mas}>Y {partes.length - 12} más.</Text>}
    </View>
  );
}

/* ---------- Medidores: cada parte contra el total ---------- */

export function GraficaMedidores({ partes }) {
  const total = partes.reduce((t, p) => t + p.valor, 0) || 1;
  return (
    <View>
      {partes.slice(0, 12).map((p, i) => {
        const pct = Math.round((p.valor / total) * 100);
        return (
          <View key={`${i}-${p.etiqueta}`} style={s.medFila}>
            <View style={s.medCabeza}>
              <Text style={s.medEtiqueta} numberOfLines={1}>{p.etiqueta}</Text>
              <Text style={s.medValor}>{pct}% · {p.valor}</Text>
            </View>
            <View style={s.medPista}>
              <View style={[s.medRelleno, { width: `${pct}%` }]} />
            </View>
          </View>
        );
      })}
      <Text style={s.mas}>Total: {total}</Text>
    </View>
  );
}

/* ---------- Tabla ---------- */

export function GraficaTabla({ partes, series }) {
  const total = partes.reduce((t, p) => t + p.valor, 0) || 1;
  return (
    <View>
      <View style={[s.tablaFila, s.tablaCabeza]}>
        <Text style={[s.tablaCelda, { flex: 2 }]}>Categoría</Text>
        {series ? series.map((n) => <Text key={n} style={[s.tablaCelda, s.tablaNum]}>{n}</Text>) : null}
        <Text style={[s.tablaCelda, s.tablaNum]}>Total</Text>
        <Text style={[s.tablaCelda, s.tablaNum]}>%</Text>
      </View>
      {partes.map((p, i) => (
        <View key={`${i}-${p.etiqueta}`} style={[s.tablaFila, i % 2 === 1 && { backgroundColor: "#FAF8F2" }]}>
          <Text style={[s.tablaTexto, { flex: 2 }]} numberOfLines={2}>{p.etiqueta}</Text>
          {series ? (p.valores ?? []).map((v, k) => <Text key={k} style={[s.tablaTexto, s.tablaNum]}>{v}</Text>) : null}
          <Text style={[s.tablaTexto, s.tablaNum, { fontWeight: "800" }]}>{p.valor}</Text>
          <Text style={[s.tablaTexto, s.tablaNum]}>{Math.round((p.valor / total) * 100)}%</Text>
        </View>
      ))}
    </View>
  );
}

/* ---------- Barra segmentada al 100 % ---------- */

export function GraficaSegmentada({ partes }) {
  const datos = partes.filter((p) => p.valor > 0).slice(0, 6);
  const resto = partes.filter((p) => p.valor > 0).slice(6);
  if (resto.length) datos.push({ etiqueta: `Otros (${resto.length})`, valor: resto.reduce((t, p) => t + p.valor, 0) });
  const total = datos.reduce((t, p) => t + p.valor, 0);

  return (
    <View>
      <View style={s.segBarra}>
        {datos.map((p, i) => (
          <View
            key={`${i}-${p.etiqueta}`}
            style={{ flex: p.valor, backgroundColor: COLORES.categorias[i % 6], alignItems: "center", justifyContent: "center" }}
          >
            {p.valor / total > 0.12 && <Text style={s.segPct}>{Math.round((p.valor / total) * 100)}%</Text>}
          </View>
        ))}
      </View>
      {datos.map((p, i) => (
        <View key={`${i}-${p.etiqueta}`} style={s.segFila}>
          <View style={[s.punto, { backgroundColor: COLORES.categorias[i % 6] }]} />
          <Text style={s.segEtiqueta} numberOfLines={1}>{p.etiqueta}</Text>
          <Text style={s.segValor}>
            {p.valor} · {Math.round((p.valor / total) * 100)}%
          </Text>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  tooltip: { color: SUAVE, fontSize: 12, marginBottom: 6, minHeight: 16 },
  leyenda: { flexDirection: "row", gap: 14, marginBottom: 8, flexWrap: "wrap" },
  leyendaItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  leyendaText: { color: TINTA, fontSize: 12 },
  punto: { width: 10, height: 10, borderRadius: 3 },
  barraFila: { paddingVertical: 5 },
  barraEtiqueta: { color: TINTA, fontSize: 12, marginBottom: 3 },
  barraPista: { flexDirection: "row", alignItems: "center", gap: 6 },
  barraValor: { color: TINTA, fontSize: 12, fontWeight: "800", minWidth: 24 },
  desglose: { color: SUAVE, fontSize: 11, marginTop: 3 },
  mas: { color: SUAVE, fontSize: 11, marginTop: 4 },
  segBarra: { flexDirection: "row", height: 28, borderRadius: 8, overflow: "hidden", gap: 2, marginBottom: 10 },
  segPct: { color: "white", fontSize: 11, fontWeight: "900" },
  segFila: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
  segEtiqueta: { flex: 1, color: TINTA, fontSize: 13 },
  segValor: { color: TINTA, fontSize: 13, fontWeight: "800" },
  medFila: { paddingVertical: 6 },
  medCabeza: { flexDirection: "row", justifyContent: "space-between", gap: 8, marginBottom: 4 },
  medEtiqueta: { flex: 1, color: TINTA, fontSize: 13 },
  medValor: { color: TINTA, fontSize: 13, fontWeight: "800" },
  medPista: { height: 10, borderRadius: 5, backgroundColor: "#EEEAE0", overflow: "hidden" },
  medRelleno: { height: 10, borderRadius: 5, backgroundColor: COLORES.principal },
  tablaFila: { flexDirection: "row", alignItems: "center", paddingVertical: 7, paddingHorizontal: 6, gap: 6 },
  tablaCabeza: { backgroundColor: "#E7F0E8", borderRadius: 8 },
  tablaCelda: { color: "#06492E", fontSize: 11, fontWeight: "900", textTransform: "uppercase" },
  tablaTexto: { color: TINTA, fontSize: 13 },
  tablaNum: { flex: 1, textAlign: "right" },
});
