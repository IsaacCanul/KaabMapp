import React, { useCallback, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import ModernHeader, { UI } from "../../components/ModernHeader";
import { calendarioRequest } from "../../services/coordinacionApi";
import { TIPOS_VISITA, aFechaTexto, deFechaTexto } from "../../services/fichaTecnicaApi";
import { Chip, Estado, s, textoAsignacion, textoFicha } from "./coordShared";

const tituloMes = (d) => {
  const t = d.toLocaleDateString("es-MX", { month: "long", year: "numeric" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

const tituloDia = (f) => {
  const d = deFechaTexto(f);
  const t = d.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/*
 * Calendario del coordinador (consulta): visitas que los trabajadores
 * ya programaron. Se pide un mes a la vez (máximo 63 días por consulta).
 */
export default function CoordCalendarioScreen({ navigation }) {
  const [mes, setMes] = useState(() => {
    const h = new Date();
    return new Date(h.getFullYear(), h.getMonth(), 1);
  });
  const [visitas, setVisitas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [rev, setRev] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let activo = true;
      setCargando(true);
      setError("");
      const inicio = aFechaTexto(mes);
      const fin = aFechaTexto(new Date(mes.getFullYear(), mes.getMonth() + 1, 0));
      calendarioRequest(inicio, fin)
        .then((d) => activo && setVisitas(d))
        .catch((e) => activo && setError(e?.message ?? "No se pudo cargar el calendario."))
        .finally(() => activo && setCargando(false));
      return () => {
        activo = false;
      };
    }, [mes, rev])
  );

  const porDia = useMemo(() => {
    const m = new Map();
    for (const v of visitas) m.set(v.fecha_programada, [...(m.get(v.fecha_programada) ?? []), v]);
    return [...m.entries()];
  }, [visitas]);

  const mover = (n) => setMes((d) => new Date(d.getFullYear(), d.getMonth() + n, 1));

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={s.scroll}>
        <ModernHeader
          eyebrow="COORDINACIÓN · CALENDARIO"
          title="Calendario de visitas"
          subtitle="Solo consulta: el día y la hora los programa cada trabajador."
          onBack={() => navigation.goBack()}
        />

        <View style={s.inner}>
          <View style={[s.card, st.mes]}>
            <TouchableOpacity onPress={() => mover(-1)} accessibilityLabel="Mes anterior" hitSlop={10}>
              <Ionicons name="chevron-back" size={24} color={UI.green} />
            </TouchableOpacity>
            <Text style={st.mesText}>{tituloMes(mes)}</Text>
            <TouchableOpacity onPress={() => mover(1)} accessibilityLabel="Mes siguiente" hitSlop={10}>
              <Ionicons name="chevron-forward" size={24} color={UI.green} />
            </TouchableOpacity>
          </View>

          <Estado
            cargando={cargando}
            error={error}
            onReintentar={() => setRev((n) => n + 1)}
            vacio={!cargando && !error && !visitas.length ? "No hay visitas programadas este mes." : ""}
          />

          {!cargando &&
            porDia.map(([dia, lista]) => (
              <View key={dia}>
                <Text style={s.seccion}>{tituloDia(dia)}</Text>
                {lista.map((v) => (
                  <View key={String(v.asignacion_id)} style={s.card}>
                    <View style={st.filaHora}>
                      <Text style={st.hora}>{v.hora_programada ? String(v.hora_programada).slice(0, 5) : "Hora por confirmar"}</Text>
                      <Chip texto={TIPOS_VISITA[v.tipo_visita] ?? "Visita técnica"} bg={UI.soft} fg={UI.action} />
                    </View>
                    <Text style={[s.titulo, { marginTop: 6 }]}>{v.nombre_meliponario || "Meliponario"}</Text>
                    <Text style={s.sub}>{[v.localidad_nombre, v.trabajador_nombre].filter(Boolean).join(" · ")}</Text>
                    {!!v.motivo_asignacion && <Text style={s.meta}>{v.motivo_asignacion}</Text>}
                    <Text style={s.meta}>
                      Asignación: {textoAsignacion(v.estado_asignacion)} · Ficha: {textoFicha(v.estado_formulario)}
                    </Text>
                  </View>
                ))}
              </View>
            ))}
        </View>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  mes: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 16 },
  mesText: { color: UI.green, fontSize: 17, fontWeight: "900" },
  filaHora: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  hora: { color: UI.action, fontSize: 18, fontWeight: "900" },
});
