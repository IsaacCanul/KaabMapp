import React, { useEffect, useState } from "react";
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import ModernHeader, { UI } from "../../components/ModernHeader";
import PhotoViewer from "../../components/PhotoViewer";
import { abrirRevisionRequest, resolverRevisionRequest } from "../../services/coordinacionApi";
import { CAMPOS_MONITOREO } from "../../services/evidenciasVisitaApi";
import { PREGUNTAS, TIPOS_VISITA } from "../../services/fichaTecnicaApi";
import { Estado, aviso, confirmar, fecha, s } from "./coordShared";

// Todas las opciones marcadas; el texto de «Otro» va aparte.
function respuesta(p, r) {
  if (!r) return { texto: "—" };
  if (p.tipo === "sino") return { texto: r.valor === true ? "Sí" : r.valor === false ? "No" : "—" };
  const marcadas = (r.seleccion ?? []).map((v) => p.opciones?.find((o) => o.value === v)?.label ?? v);
  return { texto: marcadas.length ? marcadas.join(", ") : "—", otro: r.seleccion?.includes("otro") ? r.otro : "" };
}

/*
 * Revisión de una ficha técnica: se reclama, se muestra completa en
 * solo lectura (ficha, monitoreo y fotos) y luego se decide:
 * aprobar o solicitar corrección (comentario de 10 a 2000 caracteres).
 */
