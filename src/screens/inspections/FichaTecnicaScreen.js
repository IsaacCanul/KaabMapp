import React, { useCallback, useEffect, useRef, useState } from "react";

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

import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import {
  formatearFechaHora,
  guardarBorradorFicha,
  guardarFichaTecnicaRequest,
  leerBorradorFicha,
  leerVerificacionLocal,
  obtenerFichaTecnicaRequest,
  preguntasVisibles,
  validarFicha,
} from "../../services/fichaTecnicaApi";
import { abrirParaVerificacionRequest } from "../../services/edicionAprobadosApi";
import { useMeliponarioDraft } from "../../context/MeliponarioDraftContext";
import { COLORS, formatearFecha } from "./inspectionsShared";


function aviso(titulo, mensaje) {
  if (Platform.OS === "web") {
    globalThis.alert?.(`${titulo}\n\n${mensaje}`);
  } else {
    Alert.alert(titulo, mensaje);
  }
}


/* =========================================
   UNA PREGUNTA
========================================= */

function Pregunta({ numero, pregunta, valor, onChange }) {
  const seleccion = valor?.seleccion ?? [];
  const multiple = pregunta.tipo === "multiple";

  const alternar = (opcion) => {
    let nueva;

    if (!multiple) {
      nueva = [opcion.value];
    } else if (seleccion.includes(opcion.value)) {
      nueva = seleccion.filter((v) => v !== opcion.value);
    } else if (opcion.exclusiva) {
      nueva = [opcion.value];
    } else {
      // Una opción normal quita las exclusivas («Ninguna», etc.).
      const exclusivas = pregunta.opciones
        .filter((o) => o.exclusiva)
        .map((o) => o.value);
      nueva = [
        ...seleccion.filter((v) => !exclusivas.includes(v)),
        opcion.value,
      ];
    }

    onChange({ ...valor, seleccion: nueva });
  };

  return (
    <View style={styles.card}>
      <Text style={styles.qNumber}>Pregunta {numero}</Text>
      <Text style={styles.qTitle}>{pregunta.titulo}</Text>
      <Text style={styles.qHelp}>
        {multiple ? "Puedes marcar más de una opción." : "Elige una opción."}
      </Text>

      {pregunta.opciones.map((opcion) => {
        const activa = seleccion.includes(opcion.value);

        return (
          <View key={opcion.value}>
            <TouchableOpacity
              style={[styles.option, activa && styles.optionActive]}
              onPress={() => alternar(opcion)}
              accessibilityRole={multiple ? "checkbox" : "radio"}
              accessibilityState={{ checked: activa }}
            >
              <Ionicons
                name={
                  multiple
                    ? activa ? "checkbox" : "square-outline"
                    : activa ? "radio-button-on" : "radio-button-off"
                }
                size={22}
                color={COLORS.primary}
              />
              <Text style={styles.optionText}>{opcion.label}</Text>
            </TouchableOpacity>

            {opcion.otro && activa && (
              <TextInput
                style={styles.otroInput}
                value={valor?.otro ?? ""}
                onChangeText={(texto) => onChange({ ...valor, otro: texto })}
                placeholder="Escribe cuál"
                placeholderTextColor={COLORS.gray}
                maxLength={300}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}


/* =========================================
   PANTALLA
========================================= */

export default function FichaTecnicaScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  // Visita asignada por el coordinador de campo (mis_visitas_tecnicas_asignadas).
  const meliponario = route.params?.visita ?? {};
  const asignacionId = meliponario.asignacion_id;
  // Validación del coordinador: aprobada = ya no se modifica.
  const fichaAprobada = meliponario.estado_ficha === "aprobada";
  const fichaDevuelta = meliponario.estado_ficha === "devuelta";
  // Vista previa en desarrollo: se puede llenar, pero no se envía.
  const ejemplo = Boolean(meliponario.ejemplo);

  const [respuestas, setRespuestas] = useState({});
  const [observaciones, setObservaciones] = useState("");
  const [cargando, setCargando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [origen, setOrigen] = useState("");
  const [verificacion, setVerificacion] = useState(null);
  const [abriendo, setAbriendo] = useState(false);
  const [errorVerif, setErrorVerif] = useState("");
  const [fotosSubidas, setFotosSubidas] = useState(null);
  const { replaceDraft } = useMeliponarioDraft();
  const listo = useRef(false);

  // Al volver del formulario de verificación, leer lo que se guardó.
  useFocusEffect(
    useCallback(() => {
      let activo = true;
      leerVerificacionLocal(asignacionId).then((v) => activo && setVerificacion(v));
      return () => {
        activo = false;
      };
    }, [asignacionId])
  );

  // Abre los datos del meliponario en el formulario del registro.
  // Si ya había una verificación a medias, se continúa desde ahí.
  const abrirVerificacion = async () => {
    if (abriendo) return;
    setAbriendo(true);
    setErrorVerif("");

    try {
      const draft = verificacion?.draft ?? (await abrirParaVerificacionRequest(meliponario));

      if (draft.latitude == null || draft.longitude == null) {
        throw new Error(
          "No se recuperaron las coordenadas del meliponario. Para no " +
          "sobrescribir la ubicación, no se abrirá la verificación."
        );
      }

      replaceDraft(draft);
      navigation.navigate("RegisterStep1");
    } catch (e) {
      setErrorVerif(e?.message ?? "No se pudieron abrir los datos del meliponario.");
    } finally {
      setAbriendo(false);
    }
  };

  // Carga: primero el borrador del teléfono; si no hay, la ficha ya enviada.
  useEffect(() => {
    let activo = true;

    (async () => {
      const borrador = await leerBorradorFicha(asignacionId);

      if (borrador) {
        if (!activo) return;
        setRespuestas(borrador.respuestas ?? {});
        setObservaciones(borrador.observaciones ?? "");
        setOrigen("Continúas el borrador guardado en este teléfono.");
      } else if (meliponario.ficha_id) {
        try {
          const ficha = await obtenerFichaTecnicaRequest(asignacionId);
          if (!activo || !ficha) return;
          setRespuestas(ficha.respuestas);
          setObservaciones(ficha.observaciones);
          setOrigen(
            `Ficha enviada el ${formatearFecha(ficha.fechaInspeccion)}. ` +
            "Si la cambias, se reemplaza."
          );
        } catch (e) {
          if (activo) setError(e?.message ?? "No se pudo cargar la ficha.");
        }
      }

      if (activo) {
        setCargando(false);
        listo.current = true;
      }
    })();

    return () => {
      activo = false;
    };
  }, [asignacionId, meliponario.ficha_id]);

  // Guarda el avance en el teléfono mientras se captura.
  useEffect(() => {
    if (!listo.current) return;
    guardarBorradorFicha(asignacionId, { respuestas, observaciones });
  }, [respuestas, observaciones, asignacionId]);

  const visibles = preguntasVisibles(respuestas);
  const contestadas = visibles.filter(
    (p) => respuestas[p.id]?.seleccion?.length
  ).length;

  const enviar = async () => {
    const problema = validarFicha(respuestas);

    if (!verificacion) {
      setError("Primero verifica los datos del meliponario (paso 1).");
      return;
    }

    if (problema) {
      setError(problema);
      return;
    }

    setEnviando(true);
    setError("");

    try {
      await guardarFichaTecnicaRequest(
        asignacionId,
        respuestas,
        observaciones,
        verificacion,
        { onPhotosProgress: (n, total) => setFotosSubidas(`${n} de ${total}`) }
      );
      aviso(
        "Ficha técnica enviada",
        verificacion.estado === "con_correcciones"
          ? "El coordinador de campo la validará. Tus correcciones se aplicarán al meliponario cuando la apruebe."
          : "El coordinador de campo la validará con los datos que verificaste."
      );
      navigation.goBack();
    } catch (e) {
      setError(
        (e?.message ?? "No se pudo enviar la ficha.") +
        " Tus respuestas siguen guardadas en este teléfono."
      );
    } finally {
      setEnviando(false);
      setFotosSubidas(null);
    }
  };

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
          <Text style={styles.topTitle}>ENCUESTA · FICHA TÉCNICA</Text>
        </View>
        <Text style={styles.heroTitle}>
        {meliponario.nombre_meliponario || "Meliponario"}
        </Text>
        <Text style={styles.heroMeta}>
        {meliponario.localidad_nombre || "Localidad no disponible"} ·
        Inspección presencial
        </Text>
      </View>

      {cargando ? (
        <ActivityIndicator size="large" color={COLORS.green} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">

          {ejemplo && (
            <View style={styles.note}>
              <Ionicons name="eye-outline" size={18} color={COLORS.green} />
              <Text style={styles.noteText}>
                Vista previa con un meliponario de ejemplo. Puedes llenar la
                encuesta para ver cómo queda; no se envía nada.
              </Text>
            </View>
          )}

          {fichaDevuelta && (
            <View style={styles.devuelta}>
              <Ionicons name="return-down-back-outline" size={20} color={COLORS.red} />
              <View style={{ flex: 1 }}>
                <Text style={styles.devueltaTitulo}>El coordinador devolvió la ficha</Text>
                <Text style={styles.devueltaTexto}>
                  {meliponario.comentario_coordinador || "Revisa los datos y vuelve a enviarla."}
                </Text>
              </View>
            </View>
          )}

          {fichaAprobada && (
            <View style={styles.note}>
              <Ionicons name="checkmark-circle" size={18} color={COLORS.green} />
              <Text style={styles.noteText}>
                El coordinador aprobó esta ficha. Ya no se puede modificar.
              </Text>
            </View>
          )}

          {/* AGENDA */}
          <View style={styles.agenda}>
            <Ionicons name="calendar-outline" size={20} color={COLORS.green} />
            <Text style={styles.agendaText}>
              {meliponario.fecha_visita
                ? `Visita agendada: ${formatearFechaHora(meliponario.fecha_visita)}`
                : "Visita sin agendar"}
            </Text>
            <TouchableOpacity
              onPress={() => navigation.navigate("AgendarVisita", { visita: meliponario })}
              disabled={ejemplo}
              accessibilityRole="button"
            >
              <Text style={styles.agendaLink}>
                {meliponario.fecha_visita ? "Reprogramar" : "Agendar"}
              </Text>
            </TouchableOpacity>
          </View>

          {/* PASO 1: VERIFICACIÓN */}
          <Text style={styles.stepTitle}>1. Verificación de datos</Text>
          <View style={styles.card}>
            <Text style={styles.qHelp}>
              Revisa en el lugar el nombre, la oferta, las fotos, la ubicación,
              las especies y los alojamientos. Si algo no coincide, corrígelo:
              se aplicará cuando el coordinador apruebe la ficha.
            </Text>

            <View
              style={[
                styles.verifState,
                {
                  backgroundColor: !verificacion
                    ? "#FFF0CE"
                    : verificacion.estado === "con_correcciones"
                      ? "#E7F0FB"
                      : "#E5F3DF",
                },
              ]}
            >
              <Ionicons
                name={verificacion ? "checkmark-circle" : "alert-circle-outline"}
                size={18}
                color={COLORS.green}
              />
              <Text style={styles.verifText}>
                {!verificacion
                  ? "Datos sin verificar"
                  : verificacion.estado === "con_correcciones"
                    ? "Verificado con correcciones (se aplican al aprobarse)"
                    : "Verificado: los datos son correctos"}
              </Text>
            </View>

            {!!errorVerif && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle-outline" size={20} color={COLORS.red} />
                <Text style={styles.errorText}>{errorVerif}</Text>
              </View>
            )}

            <TouchableOpacity
              style={[styles.outlineButton, (abriendo || fichaAprobada) && { opacity: 0.6 }]}
              onPress={abrirVerificacion}
              disabled={abriendo || fichaAprobada || ejemplo}
              accessibilityRole="button"
            >
              {abriendo ? (
                <ActivityIndicator color={COLORS.green} />
              ) : (
                <Text style={styles.outlineText}>
                  {verificacion ? "Revisar de nuevo" : "Verificar datos del meliponario"}
                </Text>
              )}
            </TouchableOpacity>
          </View>

          {/* PASO 2: CUESTIONARIO */}
          <Text style={styles.stepTitle}>2. Cuestionario técnico</Text>

          {!!origen && (
            <View style={styles.note}>
              <Ionicons name="information-circle-outline" size={18} color={COLORS.green} />
              <Text style={styles.noteText}>{origen}</Text>
            </View>
          )}

          <Text style={styles.progress}>
            {contestadas} de {visibles.length} preguntas respondidas
          </Text>

          {visibles.map((p, i) => (
            <Pregunta
              key={p.id}
              numero={i + 1}
              pregunta={p}
              valor={respuestas[p.id]}
              onChange={(v) => setRespuestas((r) => ({ ...r, [p.id]: v }))}
            />
          ))}

          <Text style={styles.label}>Observaciones (opcional)</Text>
          <TextInput
            style={styles.textArea}
            value={observaciones}
            onChangeText={setObservaciones}
            multiline
            textAlignVertical="top"
            maxLength={2000}
            placeholder="Notas de la visita..."
            placeholderTextColor={COLORS.gray}
          />

          {!!error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={20} color={COLORS.red} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.primaryButton, (enviando || fichaAprobada) && { opacity: 0.6 }]}
            onPress={enviar}
            disabled={enviando || fichaAprobada || ejemplo}
          >
            {enviando ? (
              <>
                <ActivityIndicator color={COLORS.white} />
                {!!fotosSubidas && (
                  <Text style={styles.primaryText}>Fotos {fotosSubidas}</Text>
                )}
              </>
            ) : (
              <Text style={styles.primaryText}>Enviar ficha técnica</Text>
            )}
          </TouchableOpacity>

          <Text style={styles.hint}>
            Tus respuestas se guardan en el teléfono mientras capturas, aunque
            no tengas señal.
          </Text>
        </ScrollView>
      )}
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
  note: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.softGreen,
  },
  noteText: { flex: 1, fontSize: 13, color: "#253C30", lineHeight: 19 },
  devuelta: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#FCE9E7",
  },
  devueltaTitulo: { fontSize: 14, fontWeight: "800", color: COLORS.red },
  devueltaTexto: { fontSize: 13, color: "#5C1F1A", marginTop: 4, lineHeight: 19 },
  agenda: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  agendaText: { flex: 1, fontSize: 14, fontWeight: "700", color: COLORS.green },
  agendaLink: { fontSize: 14, fontWeight: "800", color: COLORS.primary, textDecorationLine: "underline" },
  stepTitle: { fontSize: 18, fontWeight: "900", color: COLORS.green, marginTop: 22 },
  verifState: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
    borderRadius: 10,
    marginTop: 4,
  },
  verifText: { flex: 1, fontSize: 13, fontWeight: "700", color: "#253C30" },
  outlineButton: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 12,
  },
  outlineText: { color: COLORS.primary, fontSize: 15, fontWeight: "800" },
  progress: { fontSize: 13, fontWeight: "800", color: COLORS.green, marginTop: 14, marginBottom: 6 },

  card: {
    backgroundColor: COLORS.white,
    borderWidth: 0,
    borderColor: COLORS.border,
    borderRadius: 18,
    padding: 16,
    marginTop: 12,
    boxShadow: "0px 4px 14px rgba(6, 73, 46, 0.10)",
  },
  qNumber: { fontSize: 11, fontWeight: "800", letterSpacing: 1, color: "#926000" },
  qTitle: { fontSize: 16, fontWeight: "900", color: COLORS.green, marginTop: 4, lineHeight: 22 },
  qHelp: { fontSize: 12, color: COLORS.gray, marginTop: 4, marginBottom: 8 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#F5F7F1",
    marginTop: 6,
  },
  optionActive: { backgroundColor: COLORS.softGreen, borderWidth: 1, borderColor: COLORS.primary },
  optionText: { flex: 1, fontSize: 15, color: "#253C30" },
  otroInput: {
    marginTop: 6,
    marginLeft: 34,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.white,
    paddingHorizontal: 12,
    fontSize: 15,
    color: COLORS.green,
  },

  label: { fontSize: 15, fontWeight: "900", color: COLORS.green, marginTop: 20 },
  textArea: {
    marginTop: 6,
    minHeight: 100,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    padding: 12,
    fontSize: 15,
    color: COLORS.green,
  },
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
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  primaryText: { color: COLORS.white, fontSize: 16, fontWeight: "800" },
  hint: { fontSize: 12, color: COLORS.gray, textAlign: "center", marginTop: 10 },
});
