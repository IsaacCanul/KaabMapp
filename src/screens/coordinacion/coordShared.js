import React from "react";
import { ActivityIndicator, Alert, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { UI } from "../../components/ModernHeader";

export function aviso(titulo, mensaje) {
  if (Platform.OS === "web") globalThis.alert?.(`${titulo}\n\n${mensaje}`);
  else Alert.alert(titulo, mensaje);
}

export function confirmar(titulo, mensaje, aceptar = "Confirmar") {
  if (Platform.OS === "web") return Promise.resolve(globalThis.confirm?.(`${titulo}\n\n${mensaje}`) ?? false);
  return new Promise((resolve) =>
    Alert.alert(titulo, mensaje, [
      { text: "Cancelar", style: "cancel", onPress: () => resolve(false) },
      { text: aceptar, onPress: () => resolve(true) },
    ])
  );
}

export const fecha = (v) => {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
};

// Textos legibles para los estados que entrega el backend.
const TEXTO_ASIGNACION = { asignada: "asignada", cancelada: "cancelada" };
const TEXTO_FICHA = {
  borrador: "en captura",
  enviada: "enviada",
  en_revision: "en revisión",
  correccion: "corrección solicitada",
  aprobada: "aprobada",
};
export const textoAsignacion = (v) => (v ? TEXTO_ASIGNACION[v] ?? String(v).replace(/_/g, " ") : "—");
export const textoFicha = (v) => (v ? TEXTO_FICHA[v] ?? String(v).replace(/_/g, " ") : "sin capturar");

export const fechaHora = (v) => {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

export function Chip({ texto, bg = "#F1EFE7", fg = UI.gray }) {
  return (
    <View style={[s.chip, { backgroundColor: bg }]}>
      <Text style={[s.chipText, { color: fg }]}>{texto}</Text>
    </View>
  );
}

export function Estado({ cargando, error, vacio, onReintentar }) {
  if (cargando) return <ActivityIndicator color={UI.green} style={{ marginVertical: 28 }} />;
  if (error) {
    return (
      <View style={s.error}>
        <Ionicons name="alert-circle-outline" size={20} color="#B42318" />
        <Text style={s.errorText}>{error}</Text>
        {onReintentar && (
          <TouchableOpacity onPress={onReintentar} style={s.retry} accessibilityRole="button">
            <Text style={s.retryText}>Reintentar</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }
  if (vacio) return <Text style={s.vacio}>{vacio}</Text>;
  return null;
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.cream },
  scroll: { paddingBottom: 60 },
  inner: { paddingHorizontal: 20 },
  card: { marginTop: 12, padding: 14, borderRadius: 22, backgroundColor: "white", boxShadow: UI.shadow },
  titulo: { color: UI.text, fontSize: 16, fontWeight: "900" },
  sub: { color: UI.gray, fontSize: 13, marginTop: 2 },
  meta: { color: UI.gray, fontSize: 12, marginTop: 4, lineHeight: 17 },
  fila: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, alignSelf: "flex-start" },
  chipText: { fontSize: 12, fontWeight: "800" },
  seccion: { color: UI.green, fontSize: 17, fontWeight: "900", marginTop: 22 },
  boton: {
    marginTop: 12,
    height: 46,
    borderRadius: 23,
    backgroundColor: UI.action,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  botonText: { color: "white", fontWeight: "900", fontSize: 15 },
  botonSuave: {
    marginTop: 10,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: UI.action,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "white",
  },
  botonSuaveText: { color: UI.action, fontWeight: "900", fontSize: 14 },
  input: {
    minHeight: 90,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: UI.border,
    backgroundColor: "white",
    padding: 12,
    color: UI.text,
    textAlignVertical: "top",
    marginTop: 8,
  },
  label: { color: UI.green, fontSize: 14, fontWeight: "900", marginTop: 16 },
  error: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center", marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: "#FDECEC" },
  errorText: { flex: 1, color: "#B42318", lineHeight: 19, minWidth: 180 },
  retry: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: "white" },
  retryText: { color: "#B42318", fontWeight: "900" },
  ok: { flexDirection: "row", gap: 8, alignItems: "center", marginTop: 12, padding: 12, borderRadius: 14, backgroundColor: "#E5F3DF" },
  okText: { flex: 1, color: "#257849", lineHeight: 19 },
  vacio: { color: UI.gray, textAlign: "center", marginVertical: 24, lineHeight: 20 },
  dato: { flexDirection: "row", gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: "#EFEBE0" },
  datoLabel: { flex: 1, color: UI.gray, fontSize: 13 },
  datoValor: { flex: 1.3, color: UI.text, fontSize: 13, fontWeight: "700" },
});
