import React from "react";

import {
  StyleSheet,
  Text,
  View,
} from "react-native";

import {
  SafeAreaView,
} from "react-native-safe-area-context";

import {
  Ionicons,
} from "@expo/vector-icons";

import PrimaryButton
  from "../../components/PrimaryButton";

import AuthLayout
  from "../../components/AuthLayout";

import {
  COLORS,
} from "../../theme/colors";


export default function EmailVerifiedScreen({
  navigation,
}) {
  return (
    <AuthLayout>
      <View style={styles.card}>
        <View style={styles.iconRing}>
          <View style={styles.icon}>
            <Ionicons name="checkmark" size={46} color="white" />
          </View>
        </View>

        <Text style={styles.title}>¡Correo confirmado!</Text>
        <Text style={styles.text}>
          Tu cuenta está lista. Ya puedes iniciar sesión y registrar tus
          meliponarios en KaabMap.
        </Text>
      </View>

      <PrimaryButton
        title="Iniciar sesión"
        icon="log-in-outline"
        onPress={() => navigation.replace("Login")}
        style={{ marginTop: 24 }}
      />
    </AuthLayout>
  );
}


const styles = StyleSheet.create({
  card: {
    alignItems: "center",
    paddingVertical: 28,
    paddingHorizontal: 20,
    borderRadius: 26,
    backgroundColor: "white",
    boxShadow: "0px 4px 14px rgba(6, 73, 46, 0.12)",
  },
  iconRing: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: COLORS.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  icon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    textAlign: "center",
    color: COLORS.primaryDark,
    fontSize: 26,
    fontWeight: "900",
  },
  text: {
    textAlign: "center",
    color: COLORS.gray,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
  },
});
