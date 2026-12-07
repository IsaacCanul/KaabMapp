import React, { useEffect, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import PhotoViewer from "../../components/PhotoViewer";
import {
  obtenerSolicitudCambioRequest,
  resolverSolicitudCambioRequest,
} from "../../services/edicionAprobadosApi";
import { COLORS, formatearFecha, idCorto } from "./inspectionsShared";


function aviso(titulo, mensaje) {
  if (Platform.OS === "web") {
    globalThis.alert?.(`${titulo}\n\n${mensaje}`);
  } else {
    Alert.alert(titulo, mensaje);
  }
}


/* =========================================
   CÓMO MOSTRAR CADA DATO
   «actual» y «propuesto» llegan con la misma forma desde
   obtener_solicitud_cambio.
========================================= */

function oferta(d) {
  if (d?.ofrece_venta_miel && d?.ofrece_visitas) return "Visitas y venta de miel";
  if (d?.ofrece_venta_miel) return "Venta de miel";
  if (d?.ofrece_visitas) return "Visitas";
  return "Sin elegir";
}

function coordenadas(d) {
  const lat = Number(d?.latitud);
  const lon = Number(d?.longitud);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "Sin ubicación";
  return `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
}

function especies(d) {
  const lista = Array.isArray(d?.especies) ? d.especies : [];
  if (!lista.length) return "Sin especies";

  return lista
    .map(
      (e) =>
        `${e.nombre_comun || e.nombre_cientifico || "Especie"}: ` +
        `${Number(e.cantidad_cajas ?? 0)} cajas, ${Number(e.cantidad_jobones ?? 0)} hobones`
    )
    .join("\n");
}

const CAMPOS = [
  ["Nombre", (d) => d?.nombre || "—"],
  ["Descripción", (d) => d?.descripcion || "—"],
  ["Municipio", (d) => d?.municipio || "—"],
  ["Localidad", (d) => d?.localidad || "—"],
  ["Referencia de ubicación", (d) => d?.referencia_ubicacion || "—"],
  ["Coordenadas", coordenadas],
  ["Oferta", oferta],
  ["Especies y alojamientos", especies],
];


function Comparacion({ titulo, antes, despues }) {
  const cambio = antes !== despues;

  return (
    <View style={[styles.row, cambio && styles.rowChanged]}>
      <View style={styles.rowHeader}>
        <Text style={styles.rowTitle}>{titulo}</Text>
        {cambio && <Text style={styles.changedTag}>Cambia</Text>}
      </View>

      {cambio ? (
        <>
          <Text style={styles.beforeLabel}>Actual</Text>
          <Text style={styles.beforeText}>{antes}</Text>
          <Text style={styles.afterLabel}>Propuesto</Text>
          <Text style={styles.afterText}>{despues}</Text>
        </>
      ) : (
        <Text style={styles.sameText}>{antes}</Text>
      )}
    </View>
  );
}


/* =========================================
   PANTALLA
========================================= */

export default function SolicitudCambioScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const solicitudId = route.params?.solicitudCambioId;

  const [solicitud, setSolicitud] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [comentario, setComentario] = useState("");
  const [ocupado, setOcupado] = useState(null);
  const [visor, setVisor] = useState(null);

  useEffect(() => {
    let activo = true;

    obtenerSolicitudCambioRequest(solicitudId)
      .then((s) => activo && setSolicitud(s))
      .catch((e) => activo && setError(e?.message ?? "No se pudo abrir la solicitud."))
      .finally(() => activo && setCargando(false));

    return () => {
      activo = false;
    };
  }, [solicitudId]);

  const resolver = async (decision) => {
    if (ocupado) return;

    setOcupado(decision);
    setError("");

    try {
      await resolverSolicitudCambioRequest(solicitudId, decision, comentario);

      aviso(
        decision === "aprobar" ? "Cambios aprobados" : "Cambios rechazados",
        decision === "aprobar"
          ? "Los cambios ya se aplicaron al meliponario."
          : "El meliponario se queda como estaba. El cliente verá tu comentario."
      );
      navigation.goBack();
    } catch (e) {
      setError(e?.message ?? "No se pudo resolver la solicitud.");
    } finally {
      setOcupado(null);
    }
  };

  // Todas las fotos en una sola lista para el visor.
  const actuales = solicitud?.fotos_actuales ?? [];
  const nuevas = solicitud?.fotos_nuevas ?? [];
  const todas = [...actuales, ...nuevas].filter((f) => f.uri);

  const Foto = ({ foto, etiqueta, color }) => (
    <TouchableOpacity
      style={styles.photo}
      onPress={() => setVisor(Math.max(0, todas.indexOf(foto)))}
      disabled={!foto.uri}
      accessibilityLabel={`${etiqueta}. ${foto.descripcion ?? ""}`}
    >
      {foto.uri ? (
        <Image source={{ uri: foto.uri }} style={styles.photoImg} />
      ) : (
        <View style={[styles.photoImg, styles.photoMissing]}>
          <Ionicons name="image-outline" size={24} color={COLORS.gray} />
        </View>
      )}
      <Text style={[styles.photoTag, { backgroundColor: color }]}>{etiqueta}</Text>
    </TouchableOpacity>
  );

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
          <Text style={styles.topTitle}>SOLICITUD DE CAMBIOS</Text>
        </View>
        <Text style={styles.heroTitle}>
        {solicitud?.actual?.nombre || "Meliponario"}
        </Text>
        <Text style={styles.heroMeta}>
        {idCorto(solicitud?.solicitud_cambio_id)} · Enviada el{" "}
        {formatearFecha(solicitud?.fecha_envio)}
        {solicitud?.solicitante_nombre ? ` · ${solicitud?.solicitante_nombre}` : ""}
        </Text>
      </View>

      {cargando ? (
        <ActivityIndicator size="large" color={COLORS.green} style={{ marginTop: 40 }} />
      ) : !solicitud ? (
        <View style={styles.content}>
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={20} color={COLORS.red} />
            <Text style={styles.errorText}>{error || "Solicitud no disponible."}</Text>
          </View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">

          <View style={styles.note}>
            <Ionicons name="information-circle-outline" size={18} color={COLORS.green} />
            <Text style={styles.noteText}>
              El meliponario sigue mostrándose como está. Los cambios solo se
              aplican si los apruebas.
            </Text>
          </View>

          {!!solicitud.motivo && (
            <View style={styles.motivo}>
              <Text style={styles.motivoLabel}>Motivo del cliente</Text>
              <Text style={styles.motivoText}>{solicitud.motivo}</Text>
            </View>
          )}

          <Text style={styles.section}>Datos</Text>
          {CAMPOS.map(([titulo, ver]) => (
            <Comparacion
              key={titulo}
              titulo={titulo}
              antes={ver(solicitud.actual)}
              despues={ver(solicitud.propuesto)}
            />
          ))}

          <Text style={styles.section}>Fotografías</Text>
          <Text style={styles.sectionHelp}>
            Toca una foto para verla completa.
          </Text>
          <View style={styles.photos}>
            {actuales.map((f) => (
              <Foto
                key={`a-${f.id}`}
                foto={f}
                etiqueta={f.se_conserva ? "Se queda" : "Se quita"}
                color={f.se_conserva ? "#5E6A64" : COLORS.red}
              />
            ))}
            {nuevas.map((f) => (
              <Foto key={`n-${f.id}`} foto={f} etiqueta="Nueva" color="#1F5FAD" />
            ))}
          </View>

          <Text style={styles.label}>Comentario para el cliente</Text>
          <TextInput
            style={styles.textArea}
            value={comentario}
            onChangeText={setComentario}
            multiline
            textAlignVertical="top"
            maxLength={1000}
            placeholder="Obligatorio si rechazas los cambios."
            placeholderTextColor={COLORS.gray}
          />

          {!!error && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={20} color={COLORS.red} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.primaryButton, ocupado && { opacity: 0.6 }]}
            onPress={() => resolver("aprobar")}
            disabled={Boolean(ocupado)}
          >
            {ocupado === "aprobar" ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.primaryText}>Aprobar y aplicar cambios</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.dangerButton, ocupado && { opacity: 0.6 }]}
            onPress={() => resolver("rechazar")}
            disabled={Boolean(ocupado)}
          >
            {ocupado === "rechazar" ? (
              <ActivityIndicator color={COLORS.red} />
            ) : (
              <Text style={styles.dangerText}>Rechazar cambios</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      )}

      <PhotoViewer
        visible={visor !== null}
        photos={todas.map((f) => f.uri)}
        captions={todas.map((f) => f.descripcion ?? "")}
        initialIndex={visor ?? 0}
        onClose={() => setVisor(null)}
      />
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
  motivo: {
    marginTop: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  motivoLabel: { fontSize: 12, fontWeight: "800", color: "#926000" },
  motivoText: { fontSize: 15, color: "#253C30", marginTop: 4, lineHeight: 21 },

  section: { fontSize: 18, fontWeight: "900", color: COLORS.green, marginTop: 22 },
  sectionHelp: { fontSize: 12, color: COLORS.gray, marginTop: 2 },

  row: {
    marginTop: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowChanged: { borderColor: "#1F5FAD", borderWidth: 1.5 },
  rowHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  rowTitle: { fontSize: 13, fontWeight: "800", color: COLORS.gray },
  changedTag: {
    fontSize: 11,
    fontWeight: "800",
    color: "#1F5FAD",
    backgroundColor: "#E7F0FB",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: "hidden",
  },
  sameText: { fontSize: 15, color: "#253C30", marginTop: 4, lineHeight: 21 },
  beforeLabel: { fontSize: 11, fontWeight: "800", color: COLORS.gray, marginTop: 8 },
  beforeText: {
    fontSize: 15,
    color: COLORS.gray,
    lineHeight: 21,
    textDecorationLine: "line-through",
  },
  afterLabel: { fontSize: 11, fontWeight: "800", color: "#1F5FAD", marginTop: 8 },
  afterText: { fontSize: 15, fontWeight: "700", color: COLORS.green, lineHeight: 21 },

  photos: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 10 },
  photo: { width: 96 },
  photoImg: { width: 96, height: 96, borderRadius: 12, backgroundColor: "#EEE" },
  photoMissing: { justifyContent: "center", alignItems: "center" },
  photoTag: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: "800",
    color: COLORS.white,
    textAlign: "center",
    borderRadius: 8,
    paddingVertical: 2,
    overflow: "hidden",
  },

  label: { fontSize: 15, fontWeight: "900", color: COLORS.green, marginTop: 22 },
  textArea: {
    marginTop: 6,
    minHeight: 90,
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
    marginTop: 18,
  },
  primaryText: { color: COLORS.white, fontSize: 16, fontWeight: "800" },
  dangerButton: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: COLORS.red,
    backgroundColor: COLORS.white,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 10,
  },
  dangerText: { color: COLORS.red, fontSize: 16, fontWeight: "800" },
});
