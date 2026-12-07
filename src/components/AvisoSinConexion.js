import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import NetInfo from "@react-native-community/netinfo";

// Franja superior que avisa cuando el teléfono no tiene internet.
export default function AvisoSinConexion() {
  const insets = useSafeAreaInsets();
  const [sinRed, setSinRed] = useState(false);

  useEffect(() => {
    const revisar = (s) => setSinRed(s.isConnected === false || s.isInternetReachable === false);
    NetInfo.fetch().then(revisar).catch(() => {});
    return NetInfo.addEventListener(revisar);
  }, []);

  if (!sinRed) return null;

  return (
    <View style={[s.franja, { paddingTop: insets.top + 4 }]} pointerEvents="none" accessibilityLiveRegion="polite">
      <Ionicons name="cloud-offline-outline" size={16} color="white" />
      <Text style={s.texto}>
        Sin conexión · se muestran los datos guardados. Lo que registres se subirá al volver la señal.
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  franja: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1000,
    elevation: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingBottom: 6,
    backgroundColor: "#8A5A00",
  },
  texto: { flex: 1, color: "white", fontSize: 12, fontWeight: "700", lineHeight: 16 },
});
