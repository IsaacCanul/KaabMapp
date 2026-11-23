import React, { useEffect, useMemo, useRef, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import {
  TIPOS_VISITA,
  enviarFichaTecnicaRequest,
  guardarBorradorFicha,
  guardarBorradorServidorRequest,
  leerBorradorFicha,
  obtenerFichaTecnicaRequest,
  preguntaRespondida,
  preguntasVisibles,
  validarFicha,
  ventanaFormulario,
} from "../../services/fichaTecnicaApi";
import { getEspeciesRequest } from "../../services/especiesApi";
import BeeIcon from "../../components/BeeIcons";
import { COLORS, formatearFecha } from "./inspectionsShared";


function aviso(titulo, mensaje) {
  if (Platform.OS === "web") {
    globalThis.alert?.(`${titulo}\n\n${mensaje}`);
  } else {
    Alert.alert(titulo, mensaje);
  }
}

function confirmar(titulo, mensaje) {
  if (Platform.OS === "web") {
    return Promise.resolve(Boolean(globalThis.confirm?.(`${titulo}\n\n${mensaje}`)));
  }
  return new Promise((resolve) => {
    Alert.alert(titulo, mensaje, [
      { text: "Cancelar", style: "cancel", onPress: () => resolve(false) },
      { text: "Enviar", onPress: () => resolve(true) },
    ]);
  });
}


/* =========================================
   UNA PREGUNTA
========================================= */

function Pregunta({ numero, pregunta, valor, onChange, soloLectura }) {
  if (pregunta.tipo === "sino") {
    return (
      <View style={styles.card}>
        <Text style={styles.qNumber}>Pregunta {numero}</Text>
        <Text style={styles.qTitle}>{pregunta.titulo}</Text>
        <View style={styles.siNo}>
          {[
            [true, "Sí"],
            [false, "No"],
          ].map(([v, texto]) => {
            const activa = valor?.valor === v;
            return (
              <TouchableOpacity
                key={texto}
                style={[styles.siNoBtn, activa && styles.siNoActivo]}
                onPress={() => onChange({ valor: v })}
                disabled={soloLectura}
                accessibilityRole="radio"
                accessibilityState={{ checked: activa }}
              >
                <Text style={[styles.siNoText, activa && styles.siNoTextActivo]}>
                  {texto}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
  }

  const seleccion = valor?.seleccion ?? [];

  const alternar = (opcion) => {
    let nueva;
    if (seleccion.includes(opcion.value)) {
      nueva = seleccion.filter((v) => v !== opcion.value);
    } else if (opcion.exclusiva) {
      nueva = [opcion.value];
    } else {
      const exclusivas = pregunta.opciones.filter((o) => o.exclusiva).map((o) => o.value);
      nueva = [...seleccion.filter((v) => !exclusivas.includes(v)), opcion.value];
    }
    onChange({ ...valor, seleccion: nueva });
  };

  return (
    <View style={styles.card}>
      <Text style={styles.qNumber}>Pregunta {numero}</Text>
      <Text style={styles.qTitle}>{pregunta.titulo}</Text>
      <Text style={styles.qHelp}>Puedes marcar más de una opción.</Text>

      {pregunta.opciones.map((opcion) => {
        const activa = seleccion.includes(opcion.value);
        return (
          <View key={opcion.value}>
            <TouchableOpacity
              style={[styles.option, activa && styles.optionActive]}
              onPress={() => alternar(opcion)}
              disabled={soloLectura}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: activa }}
            >
              <Ionicons
                name={activa ? "checkbox" : "square-outline"}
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
                editable={!soloLectura}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}


/* =========================================
   CONTADOR DE CAJAS U HOBONES
========================================= */

function Contador({ label, valor, onChange, soloLectura }) {
  return (
    <View style={styles.contador}>
      <Text style={styles.contadorLabel}>{label}</Text>
      <View style={styles.contadorAcciones}>
        <TouchableOpacity
          style={styles.contadorBtn}
          onPress={() => onChange(Math.max(0, valor - 1))}
          disabled={soloLectura || valor <= 0}
          accessibilityLabel={`Quitar uno en ${label}`}
        >
          <Ionicons name="remove" size={18} color={COLORS.green} />
        </TouchableOpacity>
        <TextInput
          style={styles.contadorValor}
          value={String(valor)}
          onChangeText={(t) => onChange(Math.min(100000, Number(t.replace(/\D/g, "")) || 0))}
          keyboardType="number-pad"
          editable={!soloLectura}
          accessibilityLabel={label}
        />
        <TouchableOpacity
          style={styles.contadorBtn}
          onPress={() => onChange(Math.min(100000, valor + 1))}
          disabled={soloLectura}
          accessibilityLabel={`Agregar uno en ${label}`}
        >
          <Ionicons name="add" size={18} color={COLORS.green} />
        </TouchableOpacity>
      </View>
    </View>
  );
}


/* =========================================
   PANTALLA
========================================= */

export default function FichaTecnicaScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const visita = route.params?.visita ?? {};
  const asignacionId = visita.asignacion_id;
  const ejemplo = Boolean(visita.ejemplo);

  const [respuestas, setRespuestas] = useState({});
  const [especies, setEspecies] = useState([]);
  const [observaciones, setObservaciones] = useState("");
  const [estado, setEstado] = useState(visita.estado_formulario ?? null);
  const [revisiones, setRevisiones] = useState([]);
  const [catalogo, setCatalogo] = useState([]);
  const [eligiendo, setEligiendo] = useState(false);

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const listo = useRef(false);

  // Solo se edita en borrador o cuando el coordinador pidió corrección.
  // El llenado (sin enviar) además exige el día y la hora acordados.
  const ventana = ventanaFormulario({ ...visita, estado_formulario: estado });
  const fueraDeHorario =
    !ejemplo && (!estado || estado === "borrador") && !ventana.abierta;
  const editable =
    !fueraDeHorario &&
    (!estado || estado === "borrador" || estado === "correccion");
  const soloLectura = !editable;

  /* ---------- Cargar ---------- */

  useEffect(() => {
    let activo = true;

    (async () => {
      const [{ data: cat }, local] = await Promise.all([
        getEspeciesRequest().catch(() => ({ data: [] })),
        leerBorradorFicha(asignacionId),
      ]);
      if (activo) setCatalogo(Array.isArray(cat) ? cat.filter((e) => e.activo !== false) : []);

      let servidor = null;
      if (visita.visita_tecnica_id && !ejemplo) {
        try {
          servidor = await obtenerFichaTecnicaRequest(visita.visita_tecnica_id);
        } catch (e) {
          if (activo) setError(e?.message ?? "No se pudo cargar el formulario.");
        }
      }

      if (!activo) return;

      const editableServidor =
        !servidor || servidor.estado === "borrador" || servidor.estado === "correccion";

      // Si hay captura local más reciente y el formulario sigue editable, se usa.
      if (local && editableServidor) {
        setRespuestas(local.respuestas ?? {});
        setEspecies(local.especies ?? []);
        setObservaciones(local.observaciones ?? "");
        setMensaje("Continúas lo que capturaste en este teléfono.");
      } else if (servidor) {
        setRespuestas(servidor.respuestas);
        setEspecies(servidor.especies);
        setObservaciones(servidor.observaciones);
      }

      if (servidor) {
        setEstado(servidor.estado);
        setRevisiones(servidor.revisiones);
      }

      setCargando(false);
      listo.current = true;
    })();

    return () => {
      activo = false;
    };
  }, [asignacionId, visita.visita_tecnica_id]);

  // Copia en el teléfono mientras se captura (por si no hay señal).
  useEffect(() => {
    if (!listo.current || soloLectura) return;
    guardarBorradorFicha(asignacionId, { respuestas, especies, observaciones });
  }, [respuestas, especies, observaciones, asignacionId, soloLectura]);

  /* ---------- Derivados ---------- */

  const visibles = preguntasVisibles(respuestas);
  const contestadas = visibles.filter((p) => preguntaRespondida(p, respuestas[p.id])).length;
  const ultimaCorreccion = [...revisiones]
    .reverse()
    .find((r) => r.decision === "solicitar_correccion");

  const disponibles = useMemo(
    () => catalogo.filter((e) => !especies.some((s) => s.especie_id === e.id)),
    [catalogo, especies]
  );

  /* ---------- Acciones ---------- */

  const agregarEspecie = (e) => {
    setEspecies((lista) => [
      ...lista,
      {
        especie_id: e.id,
        nombre: e.nombre_comun || e.nombre || e.nombre_cientifico,
        nombre_cientifico: e.nombre_cientifico ?? "",
        cantidad_cajas: 0,
        cantidad_jobones: 0,
      },
    ]);
    setEligiendo(false);
  };

  const cambiarEspecie = (id, campo, valor) =>
    setEspecies((lista) => lista.map((e) => (e.especie_id === id ? { ...e, [campo]: valor } : e)));

  const quitarEspecie = (id) =>
    setEspecies((lista) => lista.filter((e) => e.especie_id !== id));

  const guardarBorrador = async () => {
    setGuardando(true);
    setError("");
    try {
      await guardarBorradorServidorRequest(asignacionId, { respuestas, especies, observaciones });
      setEstado((e) => e ?? "borrador");
      setMensaje("Borrador guardado en el servidor.");
    } catch (e) {
      setError((e?.message ?? "No se pudo guardar.") + " Lo capturado sigue en este teléfono.");
    } finally {
      setGuardando(false);
    }
  };

  const enviar = async () => {
    const problema = validarFicha(respuestas, especies);
    if (problema) {
      setError(problema);
      return;
    }

    const ok = await confirmar(
      "Enviar formulario técnico",
      "Se enviará al coordinador de campo para su revisión. Mientras lo revisa ya no podrás modificarlo."
    );
    if (!ok) return;

    setEnviando(true);
    setError("");
    try {
      await enviarFichaTecnicaRequest(asignacionId, { respuestas, especies, observaciones });
      aviso(
        "Formulario enviado",
        "El coordinador de campo lo revisará. Si pide correcciones, aparecerá de nuevo en tus asignados con su comentario."
      );
      navigation.goBack();
    } catch (e) {
      setError((e?.message ?? "No se pudo enviar.") + " Lo capturado sigue en este teléfono.");
    } finally {
      setEnviando(false);
    }
  };

  /* ---------- Pantalla ---------- */

  const etiquetaEstado = {
    borrador: "Borrador",
    enviada: "Enviado · en espera de revisión",
    en_revision: "En revisión por el coordinador",
    correccion: "Devuelto para corregir",
    aprobada: "Aprobado por el coordinador",
  }[estado];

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
          <Text style={styles.topTitle}>FORMULARIO TÉCNICO</Text>
        </View>
        <Text style={styles.heroTitle}>{visita.nombre_meliponario || "Meliponario"}</Text>
        <Text style={styles.heroMeta}>
          {visita.localidad_nombre || "Localidad no disponible"} ·{" "}
          {TIPOS_VISITA[visita.tipo_visita] ?? "Visita técnica"}
        </Text>
        {!!etiquetaEstado && (
          <View style={styles.heroChip}>
            <Text style={styles.heroChipText}>{etiquetaEstado}</Text>
          </View>
        )}
      </View>

      {cargando ? (
        <ActivityIndicator size="large" color={COLORS.green} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {ejemplo && (
            <View style={styles.note}>
              <Ionicons name="eye-outline" size={18} color={COLORS.green} />
              <Text style={styles.noteText}>
                Vista previa con un meliponario de ejemplo. Puedes llenar el
                formulario para ver cómo queda; no se envía nada.
              </Text>
            </View>
          )}

          {!!visita.motivo_asignacion && (
            <View style={styles.note}>
              <Ionicons name="chatbox-ellipses-outline" size={18} color={COLORS.green} />
              <Text style={styles.noteText}>
                <Text style={{ fontWeight: "800" }}>Indicaciones del coordinador: </Text>
                {visita.motivo_asignacion}
              </Text>
            </View>
          )}

          {estado === "correccion" && (
            <View style={styles.devuelta}>
              <Ionicons name="return-down-back-outline" size={20} color={COLORS.red} />
              <View style={{ flex: 1 }}>
                <Text style={styles.devueltaTitulo}>El coordinador pidió corregir</Text>
                <Text style={styles.devueltaTexto}>
                  {ultimaCorreccion?.comentario ||
                    visita.comentario_coordinador ||
                    "Revisa las respuestas y vuelve a enviarlo."}
                </Text>
              </View>
            </View>
          )}

          {fueraDeHorario && (
            <View style={styles.devuelta}>
              <Ionicons name="time-outline" size={20} color={COLORS.red} />
              <View style={{ flex: 1 }}>
                <Text style={styles.devueltaTitulo}>Todavía no es la visita</Text>
                <Text style={styles.devueltaTexto}>{ventana.razon}</Text>
              </View>
            </View>
          )}

          {soloLectura && !fueraDeHorario && (
            <View style={styles.note}>
              <Ionicons name="lock-closed-outline" size={18} color={COLORS.green} />
              <Text style={styles.noteText}>
                {estado === "aprobada"
                  ? `El coordinador aprobó este formulario${ultimaCorreccion ? "" : ""}. Ya no se puede modificar.`
                  : "El formulario está con el coordinador. Podrás editarlo si pide correcciones."}
              </Text>
            </View>
          )}

          {!!mensaje && !soloLectura && (
            <View style={styles.note}>
              <Ionicons name="information-circle-outline" size={18} color={COLORS.green} />
              <Text style={styles.noteText}>{mensaje}</Text>
            </View>
          )}

          {/* ESPECIES OBSERVADAS */}
          <Text style={styles.stepTitle}>1. Especies observadas</Text>
          <Text style={styles.stepHelp}>
            Registra cada especie presente con sus cajas tecnificadas u hobones.
          </Text>

          {especies.map((e) => (
            <View key={e.especie_id} style={styles.card}>
              <View style={styles.especieHead}>
                <View style={styles.especieIcon}>
                  <BeeIcon name="abeja" size={24} color={COLORS.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.especieNombre}>{e.nombre}</Text>
                  {!!e.nombre_cientifico && (
                    <Text style={styles.especieCientifico}>{e.nombre_cientifico}</Text>
                  )}
                </View>
                {!soloLectura && (
                  <TouchableOpacity
                    onPress={() => quitarEspecie(e.especie_id)}
                    accessibilityLabel={`Quitar ${e.nombre}`}
                    hitSlop={8}
                  >
                    <Ionicons name="trash-outline" size={20} color={COLORS.red} />
                  </TouchableOpacity>
                )}
              </View>
              <Contador
                label="Cajas tecnificadas"
                valor={Number(e.cantidad_cajas) || 0}
                onChange={(v) => cambiarEspecie(e.especie_id, "cantidad_cajas", v)}
                soloLectura={soloLectura}
              />
              <Contador
                label="Hobones"
                valor={Number(e.cantidad_jobones) || 0}
                onChange={(v) => cambiarEspecie(e.especie_id, "cantidad_jobones", v)}
                soloLectura={soloLectura}
              />
            </View>
          ))}

          {!soloLectura && (
            <TouchableOpacity
              style={styles.addEspecie}
              onPress={() => setEligiendo(true)}
              disabled={!disponibles.length}
              accessibilityRole="button"
            >
              <Ionicons name="add-circle-outline" size={20} color={COLORS.primary} />
              <Text style={styles.addEspecieText}>
                {disponibles.length ? "Agregar especie" : "Ya agregaste todas las especies"}
              </Text>
            </TouchableOpacity>
          )}

          {/* CUESTIONARIO */}
          <Text style={styles.stepTitle}>2. Cuestionario técnico</Text>
          <Text style={styles.progress}>
            {contestadas} de {visibles.length} preguntas respondidas
          </Text>

          {visibles.map((p, i) => (
            <Pregunta
              key={p.id}
              numero={i + 1}
              pregunta={p}
              valor={respuestas[p.id]}
              soloLectura={soloLectura}
              onChange={(v) => setRespuestas((r) => ({ ...r, [p.id]: v }))}
            />
          ))}

          <Text style={styles.label}>3. Observaciones generales (opcional)</Text>
          <TextInput
            style={styles.textArea}
            value={observaciones}
            onChangeText={setObservaciones}
            multiline
            textAlignVertical="top"
            maxLength={3000}
            editable={!soloLectura}
            placeholder="Notas de la visita..."
            placeholderTextColor={COLORS.gray}
          />

          {!!error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={20} color={COLORS.red} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {!soloLectura && (
            <>
              <TouchableOpacity
                style={[styles.primaryButton, (enviando || guardando || ejemplo) && { opacity: 0.6 }]}
                onPress={enviar}
                disabled={enviando || guardando || ejemplo}
                accessibilityRole="button"
              >
                {enviando ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <>
                    <Ionicons name="send" size={18} color={COLORS.white} />
                    <Text style={styles.primaryText}>
                      {estado === "correccion" ? "Reenviar al coordinador" : "Enviar al coordinador"}
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.outlineButton, (guardando || enviando || ejemplo) && { opacity: 0.6 }]}
                onPress={guardarBorrador}
                disabled={guardando || enviando || ejemplo}
                accessibilityRole="button"
              >
                {guardando ? (
                  <ActivityIndicator color={COLORS.green} />
                ) : (
                  <Text style={styles.outlineText}>Guardar borrador</Text>
                )}
              </TouchableOpacity>

              <Text style={styles.hint}>
                Lo que capturas también se guarda en el teléfono, aunque no
                tengas señal. «Guardar borrador» lo sube al servidor.
              </Text>
            </>
          )}

          {revisiones.length > 0 && (
            <>
              <Text style={styles.label}>Historial de revisiones</Text>
              {revisiones.map((r, i) => (
                <View key={i} style={styles.revision}>
                  <Text style={styles.revisionTitulo}>
                    {r.decision === "aprobar" ? "Aprobado" : "Corrección solicitada"} ·{" "}
                    {formatearFecha(r.fecha_revision)}
                  </Text>
                  <Text style={styles.revisionTexto}>{r.comentario}</Text>
                </View>
              ))}
            </>
          )}
        </ScrollView>
      )}

      {/* ELEGIR ESPECIE */}
      <Modal visible={eligiendo} transparent animationType="fade" onRequestClose={() => setEligiendo(false)}>
        <Pressable style={styles.backdrop} onPress={() => setEligiendo(false)}>
          <Pressable style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]} onPress={() => {}}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>Agregar especie</Text>
              <TouchableOpacity onPress={() => setEligiendo(false)} accessibilityLabel="Cerrar">
                <Ionicons name="close" size={24} color={COLORS.green} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 420 }}>
              {disponibles.map((e) => (
                <TouchableOpacity key={e.id} style={styles.sheetItem} onPress={() => agregarEspecie(e)}>
                  <BeeIcon name="abeja" size={22} color={COLORS.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.especieNombre}>{e.nombre_comun || e.nombre_cientifico}</Text>
                    {!!e.nombre_cientifico && (
                      <Text style={styles.especieCientifico}>{e.nombre_cientifico}</Text>
                    )}
                  </View>
                  <Ionicons name="add" size={20} color={COLORS.primary} />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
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
  heroChip: {
    alignSelf: "flex-start",
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: "#FFFFFF22",
  },
  heroChipText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  content: { padding: 20, paddingBottom: 100 },

  note: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: COLORS.softGreen,
  },
  noteText: { flex: 1, fontSize: 13, color: "#253C30", lineHeight: 19 },
  devuelta: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#FCE9E7",
  },
  devueltaTitulo: { fontSize: 14, fontWeight: "800", color: COLORS.red },
  devueltaTexto: { fontSize: 13, color: "#5C1F1A", marginTop: 4, lineHeight: 19 },

  stepTitle: { fontSize: 18, fontWeight: "900", color: COLORS.green, marginTop: 24 },
  stepHelp: { fontSize: 13, color: COLORS.gray, marginTop: 4 },
  progress: { fontSize: 13, fontWeight: "800", color: COLORS.green, marginTop: 6 },

  card: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 16,
    marginTop: 12,
    boxShadow: "0px 4px 14px rgba(6, 73, 46, 0.10)",
  },
  qNumber: { fontSize: 11, fontWeight: "800", letterSpacing: 1, color: "#926000" },
  qTitle: { fontSize: 16, fontWeight: "900", color: COLORS.green, marginTop: 4, lineHeight: 22 },
  qHelp: { fontSize: 12, color: COLORS.gray, marginTop: 4, marginBottom: 8 },
  siNo: { flexDirection: "row", gap: 10, marginTop: 12 },
  siNoBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 23,
    backgroundColor: "#F5F7F1",
    alignItems: "center",
    justifyContent: "center",
  },
  siNoActivo: { backgroundColor: COLORS.primary },
  siNoText: { fontSize: 15, fontWeight: "800", color: COLORS.green },
  siNoTextActivo: { color: COLORS.white },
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
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.white,
    paddingHorizontal: 12,
    fontSize: 15,
    color: COLORS.green,
  },

  especieHead: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 6 },
  especieIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.softGreen,
    alignItems: "center",
    justifyContent: "center",
  },
  especieNombre: { fontSize: 15, fontWeight: "900", color: COLORS.green },
  especieCientifico: { fontSize: 12, fontStyle: "italic", color: COLORS.gray, marginTop: 1 },
  contador: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 10,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1EEE6",
  },
  contadorLabel: { fontSize: 14, fontWeight: "700", color: "#253C30" },
  contadorAcciones: { flexDirection: "row", alignItems: "center", gap: 8 },
  contadorBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#F5F7F1",
    alignItems: "center",
    justifyContent: "center",
  },
  contadorValor: {
    width: 56,
    height: 38,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "900",
    color: COLORS.green,
    borderRadius: 12,
    backgroundColor: "#F5F7F1",
  },
  addEspecie: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 12,
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#B9CDBF",
  },
  addEspecieText: { color: COLORS.primary, fontSize: 14, fontWeight: "800" },

  label: { fontSize: 18, fontWeight: "900", color: COLORS.green, marginTop: 24 },
  textArea: {
    marginTop: 8,
    minHeight: 100,
    borderRadius: 16,
    backgroundColor: "#F4F2EA",
    padding: 12,
    fontSize: 15,
    color: COLORS.green,
  },
  errorBox: {
    backgroundColor: "#FFF0F0",
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 14,
  },
  errorText: { flex: 1, color: COLORS.red, fontSize: 13, lineHeight: 19 },
  primaryButton: {
    minHeight: 52,
    borderRadius: 26,
    backgroundColor: COLORS.primary,
    justifyContent: "center",
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  primaryText: { color: COLORS.white, fontSize: 16, fontWeight: "900" },
  outlineButton: {
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: COLORS.softGreen,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 10,
  },
  outlineText: { color: COLORS.primary, fontSize: 15, fontWeight: "900" },
  hint: { fontSize: 12, color: COLORS.gray, textAlign: "center", marginTop: 10, lineHeight: 17 },

  revision: {
    marginTop: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: COLORS.white,
    boxShadow: "0px 4px 14px rgba(6, 73, 46, 0.08)",
  },
  revisionTitulo: { fontSize: 12, fontWeight: "900", color: COLORS.green },
  revisionTexto: { fontSize: 13, color: "#253C30", marginTop: 4, lineHeight: 19 },

  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 14,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  sheetTitle: { fontSize: 18, fontWeight: "900", color: COLORS.green },
  sheetItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1EEE6",
  },
});
