import React, { useCallback, useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import ModernHeader, { UI } from "../../components/ModernHeader";
import FilterSelect from "../../components/FilterSelect";
import { ETAPAS, agendaRequest } from "../../services/coordinacionApi";
import { TIPOS_VISITA, formatearProgramacion } from "../../services/fichaTecnicaApi";
import { Chip, Estado, s } from "./coordShared";

const sinAcentos = (t) =>
  String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/*
 * Agenda territorial: meliponarios con registro básico aprobado
 * dentro de las zonas y grupos del coordinador, por etapa técnica.
 */
export default function CoordVisitasScreen({ navigation }) {
  const [agenda, setAgenda] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [rev, setRev] = useState(0);
  const [zona, setZona] = useState("");
  const [etapa, setEtapa] = useState("");
  const [buscar, setBuscar] = useState("");

  useFocusEffect(
    useCallback(() => {
      let activo = true;
      setCargando(true);
      setError("");
      agendaRequest()
        .then((d) => activo && setAgenda(d))
        .catch((e) => activo && setError(e?.message ?? "No se pudo cargar la agenda."))
        .finally(() => activo && setCargando(false));
      return () => {
        activo = false;
      };
    }, [rev])
  );

  const zonas = useMemo(() => {
    const m = new Map();
    for (const a of agenda) if (a.zona_id) m.set(a.zona_id, a.zona_nombre || "Zona");
    return [...m.entries()];
  }, [agenda]);

  const visibles = useMemo(() => {
    const q = sinAcentos(buscar);
    return agenda.filter(
      (a) =>
        (!zona || String(a.zona_id) === String(zona)) &&
        (!etapa || a.estado_tecnico === etapa) &&
        (!q || sinAcentos(`${a.nombre} ${a.localidad}`).includes(q))
    );
  }, [agenda, zona, etapa, buscar]);

  return (
    <View style={s.screen}>
      <ScrollView
        contentContainerStyle={s.scroll}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => setRev((n) => n + 1)} />}
      >
        <ModernHeader
          eyebrow="COORDINACIÓN · VISITAS"
          title="Agenda de visitas"
          subtitle="Asigna a un trabajador de tu grupo. El día y la hora los programa el trabajador."
          onBack={() => navigation.goBack()}
        />

        <View style={s.inner}>
          <View style={st.search}>
            <Ionicons name="search-outline" size={18} color={UI.gray} />
            <TextInput
              style={st.searchInput}
              value={buscar}
              onChangeText={setBuscar}
              placeholder="Buscar meliponario o localidad"
              placeholderTextColor={UI.gray}
            />
          </View>
          <View style={st.filtros}>
            <FilterSelect
              style={{ flex: 1 }}
              label="Zona"
              icon="bee:panal"
              value={zona}
              onChange={setZona}
              options={[{ value: "", label: "Todas" }, ...zonas.map(([value, label]) => ({ value, label }))]}
            />
            <FilterSelect
              style={{ flex: 1 }}
              label="Etapa"
              icon="bee:lupa"
              value={etapa}
              onChange={setEtapa}
              options={[
                { value: "", label: "Todas" },
                ...Object.entries(ETAPAS).map(([value, e]) => ({
                  value,
                  label: e.label,
                  count: agenda.filter((a) => a.estado_tecnico === value).length,
                })),
              ]}
            />
          </View>

          <Estado
            cargando={cargando && !agenda.length}
            error={error}
            onReintentar={() => setRev((n) => n + 1)}
            vacio={!cargando && !error && !visibles.length ? "No hay meliponarios con esos filtros." : ""}
          />

          {visibles.map((a) => {
            const e = ETAPAS[a.estado_tecnico] ?? { label: a.estado_tecnico ?? "Sin etapa" };
            const activa = Boolean(a.asignacion_activa_id);
            return (
              <View key={String(a.meliponario_id)} style={s.card}>
                <Text style={s.titulo}>{a.nombre || "Meliponario"}</Text>
                <Text style={s.sub}>
                  {[a.localidad, a.zona_nombre].filter(Boolean).join(" · ")}
                </Text>
                <View style={s.fila}>
                  <Chip texto={e.label} bg={e.bg} fg={e.fg} />
                </View>

                {activa && (
                  <Text style={s.meta}>
                    {TIPOS_VISITA[a.tipo_visita_actual] ?? "Visita técnica"} · {a.trabajador_actual || "Trabajador"}
                    {"\n"}
                    {a.fecha_programada
                      ? formatearProgramacion(a.fecha_programada, a.hora_programada)
                      : "Pendiente de que el trabajador asigne día y hora"}
                  </Text>
                )}

                <View style={st.acciones}>
                  {!activa && a.puede_programar && (
                    <TouchableOpacity
                      style={[s.boton, { flex: 1 }]}
                      onPress={() => navigation.navigate("CoordAsignar", { meliponario: a })}
                      accessibilityRole="button"
                    >
                      <Ionicons name="person-add-outline" size={18} color="white" />
                      <Text style={s.botonText}>Asignar visita</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[s.botonSuave, { flex: 1 }]}
                    onPress={() => navigation.navigate("CoordHistorial", { meliponario: a })}
                    accessibilityRole="button"
                  >
                    <Ionicons name="time-outline" size={18} color={UI.action} />
                    <Text style={s.botonSuaveText}>Historial</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 14,
    minHeight: 46,
    borderRadius: 23,
    backgroundColor: "white",
    boxShadow: UI.shadow,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 14, color: UI.green, paddingVertical: 10, outlineStyle: "none" },
  filtros: { flexDirection: "row", gap: 8, marginTop: 10 },
  acciones: { flexDirection: "row", gap: 8, alignItems: "flex-end" },
});
