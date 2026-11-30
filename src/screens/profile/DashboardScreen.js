import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Platform, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import ModernHeader, { UI } from "../../components/ModernHeader";
import {
  GraficaBarras,
  GraficaColumnas,
  GraficaMedidores,
  GraficaSegmentada,
  GraficaTabla,
  GraficaTiempo,
  TIPOS_TIEMPO,
} from "../../components/Graficas";
import {
  datosReporteCliente,
  datosReporteCoordinador,
  datosReporteTrabajador,
  abrirPdfAndroid,
  generarPdf,
  htmlDesdeDashboard,
  htmlReporteCliente,
  htmlReporteCoordinador,
  htmlReporteTrabajador,
} from "../../services/reportesApi";
import { indicadores } from "../../services/reportes/indicadores";

const ROLES = {
  cliente: { titulo: "Mis meliponarios", datos: datosReporteCliente, html: htmlReporteCliente, archivo: "KaabMap_reporte_meliponarios" },
  trabajador: { titulo: "Actividad de campo", datos: datosReporteTrabajador, html: htmlReporteTrabajador, archivo: "KaabMap_reporte_actividad_campo" },
  coordinador: { titulo: "Coordinación de campo", datos: datosReporteCoordinador, html: htmlReporteCoordinador, archivo: "KaabMap_reporte_coordinacion" },
};

const TIPOS_CATEGORIA = [
  ["barras", "Barras", "reorder-four-outline"],
  ["columnas", "Columnas", "bar-chart-outline"],
  ["segmentada", "Reparto", "pie-chart-outline"],
  ["medidores", "Medidores", "speedometer-outline"],
  ["tabla", "Tabla", "list-outline"],
];
// Con dos series (cajas y hobones) el reparto y los medidores no aplican.
const TIPOS_SERIES = TIPOS_CATEGORIA.filter(([v]) => ["barras", "columnas", "tabla"].includes(v));

// 1 a 12 meses (contando el actual), mes anterior y todo.
const PERIODOS_DASH = [
  ...Array.from({ length: 12 }, (_, i) => [`m${i + 1}`, i === 0 ? "1 mes" : `${i + 1} meses`]),
  ["anterior", "Mes anterior"],
  ["todo", "Todo"],
];

const mesesDe = (periodo) => (/^m\d+$/.test(periodo) ? Number(periodo.slice(1)) : periodo === "anterior" ? 1 : 12);

// Agrupaciones posibles según el largo del periodo.
function agrupaciones(periodo) {
  const n = mesesDe(periodo);
  return [
    ["dia", "Días", "today-outline", periodo !== "todo" && n <= 3],
    ["semana", "Semanas", "calendar-outline", true],
    ["mes", "Meses", "calendar-number-outline", n >= 2],
  ];
}

function Segmento({ opciones, valor, onChange, pequeno }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.segmento}>
      {opciones.map(([v, label, icono, habilitado = true]) => {
        const activo = valor === v;
        return (
          <TouchableOpacity
            key={v}
            style={[st.segBtn, pequeno && st.segBtnPeq, activo && st.segActivo, !habilitado && { opacity: 0.35 }]}
            disabled={!habilitado}
            onPress={() => onChange(v)}
            accessibilityRole="radio"
            accessibilityState={{ checked: activo }}
            accessibilityLabel={label}
          >
            {icono && <Ionicons name={icono} size={pequeno ? 14 : 16} color={activo ? "white" : UI.green} />}
            <Text style={[st.segText, pequeno && { fontSize: 12 }, activo && { color: "white" }]}>{label}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

function Incluir({ activo, onPress }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[st.incluir, activo && st.incluirOn]}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: activo }}
      accessibilityLabel="Incluir en el PDF"
      hitSlop={8}
    >
      <Ionicons name={activo ? "checkbox" : "square-outline"} size={16} color={activo ? UI.action : UI.gray} />
      <Text style={[st.incluirText, activo && { color: UI.action }]}>PDF</Text>
    </TouchableOpacity>
  );
}

const tipoPorDefectoTiempo = (g) => (g.acumulado ? "linea" : "columnas");
const tipoPorDefectoCategoria = (g) => (g.series ? "barras" : "segmentada");

/*
 * Dashboard de reportes: las mismas cifras del PDF, en gráficas
 * interactivas. Se elige periodo, agrupación (semanas o meses) y el
 * tipo de gráfica de cada tarjeta.
 */
