import React, { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import ModernHeader, { UI } from "../../components/ModernHeader";
import BeeIcon from "../../components/BeeIcons";
import {
  PERIODOS,
  datosReporteCliente,
  datosReporteCoordinador,
  datosReporteTrabajador,
  generarPdf,
  olvidarCarpetaReportes,
  abrirPdfAndroid,
  htmlReporteCliente,
  htmlReporteCoordinador,
  htmlReporteTrabajador,
} from "../../services/reportesApi";

const REPORTES = {
  cliente: {
    icono: "jobon",
    titulo: "Reporte de mis meliponarios",
    descripcion:
      "Inventario de tus meliponarios con su estado de registro, publicación y operación.",
    incluye: [
      "Resumen: meliponarios, aprobados, públicos, cajas, hobones y especies",
      "Tabla de meliponarios con localidad, registro, visibilidad y operación",
      "Especies declaradas por meliponario (nombre común y científico)",
      "Productos ofrecidos con su disponibilidad",
      "Próximas visitas técnicas programadas",
    ],
    archivo: "KaabMap_reporte_meliponarios",
  },
  trabajador: {
    icono: "visita",
    titulo: "Reporte de actividad de campo",
    descripcion:
      "Tu trabajo de campo: visitas técnicas, fichas capturadas y revisión de registros en tus zonas.",
    incluye: [
      "Resumen: zonas, solicitudes, visitas por programar y fichas",
      "Visitas técnicas asignadas con programación y estado de la ficha",
      "Solicitudes de registro de tus zonas y su resultado",
      "Detalle de cada ficha técnica enviada: especies, colonias y respuestas",
    ],
    archivo: "KaabMap_reporte_actividad_campo",
  },
  coordinador: {
    icono: "panal",
    titulo: "Reporte de coordinación de campo",
    descripcion:
      "Tu agenda territorial, las visitas de tus grupos, las fichas por revisar y tus grupos de trabajo.",
    incluye: [
      "Resumen: zonas, grupos, trabajadores, etapas y visitas",
      "Gráficas por etapa, zona, mes, trabajador, tipo y estado de la ficha",
      "Visitas programadas en el periodo",
      "Fichas técnicas por revisar y meliponarios pendientes de primera visita",
    ],
    archivo: "KaabMap_reporte_coordinacion",
  },
};

const DATOS = {
  cliente: [datosReporteCliente, htmlReporteCliente],
  trabajador: [datosReporteTrabajador, htmlReporteTrabajador],
  coordinador: [datosReporteCoordinador, htmlReporteCoordinador],
};

/*
 * Reportes en PDF según el rol de la cuenta:
 * cliente → «Reporte de mis meliponarios»;
 * trabajador de campo → «Reporte de actividad de campo».
 */
export default function ReportesScreen({ navigation, route }) {
  const rol = REPORTES[route.params?.rol] ? route.params.rol : "cliente";
  const reporte = REPORTES[rol];

  const [periodo, setPeriodo] = useState("mes");
  const [generando, setGenerando] = useState(null); // null | "descargar" | "compartir"
  const esAndroid = Platform.OS === "android";
  const [error, setError] = useState("");
  const [listo, setListo] = useState("");
  const [descargado, setDescargado] = useState(null); // uri del último PDF descargado

  const generar = async (modo) => {
    setGenerando(modo);
    setError("");
    setListo("");
    setDescargado(null);
    try {
      const [cargar, armar] = DATOS[rol];
      const html = armar(await cargar(periodo));

      const r = await generarPdf(html, reporte.archivo, modo);

      setListo(
        Platform.OS === "web"
          ? "Se abrió el diálogo de impresión. Elige «Guardar como PDF» para descargarlo."
          : r.descargado
            ? `Descargado en «${r.carpeta}» como ${r.nombre}.`
            : "Reporte generado. Puedes guardarlo o compartirlo desde el menú que se abrió."
      );

      // Al descargar se abre de una vez con «Abrir con».
      if (r.descargado) {
        setDescargado(r.uri);
        abrirPdfAndroid(r.uri).catch((e) => setError(e.message));
      }
    } catch (e) {
      setError(e?.message ?? "No se pudo generar el reporte.");
    } finally {
      setGenerando(null);
    }
  };

  const cambiarCarpeta = async () => {
    await olvidarCarpetaReportes();
    setListo("La próxima descarga te pedirá elegir la carpeta.");
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <ModernHeader
          eyebrow="REPORTES"
          title="Reportes en PDF"
          subtitle="Genera un documento con la información actual de tu cuenta."
          onBack={() => navigation.goBack()}
          overlap
        />

        <View style={styles.inner}>
          <TouchableOpacity
            style={styles.dashboard}
            onPress={() =>
              navigation.navigate(route.name === "CoordReporte" ? "CoordDashboard" : "Dashboard", { rol })
            }
            accessibilityRole="button"
            activeOpacity={0.85}
          >
            <View style={styles.dashboardIcon}>
              <Ionicons name="stats-chart" size={22} color="white" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.dashboardTitulo}>Ver dashboard interactivo</Text>
              <Text style={styles.dashboardSub}>Elige tipos de gráfica y compara por semanas o meses.</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={UI.action} />
          </TouchableOpacity>

          <View style={[styles.card, { marginTop: 12 }]}>
            <View style={styles.cardHead}>
              <View style={styles.icon}>
                <BeeIcon name={reporte.icono} size={30} color={UI.action} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{reporte.titulo}</Text>
                <Text style={styles.desc}>{reporte.descripcion}</Text>
              </View>
            </View>

            <Text style={styles.label}>Incluye</Text>
            {reporte.incluye.map((t) => (
              <View key={t} style={styles.item}>
                <Ionicons name="checkmark-circle" size={16} color={UI.action} />
                <Text style={styles.itemText}>{t}</Text>
              </View>
            ))}

            {(
              <>
                <Text style={styles.label}>Periodo</Text>
                <View style={styles.segment}>
                  {PERIODOS.map((p) => {
                    const activo = periodo === p.value;
                    return (
                      <TouchableOpacity
                        key={p.value}
                        style={[styles.segBtn, activo && styles.segActive]}
                        onPress={() => setPeriodo(p.value)}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: activo }}
                      >
                        <Text style={[styles.segText, activo && { color: "white" }]}>{p.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}

            <TouchableOpacity
              style={[styles.button, generando && { opacity: 0.6 }]}
              onPress={() => generar(esAndroid ? "descargar" : "compartir")}
              disabled={Boolean(generando)}
              accessibilityRole="button"
            >
              {generando === (esAndroid ? "descargar" : "compartir") ? (
                <ActivityIndicator color="white" />
              ) : (
                <>
                  <Ionicons name={esAndroid ? "download-outline" : "document-text-outline"} size={20} color="white" />
                  <Text style={styles.buttonText}>{esAndroid ? "Descargar PDF" : "Generar PDF"}</Text>
                </>
              )}
            </TouchableOpacity>

            {esAndroid && (
              <TouchableOpacity
                style={[styles.buttonSoft, generando && { opacity: 0.6 }]}
                onPress={() => generar("compartir")}
                disabled={Boolean(generando)}
                accessibilityRole="button"
              >
                {generando === "compartir" ? (
                  <ActivityIndicator color={UI.action} />
                ) : (
                  <>
                    <Ionicons name="share-social-outline" size={19} color={UI.action} />
                    <Text style={styles.buttonSoftText}>Compartir</Text>
                  </>
                )}
              </TouchableOpacity>
            )}

            {esAndroid && (
              <Text style={styles.nota}>
                La primera vez eliges una carpeta dentro de Descargas (por ejemplo
                «KaabMap»); después se guarda directo.
              </Text>
            )}

            {esAndroid && (
              <TouchableOpacity onPress={cambiarCarpeta} hitSlop={10} accessibilityRole="button" style={{ alignSelf: "center", marginTop: 4, padding: 6 }}>
                <Text style={styles.link}>Cambiar carpeta</Text>
              </TouchableOpacity>
            )}

            {!!listo && (
              <View style={styles.ok}>
                <Ionicons name="checkmark-circle-outline" size={18} color="#257849" />
                <Text style={styles.okText}>{listo}</Text>
                {!!descargado && (
                  <TouchableOpacity
                    onPress={() => abrirPdfAndroid(descargado).catch((e) => setError(e.message))}
                    style={styles.abrir}
                    accessibilityRole="button"
                  >
                    <Ionicons name="open-outline" size={16} color="white" />
                    <Text style={styles.abrirText}>Abrir</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {!!error && (
              <View style={styles.error}>
                <Ionicons name="alert-circle-outline" size={18} color="#B42318" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}
          </View>

          <View style={styles.info}>
            <Ionicons name="information-circle-outline" size={18} color={UI.gray} />
            <Text style={styles.infoText}>
              El reporte usa la información guardada en KaabMap al momento de
              generarlo y solo incluye lo que tu cuenta puede consultar.
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.cream },
  scroll: { paddingBottom: 60 },
  inner: { paddingHorizontal: 20, marginTop: -24 },
  dashboard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 22,
    backgroundColor: "white",
    boxShadow: UI.shadowStrong,
  },
  dashboardIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.action, alignItems: "center", justifyContent: "center" },
  dashboardTitulo: { color: UI.green, fontSize: 15, fontWeight: "900" },
  dashboardSub: { color: UI.gray, fontSize: 12, marginTop: 2 },
  card: { padding: 18, borderRadius: 24, backgroundColor: "white", boxShadow: UI.shadowStrong },
  cardHead: { flexDirection: "row", gap: 12, alignItems: "center" },
  icon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { color: UI.green, fontSize: 17, fontWeight: "900" },
  desc: { color: UI.gray, fontSize: 13, lineHeight: 18, marginTop: 3 },
  label: { color: UI.green, fontSize: 13, fontWeight: "900", marginTop: 16, marginBottom: 8 },
  item: { flexDirection: "row", gap: 8, alignItems: "flex-start", marginBottom: 6 },
  itemText: { flex: 1, color: UI.text, fontSize: 13, lineHeight: 18 },
  segment: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  segBtn: {
    flexGrow: 1,
    flexBasis: "30%",
    paddingHorizontal: 8,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#F4F2EA",
    alignItems: "center",
    justifyContent: "center",
  },
  segActive: { backgroundColor: UI.action },
  segText: { color: UI.green, fontWeight: "800", fontSize: 13 },
  button: {
    marginTop: 20,
    height: 52,
    borderRadius: 26,
    backgroundColor: UI.action,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    boxShadow: UI.shadow,
  },
  buttonText: { color: "white", fontSize: 16, fontWeight: "900" },
  buttonSoft: {
    marginTop: 10,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: UI.action,
    backgroundColor: "white",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  buttonSoftText: { color: UI.action, fontSize: 15, fontWeight: "900" },
  abrir: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "center",
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#257849",
  },
  abrirText: { color: "white", fontWeight: "900", fontSize: 13 },
  nota: { color: UI.gray, fontSize: 12, lineHeight: 17, marginTop: 10, textAlign: "center" },
  link: { color: UI.action, fontWeight: "800", textDecorationLine: "underline" },
  ok: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
    padding: 10,
    borderRadius: 12,
    backgroundColor: "#E5F3DF",
  },
  okText: { flex: 1, color: "#257849", fontSize: 13, lineHeight: 18 },
  error: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
    padding: 10,
    borderRadius: 12,
    backgroundColor: "#FDECEC",
  },
  errorText: { flex: 1, color: "#B42318", fontSize: 13, lineHeight: 18 },
  info: { flexDirection: "row", gap: 8, marginTop: 14, paddingHorizontal: 4 },
  infoText: { flex: 1, color: UI.gray, fontSize: 12, lineHeight: 17 },
});
