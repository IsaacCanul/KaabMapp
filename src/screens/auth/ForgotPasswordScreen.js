import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { resetPasswordRequest } from "../../services/authApi";
import { validateEmail } from "../../utils/validators";
import { COLORS } from "../../theme/colors";
import AuthLayout from "../../components/AuthLayout";
import FormInput from "../../components/FormInput";
import PrimaryButton from "../../components/PrimaryButton";

export default function ForgotPasswordScreen({ navigation }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const send = async () => {
    // validateEmail devuelve true cuando el correo es válido.
    if (!validateEmail(email)) {
      setMessage("");
      return setError("Escribe un correo electrónico válido.");
    }

    try {
      setLoading(true);
      setError("");
      await resetPasswordRequest(email);
      setMessage("Si el correo está registrado, te enviaremos un enlace para crear una nueva contraseña.");
    } catch (err) {
      setError(err?.message || "No se pudo solicitar la recuperación.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Recuperar contraseña"
      subtitle="Escribe el correo de tu cuenta y te enviaremos las instrucciones."
      onBack={() => navigation.goBack()}
    >
      <FormInput
        label="Correo electrónico"
        icon="mail-outline"
        value={email}
        onChangeText={(v) => {
          setEmail(v);
          setError("");
        }}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="nombre@correo.com"
        onSubmitEditing={send}
      />

      {message ? (
        <View style={styles.info}>
          <Ionicons name="mail-open-outline" size={20} color={COLORS.primary} />
          <Text style={styles.infoText}>{message}</Text>
        </View>
      ) : null}

      {error ? (
        <View style={styles.error}>
          <Ionicons name="alert-circle-outline" size={18} color="#B42318" />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <PrimaryButton
        title="Enviar instrucciones"
        icon="send-outline"
        loading={loading}
        onPress={send}
        style={{ marginTop: 8 }}
      />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  info: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: COLORS.primarySoft,
    marginBottom: 12,
  },
  infoText: { flex: 1, color: COLORS.primaryDark, fontSize: 13, lineHeight: 19 },
  error: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#FDECEC",
    marginBottom: 12,
  },
  errorText: { flex: 1, color: "#B42318", fontSize: 13, lineHeight: 18 },
});