export default function DashboardScreen({ navigation, route }) {
  const rol = ROLES[route.params?.rol] ? route.params.rol : "cliente";
  const conf = ROLES[rol];

  const [periodo, setPeriodo] = useState("m6");
  const [agrupar, setAgrupar] = useState("mes");
  const opcionesAgrupar = agrupaciones(periodo);
  // Si la agrupación elegida no aplica al periodo, se usa semanas.
  const granularidad = opcionesAgrupar.find(([v]) => v === agrupar)?.[3] ? agrupar : "semana";

  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [rev, setRev] = useState(0);
  const [tipos, setTipos] = useState({}); // id de tarjeta -> tipo de gráfica
  const [pdf, setPdf] = useState(null); // null | "descargar" | "compartir"
  const [excluidas, setExcluidas] = useState(() => new Set()); // tarjetas fuera del PDF
  const [detalle, setDetalle] = useState(true); // tablas de detalle en el PDF
  const [hecho, setHecho] = useState(null); // resultado de la última exportación
  const esAndroid = Platform.OS === "android";

  useEffect(() => {
    let activo = true;
    setCargando(true);
    setError("");
    conf
      .datos(periodo, granularidad)
      .then((d) => activo && setDatos(d))
      .catch((e) => activo && setError(e?.message ?? "No se pudieron cargar los datos."))
      .finally(() => activo && setCargando(false));
    return () => {
      activo = false;
    };
  }, [rol, periodo, granularidad, rev]);

  const ind = useMemo(() => (datos ? indicadores(rol, datos) : null), [rol, datos]);
  const tipoDe = (id, porDefecto) => tipos[id] ?? porDefecto;
  const cambiarTipo = (id, t) => setTipos((x) => ({ ...x, [id]: t }));

  const incluida = (id) => !excluidas.has(id);
  const alternar = (id) =>
    setExcluidas((x) => {
      const n = new Set(x);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  // Exporta exactamente lo elegido: periodo, agrupación, tarjetas y tipos.
  const exportar = async (modo) => {
    setPdf(modo);
    setError("");
    setHecho(null);
    try {
      const tiposFinales = {};
      for (const g of ind.tiempo) tiposFinales[g.id] = tipoDe(g.id, tipoPorDefectoTiempo(g));
      for (const g of ind.categorias) tiposFinales[g.id] = tipoDe(g.id, tipoPorDefectoCategoria(g));
      const ids = new Set([...ind.tiempo, ...ind.categorias].map((g) => g.id).filter(incluida));
      const html = htmlDesdeDashboard(rol, datos, ind, { tipos: tiposFinales, incluidas: ids, detalle });
      const r = await generarPdf(html, conf.archivo, modo);
      if (r.descargado) {
        setHecho(r);
        abrirPdfAndroid(r.uri).catch((e) => setError(e.message));
      } else if (r.web) {
        setHecho({ web: true });
      }
    } catch (e) {
      setError(e?.message ?? "No se pudo generar el PDF.");
    } finally {
      setPdf(null);
    }
  };

  const totalTarjetas = ind ? [...ind.tiempo, ...ind.categorias.filter((g) => g.partes.length)].length : 0;
  const enPdf = ind ? [...ind.tiempo, ...ind.categorias.filter((g) => g.partes.length)].filter((g) => incluida(g.id)).length : 0;

  return (
    <View style={st.screen}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 60 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => setRev((n) => n + 1)} />}
      >
        <ModernHeader
          eyebrow="REPORTES"
          title={conf.titulo}
          subtitle={datos?.rango?.etiqueta ?? "Elige el periodo y cómo comparar."}
          onBack={() => navigation.goBack()}
        />

        <View style={st.inner}>
          {/* CONTROLES */}
          <View style={st.card}>
            <Text style={st.label}>Periodo</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.periodos}>
              {PERIODOS_DASH.map(([value, label]) => {
                const activo = periodo === value;
                return (
                  <TouchableOpacity
                    key={value}
                    style={[st.chip, activo && st.chipActivo]}
                    onPress={() => setPeriodo(value)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: activo }}
                  >
                    <Text style={[st.chipText, activo && { color: "white" }]}>{label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={st.label}>Comparar por</Text>
            <Segmento opciones={opcionesAgrupar} valor={granularidad} onChange={setAgrupar} />
            <Text style={st.nota}>
              {`${datos?.rango?.meses?.length ?? "—"} ${
                granularidad === "dia" ? "días" : granularidad === "semana" ? "semanas (4 por mes: 1–7, 8–14, 15–21 y 22 al fin)" : "meses"
              }. Días solo hasta 3 meses.`}
            </Text>
          </View>

          {cargando && <ActivityIndicator color={UI.green} style={{ marginVertical: 24 }} />}
          {!!error && (
            <View style={st.error}>
              <Ionicons name="alert-circle-outline" size={18} color="#B42318" />
              <Text style={st.errorText}>{error}</Text>
            </View>
          )}

          {ind && !cargando && (
            <>
              {/* INDICADORES */}
              <View style={st.kpis}>
                {ind.kpis.map(([n, l]) => (
                  <View key={l} style={st.kpi}>
                    <Text style={st.kpiN}>{n}</Text>
                    <Text style={st.kpiL}>{l}</Text>
                  </View>
                ))}
              </View>

              {/* EVOLUCIÓN */}
              <Text style={st.seccion}>Evolución en el periodo</Text>
              {ind.tiempo.map((g) => {
                const tipo = tipoDe(g.id, tipoPorDefectoTiempo(g));
                const suma = g.valores.reduce((t, v) => t + v, 0);
                return (
                  <View key={g.id} style={[st.card, !incluida(g.id) && st.cardFuera]}>
                    <View style={st.cabeza}>
                      <Text style={[st.titulo, { flex: 1 }]}>{g.titulo}</Text>
                      <Incluir activo={incluida(g.id)} onPress={() => alternar(g.id)} />
                    </View>
                    {!!g.nota && <Text style={st.nota}>{g.nota}</Text>}
                    <Segmento
                      opciones={g.acumulado ? TIPOS_TIEMPO.filter(([v]) => v !== "acumulado") : TIPOS_TIEMPO}
                      valor={tipo}
                      onChange={(t) => cambiarTipo(g.id, t)}
                      pequeno
                    />
                    {suma === 0 && !g.acumulado ? (
                      <Text style={st.vacio}>Sin datos en el periodo.</Text>
                    ) : (
                      <GraficaTiempo tramos={datos.rango.meses} valores={g.valores} tipo={tipo} />
                    )}
                    {!g.acumulado && suma > 0 && <Text style={st.nota}>Total del periodo: {suma}</Text>}
                  </View>
                );
              })}

              {/* CATEGORÍAS */}
              <Text style={st.seccion}>Distribución</Text>
              {ind.categorias
                .filter((g) => g.partes.length)
                .map((g) => {
                  const tipo = tipoDe(g.id, tipoPorDefectoCategoria(g));
                  return (
                    <View key={g.id} style={[st.card, !incluida(g.id) && st.cardFuera]}>
                      <View style={st.cabeza}>
                        <Text style={[st.titulo, { flex: 1 }]}>{g.titulo}</Text>
                        <Incluir activo={incluida(g.id)} onPress={() => alternar(g.id)} />
                      </View>
                      <Segmento
                        opciones={g.series ? TIPOS_SERIES : TIPOS_CATEGORIA}
                        valor={tipo}
                        onChange={(t) => cambiarTipo(g.id, t)}
                        pequeno
                      />
                      {tipo === "segmentada" && !g.series ? (
                        <GraficaSegmentada partes={g.partes} />
                      ) : tipo === "medidores" && !g.series ? (
                        <GraficaMedidores partes={g.partes} />
                      ) : tipo === "columnas" ? (
                        <GraficaColumnas partes={g.partes} series={g.series} />
                      ) : tipo === "tabla" ? (
                        <GraficaTabla partes={g.partes} series={g.series} />
                      ) : (
                        <GraficaBarras partes={g.partes} series={g.series} />
                      )}
                    </View>
                  );
                })}

              <View style={[st.card, st.exportar]}>
                <Text style={st.titulo}>Exportar a PDF</Text>
                <Text style={st.nota}>
                  {datos.rango.etiqueta} · comparado por{" "}
                  {granularidad === "dia" ? "días" : granularidad === "semana" ? "semanas" : "meses"}.
                  {"\n"}
                  {enPdf} de {totalTarjetas} gráficas, cada una con el tipo que elegiste. Desmarca «PDF» en
                  las que no quieras incluir.
                </Text>

                <TouchableOpacity
                  style={st.opcion}
                  onPress={() => setDetalle((d) => !d)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: detalle }}
                >
                  <Ionicons name={detalle ? "checkbox" : "square-outline"} size={20} color={detalle ? UI.action : UI.gray} />
                  <Text style={st.opcionText}>Incluir tablas de detalle (listas completas)</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[st.boton, pdf && { opacity: 0.6 }]}
                  onPress={() => exportar(esAndroid ? "descargar" : "compartir")}
                  disabled={Boolean(pdf)}
                  accessibilityRole="button"
                >
                  {pdf === (esAndroid ? "descargar" : "compartir") ? <ActivityIndicator color="white" /> : (
                    <>
                      <Ionicons name={esAndroid ? "download-outline" : "document-text-outline"} size={19} color="white" />
                      <Text style={st.botonText}>{esAndroid ? "Descargar PDF" : "Generar PDF"}</Text>
                    </>
                  )}
                </TouchableOpacity>

                {esAndroid && (
                  <TouchableOpacity
                    style={[st.botonSuave, pdf && { opacity: 0.6 }]}
                    onPress={() => exportar("compartir")}
                    disabled={Boolean(pdf)}
                    accessibilityRole="button"
                  >
                    {pdf === "compartir" ? <ActivityIndicator color={UI.action} /> : (
                      <>
                        <Ionicons name="share-social-outline" size={18} color={UI.action} />
                        <Text style={st.botonSuaveText}>Compartir</Text>
                      </>
                    )}
                  </TouchableOpacity>
                )}

                {hecho?.descargado && (
                  <View style={st.ok}>
                    <Ionicons name="checkmark-circle-outline" size={18} color="#257849" />
                    <Text style={st.okText}>Descargado en «{hecho.carpeta}» como {hecho.nombre}.</Text>
                    <TouchableOpacity onPress={() => abrirPdfAndroid(hecho.uri).catch((e) => setError(e.message))} style={st.abrir}>
                      <Text style={st.abrirText}>Abrir</Text>
                    </TouchableOpacity>
                  </View>
                )}
                {hecho?.web && (
                  <View style={st.ok}>
                    <Ionicons name="checkmark-circle-outline" size={18} color="#257849" />
                    <Text style={st.okText}>Se abrió el diálogo de impresión: elige «Guardar como PDF».</Text>
                  </View>
                )}
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.cream },
  inner: { paddingHorizontal: 16 },
  card: { marginTop: 12, padding: 14, borderRadius: 20, backgroundColor: "white", boxShadow: UI.shadow },
  cabeza: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  cardFuera: { opacity: 0.55 },
  incluir: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, height: 28, borderRadius: 14, backgroundColor: "#F4F2EA" },
  incluirOn: { backgroundColor: UI.soft },
  incluirText: { color: UI.gray, fontSize: 11, fontWeight: "900" },
  exportar: { marginTop: 22, borderWidth: 2, borderColor: UI.soft },
  opcion: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 },
  opcionText: { flex: 1, color: UI.text, fontSize: 13 },
  botonSuave: { marginTop: 10, height: 46, borderRadius: 23, borderWidth: 1.5, borderColor: UI.action, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", backgroundColor: "white" },
  botonSuaveText: { color: UI.action, fontWeight: "900", fontSize: 15 },
  ok: { flexDirection: "row", gap: 8, alignItems: "center", marginTop: 12, padding: 10, borderRadius: 12, backgroundColor: "#E5F3DF" },
  okText: { flex: 1, color: "#257849", fontSize: 13 },
  abrir: { paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: "#257849", justifyContent: "center" },
  abrirText: { color: "white", fontWeight: "900", fontSize: 13 },
  label: { color: UI.green, fontWeight: "900", fontSize: 13, marginBottom: 8, marginTop: 4 },
  periodos: { flexDirection: "row", gap: 6, marginBottom: 10, paddingRight: 4 },
  chip: { paddingHorizontal: 12, height: 34, borderRadius: 17, backgroundColor: "#F4F2EA", justifyContent: "center" },
  chipActivo: { backgroundColor: UI.action },
  chipText: { color: UI.green, fontWeight: "800", fontSize: 13 },
  segmento: { flexDirection: "row", gap: 6, marginVertical: 8, paddingRight: 4 },
  segBtn: { flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", height: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: "#F4F2EA" },
  segBtnPeq: { height: 32, borderRadius: 16 },
  segActivo: { backgroundColor: UI.action },
  segText: { color: UI.green, fontWeight: "800", fontSize: 13 },
  nota: { color: UI.gray, fontSize: 12, marginTop: 4, lineHeight: 17 },
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  kpi: { flexBasis: "31%", flexGrow: 1, padding: 12, borderRadius: 16, backgroundColor: "white", boxShadow: UI.shadow },
  kpiN: { color: UI.green, fontSize: 22, fontWeight: "900" },
  kpiL: { color: UI.gray, fontSize: 11, fontWeight: "800", marginTop: 2 },
  seccion: { color: UI.green, fontSize: 17, fontWeight: "900", marginTop: 22 },
  titulo: { color: UI.text, fontSize: 15, fontWeight: "900" },
  vacio: { color: UI.gray, textAlign: "center", paddingVertical: 20 },
  boton: { marginTop: 20, height: 52, borderRadius: 26, backgroundColor: UI.action, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
  botonText: { color: "white", fontWeight: "900", fontSize: 15 },
  error: { flexDirection: "row", gap: 8, alignItems: "center", marginTop: 12, padding: 12, borderRadius: 14, backgroundColor: "#FDECEC" },
  errorText: { flex: 1, color: "#B42318" },
});
