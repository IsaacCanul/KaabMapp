import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import ModernHeader, { UI } from "../../components/ModernHeader";
import BeeIcon from "../../components/BeeIcons";
import { agendaRequest, bandejaRevisionesRequest, misZonasRequest } from "../../services/coordinacionApi";
import { Estado, s } from "./coordShared";

const MENU = [
  { ruta: "CoordVisitas", icono: "caja", titulo: "Visitas", sub: "Agenda por zona y asignación de visitas" },
  { ruta: "CoordCalendario", icono: "visita", titulo: "Calendario", sub: "Visitas con día y hora programados" },
  { ruta: "CoordRevisiones", icono: "lupa", titulo: "Revisiones técnicas", sub: "Fichas enviadas por los trabajadores" },
  { ruta: "CoordGrupos", icono: "panal", titulo: "Mis grupos", sub: "Zona de cada grupo y su roster" },
  { ruta: "CoordDashboard", icono: "frasco", titulo: "Reportes", sub: "Dashboard con gráficas y exportación a PDF" },
];

/*
 * Inicio del coordinador de campo: indicadores calculados con lo que
 * devuelven sus propias RPC (agenda y bandeja), sin descargar todo.
 */
export default function CoordResumenScreen({ navigation }) {
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [rev, setRev] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let activo = true;
      setError("");
      Promise.allSettled([misZonasRequest(), agendaRequest(), bandejaRevisionesRequest()]).then(
        ([zonas, agenda, bandeja]) => {
          if (!activo) return;
          const a = agenda.status === "fulfilled" ? agenda.value : [];
          setDatos({
            zonas: zonas.status === "fulfilled" ? zonas.value : [],
            primeras: a.filter((m) => m.estado_tecnico === "primera_visita_pendiente").length,
            verificados: a.filter((m) => m.estado_tecnico === "verificado" || m.verificado_tecnicamente).length,
            porRevisar: bandeja.status === "fulfilled" ? bandeja.value.length : null,
          });
          const fallo = [agenda, bandeja].find((r) => r.status === "rejected");
          if (fallo) setError(fallo.reason?.message ?? "No se pudo cargar todo el resumen.");
          setCargando(false);
        }
      );
      return () => {
        activo = false;
      };
    }, [rev])
  );

  const kpis = [
    [datos?.zonas.length ?? "—", "Zonas a tu cargo"],
    [datos?.primeras ?? "—", "Primeras visitas pendientes"],
    [datos?.porRevisar ?? "—", "Fichas por revisar"],
    [datos?.verificados ?? "—", "Verificados técnicamente"],
  ];

  return (
    <View style={s.screen}>
      <ScrollView
        contentContainerStyle={s.scroll}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => setRev((n) => n + 1)} />}
      >
        <ModernHeader
          eyebrow="COORDINACIÓN DE CAMPO"
          title="Resumen"
          subtitle={
            datos?.zonas.length ? `Zonas: ${datos.zonas.map((z) => z.nombre).join(", ")}` : "Tus zonas, visitas y revisiones."
          }
          actions={[{ icon: "refresh", label: "Actualizar", onPress: () => setRev((n) => n + 1) }]}
          overlap
        />

        <View style={st.kpis}>
          {kpis.map(([n, l]) => (
            <View key={l} style={st.kpi}>
              <Text style={st.kpiN}>{n}</Text>
              <Text style={st.kpiL}>{l}</Text>
            </View>
          ))}
        </View>

        <View style={s.inner}>
          <Estado cargando={cargando && !datos} error={error} onReintentar={() => setRev((n) => n + 1)} />

          {MENU.map((m) => (
            <TouchableOpacity
              key={m.ruta}
              style={[s.card, st.menu]}
              onPress={() => navigation.navigate(m.ruta)}
              accessibilityRole="button"
              activeOpacity={0.85}
            >
              <View style={st.icono}>
                <BeeIcon name={m.icono} size={28} color={UI.action} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.titulo}>{m.titulo}</Text>
                <Text style={s.sub}>{m.sub}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={UI.gray} />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginHorizontal: 20, marginTop: -30 },
  kpi: { flexBasis: "47%", flexGrow: 1, padding: 14, borderRadius: 20, backgroundColor: "white", boxShadow: UI.shadowStrong },
  kpiN: { color: UI.green, fontSize: 24, fontWeight: "900" },
  kpiL: { color: UI.gray, fontSize: 12, fontWeight: "800", marginTop: 2 },
  menu: { flexDirection: "row", alignItems: "center", gap: 12 },
  icono: { width: 52, height: 52, borderRadius: 16, backgroundColor: UI.soft, alignItems: "center", justifyContent: "center" },
});
