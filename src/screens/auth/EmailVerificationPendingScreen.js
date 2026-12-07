import React, {
  useState,
} from "react";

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
  resendVerificationRequest,
} from "../../services/authApi";

import {
  COLORS,
} from "../../theme/colors";


export default function EmailVerificationPendingScreen({
  navigation,
  route,
}) {
  const email =
    route?.params
      ?.email ??
    "";

  const [
    loading,
    setLoading,
  ] =
    useState(false);

  const [
    message,
    setMessage,
  ] =
    useState("");

  const [
    error,
    setError,
  ] =
    useState("");


  const handleResend =
    async () => {
      setMessage("");
      setError("");

      try {
        setLoading(true);

        await resendVerificationRequest(
          email
        );

        setMessage(
          "Te enviamos un nuevo enlace de confirmación."
        );

      } catch (err) {
        console.error(
          "RESEND ERROR:",
          err
        );

        setError(
          err?.message ||
            "No se pudo reenviar el correo."
        );

      } finally {
        setLoading(false);
      }
    };


  return (
    <AuthLayout
      title="Revisa tu correo"
      subtitle="Te enviamos un enlace para confirmar tu cuenta."
      onBack={navigation.canGoBack?.() ? () => navigation.goBack() : undefined}
    >
      <View style={styles.card}>
        <View style={styles.icon}>
          <Ionicons name="mail-unread-outline" size={34} color={COLORS.primary} />
        </View>
        <Text style={styles.label}>Lo enviamos a</Text>
        <Text style={styles.email}>{email || "tu correo"}</Text>
      </View>

      <View style={styles.steps}>
        {[
          ["1", "Abre el mensaje de KaabMap en tu correo."],
          ["2", "Pulsa el enlace de confirmación."],
          ["3", "Regresa aquí e inicia sesión."],
        ].map(([n, t]) => (
          <View key={n} style={styles.step}>
            <View style={styles.stepNum}>
              <Text style={styles.stepNumText}>{n}</Text>
            </View>
            <Text style={styles.stepText}>{t}</Text>
          </View>
        ))}
      </View>

      {message ? (
        <View style={styles.success}>
          <Ionicons name="checkmark-circle-outline" size={18} color={COLORS.primary} />
          <Text style={styles.successText}>{message}</Text>
        </View>
      ) : null}

      {error ? (
        <View style={styles.error}>
          <Ionicons name="alert-circle-outline" size={18} color="#B42318" />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <PrimaryButton
        title="Ir a iniciar sesión"
        icon="log-in-outline"
        onPress={() => navigation.navigate("Login", { email })}
      />

      <PrimaryButton
        title={loading ? "Reenviando..." : "Reenviar correo"}
        icon="refresh-outline"
        outline
        disabled={loading}
        onPress={handleResend}
        style={{ marginTop: 10 }}
      />

      <Text style={styles.help}>
        ¿No lo ves? Revisa la carpeta de spam o correo no deseado.
      </Text>
    </AuthLayout>
  );
}


const styles = StyleSheet.create({
  card: {
    alignItems: "center",
    padding: 20,
    borderRadius: 24,
    backgroundColor: "white",
    boxShadow: "0px 4px 14px rgba(6, 73, 46, 0.12)",
  },
  icon: {
    width: 70,
    height: 70,
    borderRadius: 24,
    backgroundColor: COLORS.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  label: { color: COLORS.gray, fontSize: 12, fontWeight: "700" },
  email: {
    color: COLORS.primaryDark,
    fontSize: 16,
    fontWeight: "900",
    marginTop: 2,
    textAlign: "center",
  },
  steps: { gap: 10, marginVertical: 20 },
  step: { flexDirection: "row", alignItems: "center", gap: 12 },
  stepNum: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.honeySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumText: { color: "#926000", fontWeight: "900" },
  stepText: { flex: 1, color: COLORS.text, fontSize: 14, lineHeight: 20 },
  success: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: COLORS.primarySoft,
    marginBottom: 12,
  },
  successText: { flex: 1, color: COLORS.primaryDark, fontSize: 13 },
  error: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#FDECEC",
    marginBottom: 12,
  },
  errorText: { flex: 1, color: "#B42318", fontSize: 13 },
  help: {
    color: COLORS.gray,
    fontSize: 12,
    textAlign: "center",
    marginTop: 16,
  },
});
