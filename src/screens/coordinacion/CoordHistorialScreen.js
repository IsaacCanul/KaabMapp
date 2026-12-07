import React, { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";

import ModernHeader from "../../components/ModernHeader";
import { historialMeliponarioRequest } from "../../services/coordinacionApi";
import { TIPOS_VISITA, formatearProgramacion } from "../../services/fichaTecnicaApi";
import { Estado, fecha, fechaHora, s, textoAsignacion, textoFicha } from "./coordShared";

// Historial de solo lectura: visitas técnicas y cambios de día/hora.
export default function CoordHistorialScreen({ navigation, route }) {
  const m = route.params?.meliponario ?? {};
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    historialMeliponarioRequest(m.meliponario_id)
      .then(setDatos)
      .catch((e) => setError(e?.message ?? "No se pudo cargar el historial."));
  }, [m.meliponario_id]);

  const horario = (f, h) => (f ? formatearProgramacion(f, h) : "Sin fecha");

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={s.scroll}>
        <ModernHeader
          eyebrow="HISTORIAL"
          title={m.nombre || "Meliponario"}
          subtitle={[m.localidad, m.zona_nombre].filter(Boolean).join(" · ")}
          onBack={() => navigation.goBack()}
        />
        <View style={s.inner}>
          <Estado cargando={!datos && !error} error={error} />

          {datos && (
            <>
              <Text style={s.seccion}>Visitas técnicas</Text>
              {!datos.visitas.length && <Text style={s.vacio}>Sin visitas registradas.</Text>}
              {datos.visitas.map((v) => (
                <View key={String(v.asignacion_id)} style={s.card}>
                  <Text style={s.titulo}>{TIPOS_VISITA[v.tipo_visita] ?? "Visita técnica"}</Text>
                  <Text style={s.sub}>{v.trabajador_nombre || "Trabajador"} · asignada el {fecha(v.fecha_asignacion)}</Text>
                  {!!v.motivo_asignacion && <Text style={s.meta}>{v.motivo_asignacion}</Text>}
                  <Text style={s.meta}>
                    Asignación: {textoAsignacion(v.estado_asignacion)} · Ficha: {textoFicha(v.estado_formulario)}
                    {v.fecha_envio ? ` · enviada ${fecha(v.fecha_envio)}` : ""}
                    {v.fecha_aprobacion ? ` · aprobada ${fecha(v.fecha_aprobacion)}` : ""}
                  </Text>
                </View>
              ))}

              <Text style={s.seccion}>Cambios de día y hora</Text>
              {!datos.horarios.length && <Text style={s.vacio}>Sin programaciones registradas.</Text>}
              {datos.horarios.map((h, i) => (
                <View key={`${h.asignacion_id}-${i}`} style={s.card}>
                  <Text style={s.titulo}>
                    {h.fecha_anterior ? "Reprogramación" : "Programación inicial"}
                  </Text>
                  <Text style={s.sub}>
                    {h.fecha_anterior ? `${horario(h.fecha_anterior, h.hora_anterior)} → ` : ""}
                    {horario(h.fecha_nueva, h.hora_nueva)}
                  </Text>
                  <Text style={s.meta}>
                    {h.actor_nombre || h.trabajador_nombre || "—"} · {fechaHora(h.fecha_cambio)}
                    {h.motivo ? `\n${h.motivo}` : ""}
                  </Text>
                </View>
              ))}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
