import React from "react";
import {
  Alert,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { UI } from "./ModernHeader";

const WHATSAPP = "#1FA855";

/*
 * Número para WhatsApp en formato internacional (sin «+»).
 * En WhatsApp los celulares de México siguen registrados como 52 + 1 +
 * 10 dígitos; con solo «52» algunos números aparecen como «Invitar a
 * WhatsApp» aunque sí tengan cuenta.
 */
export function numeroWhatsApp(telefono) {
  const digitos = String(telefono ?? "").replace(/\D/g, "");
  if (digitos.length === 10) return `521${digitos}`;
  // Ya trae la clave 52 sin el 1.
  if (digitos.length === 12 && digitos.startsWith("52")) {
    return `521${digitos.slice(2)}`;
  }
  return digitos;
}

// 9851234567 → 985 123 4567
function mostrarNumero(telefono) {
  const d = String(telefono ?? "").replace(/\D/g, "");
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : d;
}

function aviso(mensaje) {
  if (Platform.OS === "web") globalThis.alert?.(mensaje);
  else Alert.alert("Contactar productor", mensaje);
}

/*
 * Hoja para elegir cómo contactar al productor: llamada o WhatsApp.
 *
 * - telefono: número del productor.
 * - nombre:   nombre del meliponario o punto de venta (para el mensaje).
 */
export default function ContactarSheet({ visible, onClose, telefono, nombre }) {
  const insets = useSafeAreaInsets();
  const digitos = String(telefono ?? "").replace(/\D/g, "");

  const abrir = async (url, error) => {
    onClose?.();
    try {
      await Linking.openURL(url);
    } catch {
      aviso(error);
    }
  };

  const llamar = () =>
    abrir(`tel:${digitos}`, "No se pudo abrir la aplicación de teléfono.");

  const whatsapp = () => {
    const texto = nombre
      ? `Hola, vi «${nombre}» en KaabMap y me gustaría más información.`
      : "Hola, vi tu meliponario en KaabMap y me gustaría más información.";
    abrir(
      `https://wa.me/${numeroWhatsApp(digitos)}?text=${encodeURIComponent(texto)}`,
      "No se pudo abrir WhatsApp."
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.fondo} onPress={onClose} accessibilityLabel="Cerrar">
        <Pressable style={[s.hoja, { paddingBottom: insets.bottom + 18 }]} onPress={() => {}}>
          <View style={s.asa} />

          <Text style={s.titulo}>Contactar productor</Text>
          <Text style={s.numero}>{mostrarNumero(digitos)}</Text>
          <Text style={s.ayuda}>¿Cómo quieres comunicarte?</Text>

          <TouchableOpacity style={s.opcion} onPress={llamar} accessibilityRole="button">
            <View style={[s.icono, { backgroundColor: UI.soft }]}>
              <Ionicons name="call" size={22} color={UI.action} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.opcionTitulo}>Llamar</Text>
              <Text style={s.opcionTexto}>Abre la app de teléfono</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={UI.gray} />
          </TouchableOpacity>

          <TouchableOpacity style={s.opcion} onPress={whatsapp} accessibilityRole="button">
            <View style={[s.icono, { backgroundColor: "#E4F6EA" }]}>
              <Ionicons name="logo-whatsapp" size={24} color={WHATSAPP} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.opcionTitulo}>WhatsApp</Text>
              <Text style={s.opcionTexto}>Envía un mensaje</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={UI.gray} />
          </TouchableOpacity>

          <TouchableOpacity style={s.cancelar} onPress={onClose} accessibilityRole="button">
            <Text style={s.cancelarTexto}>Cancelar</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  fondo: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  hoja: {
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    backgroundColor: UI.cream,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  asa: {
    alignSelf: "center",
    width: 42,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#D8D2C4",
    marginBottom: 16,
  },
  titulo: { fontSize: 20, fontWeight: "900", color: UI.text, textAlign: "center" },
  numero: {
    fontSize: 16,
    fontWeight: "800",
    color: UI.action,
    textAlign: "center",
    marginTop: 4,
  },
  ayuda: { fontSize: 14, color: UI.gray, textAlign: "center", marginTop: 6, marginBottom: 16 },
  opcion: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "white",
    borderRadius: 18,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: UI.border,
  },
  icono: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  opcionTitulo: { fontSize: 16, fontWeight: "900", color: UI.text },
  opcionTexto: { fontSize: 13, color: UI.gray, marginTop: 2 },
  cancelar: { alignItems: "center", paddingVertical: 14, marginTop: 2 },
  cancelarTexto: { fontSize: 15, fontWeight: "800", color: UI.gray },
});
