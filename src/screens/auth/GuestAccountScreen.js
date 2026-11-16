import React from "react";
import { StyleSheet, Text, View } from "react-native";

import AuthLayout from "../../components/AuthLayout";
import PrimaryButton from "../../components/PrimaryButton";
import BeeIcon from "../../components/BeeIcons";
import { UI } from "../../components/ModernHeader";
import { openLogin, openRegister } from "../../navigation/navigationRef";

const BENEFICIOS = [
  ["jobon", "Registra tus meliponarios", "Jobones, cajas, especies y fotos."],
  ["pin", "Aparece en el mapa", "Que otros conozcan tu meliponario."],
  ["frasco", "Muestra tus productos", "Miel, propóleo, polen y más."],
];

export default function GuestAccountScreen() {
  return (
    <AuthLayout
      title="Tu cuenta de KaabMap"
      subtitle="Puedes explorar el mapa sin registrarte. Con una cuenta además puedes:"
    >
      <View style={styles.list}>
        {BENEFICIOS.map(([icono, titulo, texto]) => (
          <View key={titulo} style={styles.item}>
            <View style={styles.icon}>
              <BeeIcon name={icono} size={26} color={UI.action} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>{titulo}</Text>
              <Text style={styles.itemText}>{texto}</Text>
            </View>
          </View>
        ))}
      </View>

      <PrimaryButton
        title="Iniciar sesión"
        icon="log-in-outline"
        onPress={() => openLogin()}
      />
      <PrimaryButton
        title="Crear cuenta"
        icon="person-add-outline"
        outline
        onPress={() => openRegister()}
        style={{ marginTop: 10 }}
      />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 10,
    marginBottom: 22,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 20,
    backgroundColor: "white",
    boxShadow: UI.shadow,
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  itemTitle: {
    color: UI.text,
    fontSize: 15,
    fontWeight: "900",
  },
  itemText: {
    color: UI.gray,
    fontSize: 12,
    marginTop: 2,
  },
});
