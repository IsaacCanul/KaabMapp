import React, {
  useState,
} from "react";

import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import {
  Ionicons,
} from "@expo/vector-icons";

import {
  SafeAreaView,
} from "react-native-safe-area-context";

import AuthLayout
  from "../../components/AuthLayout";

import FormInput
  from "../../components/FormInput";

import PrimaryButton
  from "../../components/PrimaryButton";

import {
  useAuth,
} from "../../context/AuthContext";

import {
  validateEmail,
} from "../../utils/validators";

import {
  COLORS,
} from "../../theme/colors";


export default function LoginScreen({
  navigation,
  route,
}) {
  const {
    login,
  } = useAuth();

  const [
    email,
    setEmail,
  ] =
    useState(
      route?.params
        ?.email ??
      ""
    );

  const [
    password,
    setPassword,
  ] =
    useState("");

  const [
    showPassword,
    setShowPassword,
  ] =
    useState(false);

  const [
    loading,
    setLoading,
  ] =
    useState(false);

  const [
    error,
    setError,
  ] =
    useState("");


  const handleLogin =
    async () => {
      setError("");

      const normalizedEmail =
        email
          .trim()
          .toLowerCase();

      if (!normalizedEmail) {
        setError(
          "Ingresa tu correo electrónico."
        );
        return;
      }

      if (
        !validateEmail(
          normalizedEmail
        )
      ) {
        setError(
          "Ingresa un correo electrónico válido."
        );
        return;
      }

      if (!password) {
        setError(
          "Ingresa tu contraseña."
        );
        return;
      }

      try {
        setLoading(true);

        console.log(
          "Intentando login..."
        );

        const result =
          await login(
            normalizedEmail,
            password
          );

        console.log(
          "LOGIN CORRECTO:",
          result.user
            ?.email
        );

        console.log(
          "PERFIL:",
          result.perfil
        );

        /*
         * AuthStack está dentro del
         * navigator raíz.
         */
        navigation
          .getParent()
          ?.reset({
            index: 0,

            routes: [
              {
                name:
                  "MainApp",
              },
            ],
          });

      } catch (err) {
        console.error(
          "LOGIN ERROR:",
          err
        );

        const message =
          err?.message ??
          "";

        if (
          message ===
          "Invalid login credentials"
        ) {
          setError(
            "Correo o contraseña incorrectos."
          );

        } else if (
          message ===
          "Email not confirmed"
        ) {
          setError(
            "Debes confirmar tu correo antes de iniciar sesión."
          );

        } else {
          setError(
            message ||
              "No se pudo iniciar sesión."
          );
        }

      } finally {
        setLoading(false);
      }
    };


  return (
    <AuthLayout
      title="Bienvenido de vuelta"
      subtitle="Inicia sesión para administrar tus meliponarios."
      onBack={navigation.canGoBack?.() ? () => navigation.goBack() : undefined}
    >
      <FormInput
        label="Correo electrónico"
        icon="mail-outline"
        value={email}
        onChangeText={setEmail}
        placeholder="correo@ejemplo.com"
        keyboardType="email-address"
        autoCapitalize="none"
      />

      <FormInput
        label="Contraseña"
        icon="lock-closed-outline"
        value={password}
        onChangeText={setPassword}
        placeholder="Tu contraseña"
        secureTextEntry={!showPassword}
        rightIcon={showPassword ? "eye-outline" : "eye-off-outline"}
        onRightIconPress={() => setShowPassword((value) => !value)}
        onSubmitEditing={handleLogin}
        returnKeyType="go"
      />

      <TouchableOpacity
        onPress={() => navigation.navigate("ForgotPassword")}
        style={styles.forgot}
      >
        <Text style={styles.link}>¿Olvidaste tu contraseña?</Text>
      </TouchableOpacity>

      {error ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={18} color="#B42318" />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <PrimaryButton
        title={loading ? "Iniciando sesión..." : "Iniciar sesión"}
        icon={loading ? undefined : "log-in-outline"}
        disabled={loading}
        onPress={handleLogin}
      />

      <View style={styles.divider}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>¿Eres nuevo en KaabMap?</Text>
        <View style={styles.dividerLine} />
      </View>

      <PrimaryButton
        title="Crear una cuenta"
        outline
        icon="person-add-outline"
        onPress={() => navigation.navigate("Register")}
      />
    </AuthLayout>
  );
}


const styles = StyleSheet.create({
  forgot: {
    alignSelf: "flex-end",
    marginTop: -2,
    marginBottom: 18,
  },
  link: {
    color: COLORS.primary,
    fontWeight: "800",
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FDECEC",
    padding: 12,
    borderRadius: 14,
    marginBottom: 14,
  },
  errorText: {
    flex: 1,
    color: "#B42318",
    lineHeight: 19,
  },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginVertical: 22,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerText: {
    color: COLORS.gray,
    fontSize: 12,
    fontWeight: "700",
  },
});