export default function CoordRevisionDetalleScreen({ navigation, route }) {
  const r = route.params?.revision ?? {};
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [comentario, setComentario] = useState("");
  const [enviando, setEnviando] = useState(null);
  const [foto, setFoto] = useState(null);

  useEffect(() => {
    abrirRevisionRequest(r.visita_tecnica_id)
      .then(setDatos)
      .catch((e) => setError(e?.message ?? "No se pudo cargar la ficha."));
  }, [r.visita_tecnica_id]);

  const ficha = datos?.ficha;
  const fotos = Array.isArray(datos?.evidencias) ? datos.evidencias : [];
  const errorFotos = datos?.evidencias?.error;
  const largo = comentario.trim().length;
  const resolvible = ficha && ["enviada", "en_revision"].includes(ficha.estado);

  const decidir = async (decision) => {
    const aprobar = decision === "aprobar";
    const ok = await confirmar(
      aprobar ? "Aprobar ficha técnica" : "Solicitar corrección",
      aprobar
        ? "La ficha quedará aprobada. El sistema publicará el meliponario si cumple los demás requisitos."
        : "Tu comentario se enviará al trabajador para que corrija y reenvíe la ficha.",
      aprobar ? "Aprobar" : "Enviar"
    );
    if (!ok) return;
    setEnviando(decision);
    setError("");
    try {
      await resolverRevisionRequest(r.visita_tecnica_id, decision, comentario);
      aviso(aprobar ? "Ficha aprobada" : "Corrección solicitada", aprobar ? "Se registró la aprobación." : "El trabajador verá tu comentario.");
      navigation.goBack();
    } catch (e) {
      setError(e?.message ?? "No se pudo registrar la decisión.");
    } finally {
      setEnviando(null);
    }
  };

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <ModernHeader
          eyebrow="REVISIÓN TÉCNICA"
          title={r.nombre_meliponario ?? r.meliponario_nombre ?? "Meliponario"}
          subtitle={[r.localidad_nombre ?? r.localidad, TIPOS_VISITA[r.tipo_visita]].filter(Boolean).join(" · ")}
          onBack={() => navigation.goBack()}
        />

        <View style={s.inner}>
          <Estado cargando={!datos && !error} error={!datos ? error : ""} />

          {ficha && (
            <>
              <Text style={s.seccion}>Especies observadas</Text>
              <View style={s.card}>
                {ficha.especies.length ? (
                  ficha.especies.map((e) => (
                    <View key={e.especie_id} style={s.dato}>
                      <Text style={s.datoLabel}>
                        {e.nombre}
                        {e.nombre_cientifico ? `\n${e.nombre_cientifico}` : ""}
                      </Text>
                      <Text style={s.datoValor}>
                        {e.cantidad_cajas} cajas · {e.cantidad_jobones} hobones
                      </Text>
                    </View>
                  ))
                ) : (
                  <Text style={s.meta}>Sin especies.</Text>
                )}
              </View>

              <Text style={s.seccion}>Cuestionario</Text>
              <View style={s.card}>
                {PREGUNTAS.map((p) => {
                  const res = respuesta(p, ficha.respuestas[p.id]);
                  return (
                    <View key={p.id} style={s.dato}>
                      <Text style={s.datoLabel}>{p.titulo}</Text>
                      <Text style={s.datoValor}>
                        {res.texto}
                        {res.otro ? `\nOtro: ${res.otro}` : ""}
                      </Text>
                    </View>
                  );
                })}
                <View style={s.dato}>
                  <Text style={s.datoLabel}>Observaciones generales</Text>
                  <Text style={s.datoValor}>{ficha.observaciones || "—"}</Text>
                </View>
              </View>

              <Text style={s.seccion}>Monitoreo de la visita</Text>
              <View style={s.card}>
                {CAMPOS_MONITOREO.map((c) => (
                  <View key={c.id} style={s.dato}>
                    <Text style={s.datoLabel}>{c.titulo}</Text>
                    <Text style={s.datoValor}>{datos.monitoreo?.[c.id] || "—"}</Text>
                  </View>
                ))}
              </View>

              <Text style={s.seccion}>Fotografías ({fotos.length})</Text>
              {errorFotos ? (
                <Estado error={errorFotos} />
              ) : fotos.length ? (
                <View style={st.fotos}>
                  {fotos.map((f, i) => (
                    <TouchableOpacity key={String(f.id)} onPress={() => setFoto(i)} accessibilityLabel={`Ver fotografía ${i + 1}`}>
                      {f.uri ? (
                        <Image source={{ uri: f.uri }} style={st.foto} />
                      ) : (
                        <View style={[st.foto, st.fotoVacia]}>
                          <Ionicons name="image-outline" size={22} color={UI.gray} />
                        </View>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              ) : (
                <Text style={s.meta}>El trabajador no subió fotografías.</Text>
              )}

              {ficha.revisiones?.length > 0 && (
                <>
                  <Text style={s.seccion}>Revisiones anteriores</Text>
                  {ficha.revisiones.map((rv, i) => (
                    <View key={i} style={s.card}>
                      <Text style={s.titulo}>
                        {rv.decision === "aprobar" ? "Aprobada" : "Corrección solicitada"} · {fecha(rv.fecha_revision)}
                      </Text>
                      <Text style={s.meta}>{rv.comentario}</Text>
                    </View>
                  ))}
                </>
              )}

              <Text style={s.seccion}>Decisión</Text>
              {resolvible ? (
                <>
                  <TextInput
                    style={s.input}
                    value={comentario}
                    onChangeText={setComentario}
                    multiline
                    maxLength={2000}
                    placeholder="Comentario para el trabajador (obligatorio)..."
                  />
                  <Text style={s.meta}>{largo}/2000 · mínimo 10 caracteres</Text>
                  <Estado error={error} />
                  <TouchableOpacity
                    style={[s.boton, (largo < 10 || enviando) && { opacity: 0.5 }]}
                    disabled={largo < 10 || Boolean(enviando)}
                    onPress={() => decidir("aprobar")}
                    accessibilityRole="button"
                  >
                    {enviando === "aprobar" ? <ActivityIndicator color="white" /> : (
                      <>
                        <Ionicons name="checkmark-circle-outline" size={18} color="white" />
                        <Text style={s.botonText}>Aprobar</Text>
                      </>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[s.botonSuave, { borderColor: "#B42318" }, (largo < 10 || enviando) && { opacity: 0.5 }]}
                    disabled={largo < 10 || Boolean(enviando)}
                    onPress={() => decidir("solicitar_correccion")}
                    accessibilityRole="button"
                  >
                    {enviando === "solicitar_correccion" ? <ActivityIndicator color="#B42318" /> : (
                      <>
                        <Ionicons name="return-down-back-outline" size={18} color="#B42318" />
                        <Text style={[s.botonSuaveText, { color: "#B42318" }]}>Solicitar corrección</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </>
              ) : (
                <Text style={s.meta}>Esta ficha ya no está pendiente de revisión.</Text>
              )}
            </>
          )}
        </View>
      </ScrollView>

      <PhotoViewer
        visible={foto !== null}
        photos={fotos.map((f) => f.uri).filter(Boolean)}
        initialIndex={foto ?? 0}
        onClose={() => setFoto(null)}
      />
    </View>
  );
}

const st = StyleSheet.create({
  fotos: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  foto: { width: 100, height: 100, borderRadius: 14, backgroundColor: "#EEE" },
  fotoVacia: { alignItems: "center", justifyContent: "center" },
});
