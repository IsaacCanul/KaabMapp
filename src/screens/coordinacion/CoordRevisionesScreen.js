import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import ModernHeader, { UI } from "../../components/ModernHeader";
import { bandejaRevisionesRequest } from "../../services/coordinacionApi";
import { TIPOS_VISITA } from "../../services/fichaTecnicaApi";
import { Chip, Estado, fecha, s } from "./coordShared";

const ESTADO = {
  enviada: ["Enviada · por revisar", "#E7F0FB", "#1F5FAD"],
  en_revision: ["En revisión", "#EDE7FB", "#5B3FB0"],
  correccion: ["Corrección solicitada", "#FCE9E7", "#B42318"],
  aprobada: ["Aprobada", "#E5F3DF", "#257849"],
};

// Bandeja de fichas técnicas enviadas por los trabajadores.
export default function CoordRevisionesScreen({ navigation }) {
  const [lista, setLista] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [rev, setRev] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let activo = true;
      setCargando(true);
      setError("");
      bandejaRevisionesRequest()
        .then((d) => activo && setLista(d))
        .catch((e) => activo && setError(e?.message ?? "No se pudo cargar la bandeja."))
        .finally(() => activo && setCargando(false));
      return () => {
        activo = false;
      };
    }, [rev])
  );

  return (
    <View style={s.screen}>
      <ScrollView
        contentContainerStyle={s.scroll}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => setRev((n) => n + 1)} />}
      >
        <ModernHeader
          eyebrow="COORDINACIÓN · REVISIONES"
          title="Revisiones técnicas"
          subtitle="Revisa la ficha, el monitoreo y las fotos antes de decidir."
          onBack={() => navigation.goBack()}
        />
        <View style={s.inner}>
          <Estado
            cargando={cargando && !lista.length}
            error={error}
            onReintentar={() => setRev((n) => n + 1)}
            vacio={!cargando && !error && !lista.length ? "No hay fichas por revisar." : ""}
          />

          {lista.map((f, i) => {
            const id = f.visita_tecnica_id ?? f.id;
            const est = ESTADO[f.estado ?? f.estado_formulario] ?? [f.estado ?? "Enviada", "#F1EFE7", UI.gray];
            const trabajador = f.trabajador_nombre ?? [f.trabajador_nombres ?? f.nombre_trabajador, f.trabajador_apellidos].filter(Boolean).join(" ");
            return (
              <TouchableOpacity
                key={String(id ?? i)}
                style={s.card}
                onPress={() => navigation.navigate("CoordRevisionDetalle", { revision: { ...f, visita_tecnica_id: id } })}
                accessibilityRole="button"
                activeOpacity={0.85}
              >
                <Text style={s.titulo}>{f.nombre_meliponario ?? f.meliponario_nombre ?? "Meliponario"}</Text>
                <Text style={s.sub}>
                  {[f.localidad_nombre ?? f.localidad, trabajador].filter(Boolean).join(" · ")}
                </Text>
                <View style={s.fila}>
                  <Chip texto={est[0]} bg={est[1]} fg={est[2]} />
                  {!!f.tipo_visita && <Chip texto={TIPOS_VISITA[f.tipo_visita] ?? f.tipo_visita} bg={UI.soft} fg={UI.action} />}
                </View>
                <View style={[s.fila, { justifyContent: "space-between" }]}>
                  <Text style={s.meta}>Enviada el {fecha(f.fecha_envio ?? f.fecha_actualizacion)}</Text>
                  <Ionicons name="chevron-forward" size={18} color={UI.gray} />
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}
