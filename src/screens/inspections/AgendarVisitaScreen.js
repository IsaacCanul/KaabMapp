import React, { useEffect, useMemo, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import {
  agendarVisitaRequest,
  formatearFechaHora,
  getMisVisitasAsignadasRequest,
} from "../../services/fichaTecnicaApi";
import { COLORS } from "./inspectionsShared";


function aviso(titulo, mensaje) {
  if (Platform.OS === "web") {
    globalThis.alert?.(`${titulo}\n\n${mensaje}`);
  } else {
    Alert.alert(titulo, mensaje);
  }
}

const DIAS = ["L", "M", "M", "J", "V", "S", "D"];

// Horario de visitas: de 7:00 a 18:00 cada media hora.
const HORAS = [];
for (let h = 7; h <= 18; h++) {
  HORAS.push([h, 0]);
  if (h < 18) HORAS.push([h, 30]);
}

const claveDia = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const hoy = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

const textoHora = (h, m) => `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;


/* =========================================
   AGENDAR LA VISITA DE UN MELIPONARIO ASIGNADO
   El trabajador ve su calendario (días con visitas marcados),
   elige día y hora y guarda. El backend avisa al dueño.
========================================= */

export default function AgendarVisitaScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const visita = route.params?.visita ?? {};
  const desdeFicha = route.params?.desdeFicha ?? true;

  const actual = visita.fecha_visita ? new Date(visita.fecha_visita) : null;

  const [mes, setMes] = useState(() => {
    const base = actual && actual > hoy() ? actual : new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const [dia, setDia] = useState(actual && actual >= hoy() ? actual : null);
  const [hora, setHora] = useState(
    actual ? [actual.getHours(), actual.getMinutes() >= 30 ? 30 : 0] : null
  );
  const [agenda, setAgenda] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  // Las demás visitas del trabajador, para ver su calendario.
  useEffect(() => {
    let activo = true;

    getMisVisitasAsignadasRequest()
      .then(({ visitas }) => {
        if (!activo) return;
        setAgenda(
          visitas.filter(
            (v) => v.fecha_visita && String(v.asignacion_id) !== String(visita.asignacion_id)
          )
        );
      })
      .catch(() => {})
      .finally(() => activo && setCargando(false));

    return () => {
      activo = false;
    };
  }, [visita.asignacion_id]);

  const porDia = useMemo(() => {
    const mapa = {};
    for (const v of agenda) {
      const k = claveDia(new Date(v.fecha_visita));
      (mapa[k] ??= []).push(v);
    }
    return mapa;
  }, [agenda]);

  // Celdas del mes empezando en lunes.
  const celdas = useMemo(() => {
    const primero = new Date(mes.getFullYear(), mes.getMonth(), 1);
    const desfase = (primero.getDay() + 6) % 7;
    const total = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    const lista = Array(desfase).fill(null);
    for (let d = 1; d <= total; d++) lista.push(new Date(mes.getFullYear(), mes.getMonth(), d));
    while (lista.length % 7) lista.push(null);
    return lista;
  }, [mes]);

  const delDia = dia ? porDia[claveDia(dia)] ?? [] : [];

  // Horas ya ocupadas ese día (se marcan, pero se pueden elegir).
  const ocupadas = new Set(
    delDia.map((v) => {
      const d = new Date(v.fecha_visita);
      return textoHora(d.getHours(), d.getMinutes() >= 30 ? 30 : 0);
    })
  );

  const elegida = dia && hora
    ? new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), hora[0], hora[1])
    : null;

  const guardar = async () => {
    if (!elegida) {
      setError("Elige un día y una hora.");
      return;
    }

    setGuardando(true);
    setError("");

    try {
      await agendarVisitaRequest(visita.asignacion_id, elegida);

      aviso(
        actual ? "Visita reprogramada" : "Visita agendada",
        `${formatearFechaHora(elegida)}. Se avisó al dueño del meliponario.`
      );

      if (desdeFicha) {
        navigation.popTo("FichaTecnica", {
          visita: { ...visita, fecha_visita: elegida.toISOString() },
        });
      } else {
        navigation.goBack();
      }
    } catch (e) {
      setError(e?.message ?? "No se pudo agendar la visita.");
    } finally {
      setGuardando(false);
    }
  };

  const mesAnteriorBloqueado =
    mes.getFullYear() === new Date().getFullYear() && mes.getMonth() === new Date().getMonth();

  return (
    <SafeAreaView style={styles.screen} edges={[]}>
      <View style={[styles.hero, { paddingTop: insets.top + 10 }]}>
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
            accessibilityLabel="Volver"
          >
            <Ionicons name="arrow-back" size={21} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.topTitle}>AGENDAR VISITA</Text>
        </View>
        <Text style={styles.heroTitle}>{visita.nombre_meliponario || "Meliponario"}</Text>
        <Text style={styles.heroMeta}>
        {visita.localidad_nombre || "Localidad no disponible"}
        {actual ? ` · Agendada: ${formatearFechaHora(actual)}` : " · Sin agendar"}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>

        {/* CALENDARIO */}
        <View style={styles.card}>
          <View style={styles.monthRow}>
            <TouchableOpacity
              onPress={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))}
              disabled={mesAnteriorBloqueado}
              accessibilityLabel="Mes anterior"
              hitSlop={10}
            >
              <Ionicons
                name="chevron-back"
                size={24}
                color={mesAnteriorBloqueado ? COLORS.border : COLORS.green}
              />
            </TouchableOpacity>
            <Text style={styles.monthText}>
              {(() => {
                const t = mes.toLocaleDateString("es-MX", { month: "long", year: "numeric" });
                return t.charAt(0).toUpperCase() + t.slice(1);
              })()}
            </Text>
            <TouchableOpacity
              onPress={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))}
              accessibilityLabel="Mes siguiente"
              hitSlop={10}
            >
              <Ionicons name="chevron-forward" size={24} color={COLORS.green} />
            </TouchableOpacity>
          </View>

          <View style={styles.week}>
            {DIAS.map((d, i) => (
              <Text key={i} style={styles.weekDay}>{d}</Text>
            ))}
          </View>

          <View style={styles.grid}>
            {celdas.map((d, i) => {
              if (!d) return <View key={i} style={styles.cell} />;

              const pasado = d < hoy();
              const activo = dia && claveDia(d) === claveDia(dia);
              const visitas = porDia[claveDia(d)]?.length ?? 0;

              return (
                <TouchableOpacity
                  key={i}
                  style={styles.cell}
                  onPress={() => {
                    setDia(d);
                    setError("");
                  }}
                  disabled={pasado}
                  accessibilityLabel={`${d.getDate()}${visitas ? `, ${visitas} visitas` : ""}`}
                  accessibilityState={{ selected: Boolean(activo), disabled: pasado }}
                >
                  <View style={[styles.dayCircle, activo && styles.dayActive]}>
                    <Text
                      style={[
                        styles.dayText,
                        pasado && { color: COLORS.border },
                        activo && { color: COLORS.white },
                      ]}
                    >
                      {d.getDate()}
                    </Text>
                  </View>
                  {visitas > 0 && <View style={styles.dot} />}
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.legend}>
            <View style={styles.dot} />
            <Text style={styles.legendText}>
              {cargando ? "Cargando tu agenda..." : "Días con otras visitas"}
            </Text>
          </View>
        </View>

        {/* VISITAS DE ESE DÍA */}
        {dia && delDia.length > 0 && (
          <View style={styles.dayBox}>
            <Text style={styles.dayBoxTitle}>Ese día ya tienes:</Text>
            {delDia.map((v) => (
              <Text key={String(v.asignacion_id)} style={styles.dayBoxText}>
                • {textoHora(new Date(v.fecha_visita).getHours(), new Date(v.fecha_visita).getMinutes())}{" "}
                {v.nombre_meliponario || "Meliponario"} ({v.localidad_nombre || "sin localidad"})
              </Text>
            ))}
          </View>
        )}

        {/* HORA */}
        {dia && (
          <>
            <Text style={styles.label}>Hora de la visita</Text>
            <View style={styles.hours}>
              {HORAS.map(([h, m]) => {
                const t = textoHora(h, m);
                const activo = hora && hora[0] === h && hora[1] === m;
                const pasada =
                  claveDia(dia) === claveDia(new Date()) &&
                  new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), h, m) < new Date();

                return (
                  <TouchableOpacity
                    key={t}
                    style={[
                      styles.hour,
                      ocupadas.has(t) && styles.hourBusy,
                      activo && styles.hourActive,
                      pasada && { opacity: 0.35 },
                    ]}
                    onPress={() => {
                      setHora([h, m]);
                      setError("");
                    }}
                    disabled={pasada}
                    accessibilityState={{ selected: Boolean(activo) }}
                  >
                    <Text style={[styles.hourText, activo && { color: COLORS.white }]}>{t}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}

        {elegida && (
          <Text style={styles.summary}>Visita: {formatearFechaHora(elegida)}</Text>
        )}

        {!!error && (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={20} color={COLORS.red} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <TouchableOpacity
          style={[styles.primaryButton, (!elegida || guardando) && { opacity: 0.6 }]}
          onPress={guardar}
          disabled={!elegida || guardando}
        >
          {guardando ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <Text style={styles.primaryText}>
              {actual ? "Reprogramar visita" : "Agendar visita"}
            </Text>
          )}
        </TouchableOpacity>

        <Text style={styles.hint}>
          Al guardar, el dueño del meliponario recibe un aviso con el día y la hora.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}


const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  hero: {
    backgroundColor: COLORS.green,
    paddingHorizontal: 20,
    paddingBottom: 24,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  topBar: { flexDirection: "row", alignItems: "center", gap: 12 },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#FFFFFF22",
    justifyContent: "center",
    alignItems: "center",
  },
  topTitle: { fontSize: 12, letterSpacing: 1, color: "#CFE3D5", fontWeight: "800" },
  heroTitle: { fontSize: 26, lineHeight: 32, fontWeight: "900", color: "#FFFFFF", marginTop: 16 },
  heroMeta: { fontSize: 13, lineHeight: 19, color: "#CFE3D5", marginTop: 4 },
  content: { padding: 20, paddingBottom: 100 },
  title: { fontSize: 26, fontWeight: "900", color: COLORS.green },
  meta: { fontSize: 13, color: COLORS.gray, marginTop: 4 },

  card: {
    marginTop: 16,
    padding: 14,
    borderRadius: 18,
    backgroundColor: COLORS.white,
    borderWidth: 0,
    borderColor: COLORS.border,
    boxShadow: "0px 4px 14px rgba(6, 73, 46, 0.10)",
  },
  monthRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  monthText: { fontSize: 17, fontWeight: "900", color: COLORS.green },
  week: { flexDirection: "row", marginTop: 12 },
  weekDay: { flex: 1, textAlign: "center", fontSize: 12, fontWeight: "800", color: COLORS.gray },
  grid: { flexDirection: "row", flexWrap: "wrap", marginTop: 4 },
  cell: { width: `${100 / 7}%`, height: 46, alignItems: "center", justifyContent: "center" },
  dayCircle: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  dayActive: { backgroundColor: COLORS.primary },
  dayText: { fontSize: 15, fontWeight: "700", color: COLORS.green },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#E4A916", marginTop: 1 },
  legend: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },
  legendText: { fontSize: 12, color: COLORS.gray },

  dayBox: { marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: "#FFF6DF" },
  dayBoxTitle: { fontSize: 13, fontWeight: "800", color: "#926000" },
  dayBoxText: { fontSize: 13, color: "#5C4300", marginTop: 4 },

  label: { fontSize: 15, fontWeight: "900", color: COLORS.green, marginTop: 20 },
  hours: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  hour: {
    minWidth: 70,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    alignItems: "center",
    justifyContent: "center",
  },
  hourBusy: { borderColor: "#E4A916", backgroundColor: "#FFF6DF" },
  hourActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  hourText: { fontSize: 15, fontWeight: "700", color: COLORS.green },

  summary: { fontSize: 15, fontWeight: "800", color: COLORS.green, marginTop: 18, textAlign: "center" },
  errorBox: {
    backgroundColor: "#FFF0F0",
    borderRadius: 12,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 14,
  },
  errorText: { flex: 1, color: COLORS.red, fontSize: 13, lineHeight: 19 },
  primaryButton: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 18,
  },
  primaryText: { color: COLORS.white, fontSize: 16, fontWeight: "800" },
  hint: { fontSize: 12, color: COLORS.gray, textAlign: "center", marginTop: 10 },
});
