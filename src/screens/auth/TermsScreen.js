import React from "react";

import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { COLORS } from "../../theme/colors";
import { TERMINOS, TERMINOS_VERSION } from "../../legal/terminos";
import ModernHeader, { UI } from "../../components/ModernHeader";


export default function TermsScreen({ navigation, route }) {
  // Desde «Crear cuenta» se puede aceptar aquí mismo.
  const puedeAceptar = Boolean(route.params?.desdeRegistro);
  const insets = useSafeAreaInsets();

  // popTo regresa a la pantalla de registro existente (conserva lo
  // que el usuario ya escribió) en lugar de abrir una nueva.
  const aceptar = () => {
    navigation.popTo("Register", { aceptoTerminos: true }, { merge: true });
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <ModernHeader
          eyebrow={"VERSIÓN DEL " + TERMINOS_VERSION}
          title="Términos y condiciones"
          subtitle="Términos de uso y aviso de privacidad de KaabMap."
          onBack={() => navigation.goBack()}
        />

        <View style={styles.content}>
          {TERMINOS.map((s, i) => (
            <View key={s.titulo} style={styles.section}>
              <View style={styles.sectionHead}>
                <View style={styles.num}>
                  <Text style={styles.numText}>{i + 1}</Text>
                </View>
                <Text style={styles.sectionTitle}>{s.titulo}</Text>
              </View>
              <Text style={styles.sectionText}>{s.texto}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      {puedeAceptar && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + 14 }]}>
          <TouchableOpacity
            style={styles.primary}
            onPress={aceptar}
            accessibilityRole="button"
          >
            <Ionicons name="checkmark-circle-outline" size={20} color="white" />
            <Text style={styles.primaryText}>He leído y acepto</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}


const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.cream },
  scroll: { paddingBottom: 40 },
  content: {
    padding: 20,
    paddingBottom: 40,
    maxWidth: 680,
    width: "100%",
    alignSelf: "center",
    gap: 12,
  },
  section: {
    padding: 16,
    borderRadius: 20,
    backgroundColor: "white",
    boxShadow: UI.shadow,
  },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  num: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  numText: { color: UI.action, fontWeight: "900", fontSize: 13 },
  sectionTitle: { flex: 1, fontSize: 16, fontWeight: "900", color: UI.green },
  sectionText: { fontSize: 14, lineHeight: 21, color: "#253C30", marginTop: 8 },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: UI.cream,
    borderTopWidth: 1,
    borderTopColor: "#EEEAE0",
  },
  primary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 54,
    borderRadius: 27,
    backgroundColor: UI.action,
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
  },
  primaryText: { color: "white", fontSize: 16, fontWeight: "900" },
});
