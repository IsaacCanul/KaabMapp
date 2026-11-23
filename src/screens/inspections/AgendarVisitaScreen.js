import React, { useEffect, useMemo, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import ModernHeader, { UI } from "../../components/ModernHeader";
import BeeIcon from "../../components/BeeIcons";
import {
  TIPOS_VISITA,
  aFechaTexto,
  calendarioTrabajadorRequest,
  deFechaTexto,
  formatearProgramacion,
  hoyMexico,
  programarVisitaRequest,
} from "../../services/fichaTecnicaApi";


function aviso(titulo, mensaje) {
  if (Platform.OS === "web") {
    globalThis.alert?.(`${titulo}\n\n${mensaje}`);
  } else {
    Alert.alert(titulo, mensaje);
  }
}

const DIAS = ["L", "M", "M", "J", "V", "S", "D"];

// Horas sugeridas: de 7:00 a 18:00 cada media hora. La hora es opcional.
const HORAS = [];
for (let h = 7; h <= 18; h++) {
  HORAS.push(`${String(h).padStart(2, "0")}:00`);
  if (h < 18) HORAS.push(`${String(h).padStart(2, "0")}:30`);
}

const tituloMes = (d) => {
  const t = d.toLocaleDateString("es-MX", { month: "long", year: "numeric" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};


/* =========================================
   PROGRAMAR LA VISITA DE UN MELIPONARIO ASIGNADO
   El coordinador asigna la visita sin fecha. El trabajador
   asignado elige el día y, si quiere, la hora. Puede cambiarla
   después; el backend guarda cada cambio en el historial.
========================================= */

export default function AgendarVisitaScreen({ navigation, route }) {
  const visita = route.params?.visita ?? {};
  const hoy = hoyMexico();

  const fechaActual = visita.fecha_programada ?? null;
  const horaActual = visita.hora_programada ?? null;
  const reprogramar = Boolean(fechaActual);

  const [mes, setMes] = useState(() => {
    const base = deFechaTexto(fechaActual && fechaActual >= hoy ? fechaActual : hoy);
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const [dia, setDia] = useState(fechaActual && fechaActual >= hoy ? fechaActual : null);
  const [hora, setHora] = useState(horaActual);
  const [motivo, setMotivo] = useState("");
  const [agenda, setAgenda] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [sinServidor, setSinServidor] = useState(false);

  // Calendario del trabajador para el mes visible (máximo 31 días).
  useEffect(() => {
    let activo = true;
    const inicio = aFechaTexto(mes);
    const fin = aFechaTexto(new Date(mes.getFullYear(), mes.getMonth() + 1, 0));

    setCargando(true);
    calendarioTrabajadorRequest(inicio, fin)
      .then((lista) => {
        if (activo) {
          setAgenda(lista.filter((v) => String(v.asignacion_id) !== String(visita.asignacion_id)));
        }
      })
      .catch((e) => {
        if (!activo) return;
        setAgenda([]);
        // La agenda aún no está instalada en el servidor.
        if (/todavía no está disponible/.test(e?.message ?? "")) setSinServidor(true);
      })
      .finally(() => activo && setCargando(false));

    return () => {
      activo = false;
    };
  }, [mes, visita.asignacion_id]);

  const porDia = useMemo(() => {
    const mapa = {};
    for (const v of agenda) (mapa[v.fecha_programada] ??= []).push(v);
    return mapa;
  }, [agenda]);

  // Celdas del mes empezando en lunes.
  const celdas = useMemo(() => {
    const desfase = (new Date(mes.getFullYear(), mes.getMonth(), 1).getDay() + 6) % 7;
    const total = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    const lista = Array(desfase).fill(null);
    for (let d = 1; d <= total; d++) {
      lista.push(aFechaTexto(new Date(mes.getFullYear(), mes.getMonth(), d)));
    }
    while (lista.length % 7) lista.push(null);
    return lista;
  }, [mes]);

  const delDia = dia ? porDia[dia] ?? [] : [];
  const ocupadas = new Set(delDia.map((v) => v.hora_programada).filter(Boolean));
  const horas = hora && !HORAS.includes(hora) ? [...HORAS, hora].sort() : HORAS;

  const sinCambios = reprogramar && dia === fechaActual && (hora ?? null) === (horaActual ?? null);
  const notaLarga = motivo.trim().length;
  const notaInvalida = notaLarga > 0 && (notaLarga < 10 || notaLarga > 1000);

  const guardar = async () => {
    if (!dia) {
      setError("Elige el día de la visita.");
      return;
    }
    if (notaInvalida) {
      setError("El motivo del cambio debe tener entre 10 y 1000 caracteres, o déjalo vacío.");
      return;
    }

    setGuardando(true);
    setError("");

    try {
      await programarVisitaRequest(visita.asignacion_id, {
        fecha: dia,
        hora,
        motivo: reprogramar ? motivo : null,
      });

      aviso(
        reprogramar ? "Programación actualizada" : "Visita programada",
        `${formatearProgramacion(dia, hora)}.\n\nEl dueño del meliponario la verá en su app. ` +
          "KaabMap no le envía correo, SMS ni notificación push por este cambio."
      );
      navigation.goBack();
    } catch (e) {
      // Se conservan los datos elegidos para corregir y reintentar.
      setError(e?.message ?? "No se pudo programar la visita.");
    } finally {
      setGuardando(false);
    }
  };

  const mesHoy = deFechaTexto(hoy);
  const mesAnteriorBloqueado =
    mes.getFullYear() === mesHoy.getFullYear() && mes.getMonth() === mesHoy.getMonth();

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <ModernHeader
          eyebrow={reprogramar ? "CAMBIAR PROGRAMACIÓN" : "PROGRAMAR VISITA"}
          title={visita.nombre_meliponario || "Meliponario"}
          subtitle={`${visita.localidad_nombre || "Localidad no disponible"} · ${
            TIPOS_VISITA[visita.tipo_visita] ?? "Visita técnica"
          }`}
          onBack={() => navigation.goBack()}
        >
          <View style={styles.actualChip}>
            <BeeIcon name="visita" size={16} color="white" />
            <Text style={styles.actualText}>
              {reprogramar
                ? `Programada: ${formatearProgramacion(fechaActual, horaActual)}`
                : "Todavía sin fecha"}
            </Text>
          </View>
        </ModernHeader>

        <View style={styles.inner}>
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
                  color={mesAnteriorBloqueado ? UI.border : UI.green}
                />
              </TouchableOpacity>
              <Text style={styles.monthText}>{tituloMes(mes)}</Text>
              <TouchableOpacity
                onPress={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))}
                accessibilityLabel="Mes siguiente"
                hitSlop={10}
              >
                <Ionicons name="chevron-forward" size={24} color={UI.green} />
              </TouchableOpacity>
            </View>

            <View style={styles.week}>
              {DIAS.map((d, i) => (
                <Text key={i} style={styles.weekDay}>{d}</Text>
              ))}
            </View>

            <View style={styles.grid}>
              {celdas.map((f, i) => {
                if (!f) return <View key={i} style={styles.cell} />;

                const pasado = f < hoy;
                const activo = dia === f;
                const otras = porDia[f]?.length ?? 0;

                return (
                  <TouchableOpacity
                    key={f}
                    style={styles.cell}
                    onPress={() => {
                      setDia(f);
                      setError("");
                    }}
                    disabled={pasado}
                    accessibilityLabel={`${Number(f.slice(8))}${otras ? `, ${otras} visitas` : ""}`}
                    accessibilityState={{ selected: activo, disabled: pasado }}
                  >
                    <View
                      style={[
                        styles.dayCircle,
                        f === hoy && styles.dayToday,
                        activo && styles.dayActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          pasado && { color: UI.border },
                          activo && { color: "white" },
                        ]}
                      >
                        {Number(f.slice(8))}
                      </Text>
                    </View>
                    {otras > 0 && <View style={styles.dot} />}
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.legend}>
              <View style={styles.dot} />
              <Text style={styles.legendText}>
                {cargando ? "Cargando tu calendario…" : "Días con otras visitas tuyas"}
              </Text>
            </View>
          </View>

          {/* VISITAS DE ESE DÍA */}
          {dia && delDia.length > 0 && (
            <View style={styles.dayBox}>
              <Text style={styles.dayBoxTitle}>Ese día ya tienes:</Text>
              {delDia.map((v) => (
                <Text key={String(v.asignacion_id)} style={styles.dayBoxText}>
                  • {v.hora_programada ?? "Hora pendiente"} · {v.nombre_meliponario || "Meliponario"}
                  {v.localidad_nombre ? ` (${v.localidad_nombre})` : ""}
                </Text>
              ))}
            </View>
          )}

          {/* HORA (OPCIONAL) */}
          {dia && (
            <>
              <Text style={styles.label}>Hora (opcional)</Text>
              <View style={styles.hours}>
                <TouchableOpacity
                  style={[styles.hour, styles.hourWide, !hora && styles.hourActive]}
                  onPress={() => setHora(null)}
                  accessibilityState={{ selected: !hora }}
                >
                  <Text style={[styles.hourText, !hora && { color: "white" }]}>
                    Sin hora por ahora
                  </Text>
                </TouchableOpacity>
                {horas.map((t) => {
                  const activo = hora === t;
                  return (
                    <TouchableOpacity
                      key={t}
                      style={[styles.hour, ocupadas.has(t) && styles.hourBusy, activo && styles.hourActive]}
                      onPress={() => {
                        setHora(t);
                        setError("");
                      }}
                      accessibilityState={{ selected: activo }}
                    >
                      <Text style={[styles.hourText, activo && { color: "white" }]}>{t}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {ocupadas.size > 0 && (
                <Text style={styles.hint}>Las horas en amarillo ya tienen otra visita.</Text>
              )}
            </>
          )}

          {/* MOTIVO DEL CAMBIO */}
          {reprogramar && dia && (
            <>
              <Text style={styles.label}>Motivo del cambio (opcional)</Text>
              <TextInput
                style={[styles.textarea, notaInvalida && { borderColor: "#B42318" }]}
                value={motivo}
                onChangeText={setMotivo}
                placeholder="Por ejemplo: cambio acordado con el dueño"
                placeholderTextColor={UI.gray}
                multiline
                maxLength={1000}
              />
              <Text style={[styles.hint, notaInvalida && { color: "#B42318" }]}>
                {notaLarga > 0 ? `${notaLarga}/1000 · mínimo 10 caracteres` : "Queda en el historial de la visita."}
              </Text>
            </>
          )}

          {dia && (
            <View style={styles.summary}>
              <BeeIcon name="visita" size={20} color={UI.action} />
              <Text style={styles.summaryText}>{formatearProgramacion(dia, hora)}</Text>
            </View>
          )}

          {sinServidor && (
            <View style={styles.errorBox}>
              <Ionicons name="construct-outline" size={20} color="#B42318" />
              <Text style={styles.errorText}>
                La agenda de visitas todavía no está instalada en el servidor.
                Podrás programar en cuanto el equipo de backend la publique.
              </Text>
            </View>
          )}

          {!!error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={20} color="#B42318" />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.primaryButton, (!dia || guardando || sinCambios || sinServidor) && { opacity: 0.55 }]}
            onPress={guardar}
            disabled={!dia || guardando || sinCambios || sinServidor}
            accessibilityRole="button"
          >
            {guardando ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text style={styles.primaryText}>
                {reprogramar ? "Guardar nueva programación" : "Programar visita"}
              </Text>
            )}
          </TouchableOpacity>

          <View style={styles.info}>
            <Ionicons name="information-circle-outline" size={18} color={UI.gray} />
            <Text style={styles.infoText}>
              El dueño del meliponario verá el día y la hora en su app. Por ahora
              KaabMap no envía correo, SMS ni notificación push automática.
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}


const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.cream },
  scroll: { paddingBottom: 100 },
  inner: { paddingHorizontal: 20 },

  actualChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: "#FFFFFF22",
  },
  actualText: { color: "white", fontWeight: "800", fontSize: 13 },

  card: {
    marginTop: 16,
    padding: 14,
    borderRadius: 22,
    backgroundColor: "white",
    boxShadow: UI.shadow,
  },
  monthRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  monthText: { fontSize: 17, fontWeight: "900", color: UI.green },
  week: { flexDirection: "row", marginTop: 12 },
  weekDay: { flex: 1, textAlign: "center", fontSize: 12, fontWeight: "800", color: UI.gray },
  grid: { flexDirection: "row", flexWrap: "wrap", marginTop: 4 },
  cell: { width: `${100 / 7}%`, height: 46, alignItems: "center", justifyContent: "center" },
  dayCircle: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  dayToday: { borderWidth: 1.5, borderColor: UI.action },
  dayActive: { backgroundColor: UI.action, borderColor: UI.action },
  dayText: { fontSize: 15, fontWeight: "700", color: UI.green },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#E4A916", marginTop: 1 },
  legend: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },
  legendText: { fontSize: 12, color: UI.gray },

  dayBox: { marginTop: 12, padding: 12, borderRadius: 16, backgroundColor: "#FFF6DF" },
  dayBoxTitle: { fontWeight: "900", color: "#926000", marginBottom: 4 },
  dayBoxText: { color: UI.text, lineHeight: 20 },

  label: { marginTop: 18, marginBottom: 8, fontSize: 15, fontWeight: "900", color: UI.green },
  hours: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  hour: {
    minWidth: 68,
    height: 38,
    borderRadius: 19,
    backgroundColor: "white",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    boxShadow: UI.shadow,
  },
  hourWide: { minWidth: 150 },
  hourBusy: { backgroundColor: "#FFF0CE" },
  hourActive: { backgroundColor: UI.action },
  hourText: { fontWeight: "800", color: UI.green, fontSize: 13 },

  textarea: {
    minHeight: 84,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: UI.border,
    backgroundColor: "white",
    padding: 12,
    color: UI.text,
    textAlignVertical: "top",
  },
  hint: { marginTop: 6, fontSize: 12, color: UI.gray },

  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 18,
    padding: 14,
    borderRadius: 18,
    backgroundColor: "#E7F0E8",
  },
  summaryText: { flex: 1, fontSize: 16, fontWeight: "900", color: UI.action },

  errorBox: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    marginTop: 14,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#FDECEC",
  },
  errorText: { flex: 1, color: "#B42318", lineHeight: 19 },

  primaryButton: {
    marginTop: 18,
    height: 54,
    borderRadius: 27,
    backgroundColor: UI.action,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: UI.shadowStrong,
  },
  primaryText: { color: "white", fontSize: 16, fontWeight: "900" },

  info: { flexDirection: "row", gap: 8, marginTop: 14, alignItems: "flex-start" },
  infoText: { flex: 1, fontSize: 12, lineHeight: 18, color: UI.gray },
});
