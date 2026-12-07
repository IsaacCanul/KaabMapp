import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";

import {
  abrirEnlaceRecuperacion,
  cambiarContrasenaRecuperadaRequest,
  esEnlaceRecuperacion,
} from "../../services/authApi";
import { COLORS } from "../../theme/colors";
import AuthLayout from "../../components/AuthLayout";
import FormInput from "../../components/FormInput";
import PrimaryButton from "../../components/PrimaryButton";
import { navigationRef } from "../../navigation/navigationRef";

/*
 * Si la app se abrió desde el enlace, debajo no está la app principal:
 * se rearma la navegación con Inicio debajo para que «atrás» regrese a
 * la app en lugar de cerrarla.
 */
function irAAuth(rutas) {
  if (!navigationRef.isReady()) return;
  navigationRef.reset({
    index: 1,
    routes: [
      { name: "MainApp" },
      { name: "Auth", state: { index: rutas.length - 1, routes: rutas } },
    ],
  });
}

/*
 * Nueva contraseña.
 *
 * Se abre desde el enlace del correo «Recupera tu contraseña»
 * (kaabmap://reset-password…). Valida el enlace, pide la contraseña
 * nueva y, al guardarla, regresa a «Iniciar sesión».
 */
export default function ResetPasswordScreen({ navigation, route }) {
  const urlEnlace = Linking.useLinkingURL();
  const procesado = useRef("");

  // validando | listo | error | guardada
  const [estado, setEstado] = useState("validando");
  const [errorEnlace, setErrorEnlace] = useState("");

  const [password, setPassword] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [mostrar, setMostrar] = useState(false);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [correo, setCorreo] = useState("");

  useEffect(() => {
    // El enlace llega completo por expo-linking (incluye el fragmento #…).
    // Si no, se arma con los parámetros que pasó la navegación.
    const p = route?.params ?? {};
    const url =
      urlEnlace && esEnlaceRecuperacion(urlEnlace)
        ? urlEnlace
        : p.token_hash || p.access_token || p.error
          ? `kaabmap://reset-password?${new URLSearchParams(p).toString()}`
          : null;

    if (!url) {
      // Sin enlace todavía: puede tardar un momento en llegar.
      const t = setTimeout(() => {
        if (!procesado.current) {
          setErrorEnlace("Abre esta pantalla desde el enlace que te enviamos por correo.");
          setEstado("error");
        }
      }, 4000);
      return () => clearTimeout(t);
    }

    if (procesado.current === url) return undefined;
    procesado.current = url;

    setEstado("validando");
    abrirEnlaceRecuperacion(url)
      .then(() => setEstado("listo"))
      .catch((e) => {
        setErrorEnlace(e?.message || "No se pudo validar el enlace. Solicita uno nuevo.");
        setEstado("error");
      });
    return undefined;
  }, [urlEnlace, route?.params]);

  const guardar = async () => {
    if (password.length < 6) {
      return setError("La contraseña debe tener al menos 6 caracteres.");
    }
    if (password !== confirmacion) {
      return setError("Las contraseñas no coinciden.");
    }

    try {
      setGuardando(true);
      setError("");
      const { email } = await cambiarContrasenaRecuperadaRequest(password);
      setCorreo(email);
      setEstado("guardada");
    } catch (e) {
      setError(e?.message || "No se pudo guardar la contraseña. Inténtalo de nuevo.");
    } finally {
      setGuardando(false);
    }
  };

  const irALogin = () =>
    irAAuth([{ name: "Login", params: correo ? { email: correo } : undefined }]);

  if (estado === "validando") {
    return (
      <AuthLayout title="Nueva contraseña" subtitle="Estamos validando tu enlace…">
        <View style={styles.centro}>
          <ActivityIndicator color={COLORS.primary} size="large" />
          <Text style={styles.centroTexto}>Un momento, por favor.</Text>
        </View>
      </AuthLayout>
    );
  }

  if (estado === "error") {
    return (
      <AuthLayout
        title="No se pudo abrir el enlace"
        subtitle="Los enlaces para cambiar la contraseña vencen en 1 hora y solo se pueden usar una vez."
      >
        <View style={styles.error}>
          <Ionicons name="alert-circle-outline" size={18} color="#B42318" />
          <Text style={styles.errorText}>{errorEnlace}</Text>
        </View>
        <PrimaryButton
          title="Solicitar otro enlace"
          icon="mail-outline"
          onPress={() => irAAuth([{ name: "Login" }, { name: "ForgotPassword" }])}
          style={{ marginTop: 8 }}
        />
      </AuthLayout>
    );
  }

  if (estado === "guardada") {
    return (
      <AuthLayout
        title="Contraseña actualizada"
        subtitle="Ya puedes iniciar sesión con tu nueva contraseña."
      >
        <View style={styles.info}>
          <Ionicons name="checkmark-circle-outline" size={22} color={COLORS.primary} />
          <Text style={styles.infoText}>
            Por seguridad cerramos la sesión. Entra de nuevo con tu correo y la
            contraseña que acabas de crear.
          </Text>
        </View>
        <PrimaryButton
          title="Iniciar sesión"
          icon="log-in-outline"
          onPress={irALogin}
          style={{ marginTop: 8 }}
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Nueva contraseña"
      subtitle="Escribe la contraseña que usarás para entrar a KaabMap."
    >
      <FormInput
        label="Nueva contraseña"
        icon="lock-closed-outline"
        value={password}
        onChangeText={(v) => {
          setPassword(v);
          setError("");
        }}
        placeholder="Mínimo 6 caracteres"
        secureTextEntry={!mostrar}
        onToggleSecure={() => setMostrar((m) => !m)}
        autoCapitalize="none"
        autoComplete="new-password"
      />

      <FormInput
        label="Confirmar contraseña"
        icon="lock-closed-outline"
        value={confirmacion}
        onChangeText={(v) => {
          setConfirmacion(v);
          setError("");
        }}
        placeholder="Repite la contraseña"
        secureTextEntry={!mostrar}
        autoCapitalize="none"
        autoComplete="new-password"
        onSubmitEditing={guardar}
      />

      {error ? (
        <View style={styles.error}>
          <Ionicons name="alert-circle-outline" size={18} color="#B42318" />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <PrimaryButton
        title="Guardar contraseña"
        icon="checkmark-outline"
        loading={guardando}
        onPress={guardar}
        style={{ marginTop: 8 }}
      />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  centro: { alignItems: "center", paddingVertical: 30, gap: 12 },
  centroTexto: { color: COLORS.gray, fontSize: 14 },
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
