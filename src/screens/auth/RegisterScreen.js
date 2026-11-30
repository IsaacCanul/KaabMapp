import React, {
  useEffect,
  useState,
} from "react";

import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import {
  Ionicons,
} from "@expo/vector-icons";

import AuthLayout
  from "../../components/AuthLayout";

import FormInput
  from "../../components/FormInput";

import PrimaryButton
  from "../../components/PrimaryButton";

import {
  registerRequest,
} from "../../services/authApi";

import {
  AVISO_PRIVACIDAD_VERSION,
  TERMINOS_VERSION,
} from "../../legal/terminos";

import {
  COLORS,
} from "../../theme/colors";



export default function RegisterScreen({
  navigation,
  route,
}) {
  // Aceptación obligatoria de términos y aviso de privacidad.
  const [aceptaTerminos, setAceptaTerminos] =
    useState(false);

  // «He leído y acepto» en la pantalla de términos regresa aquí.
  useEffect(() => {
    if (route?.params?.aceptoTerminos) {
      setAceptaTerminos(true);
      setError("");
      navigation.setParams({ aceptoTerminos: undefined });
    }
  }, [route?.params?.aceptoTerminos]);

  const [form, setForm] =
    useState({
      nombre: "",
      apellidos: "",
      email: "",
      telefono: "",
      institucionEmpresa: "",
      password: "",
      confirmPassword: "",
    });

  const [
    showPassword,
    setShowPassword,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState("");

  const [
    loading,
    setLoading,
  ] = useState(false);


  const setField = (
    key,
    value
  ) => {
    setForm(
      (prev) => ({
        ...prev,
        [key]: value,
      })
    );
  };


  const handleRegister =
    async () => {
      setError("");

      const nombre =
        String(
          form.nombre ?? ""
        ).trim();

      const apellidos =
        String(
          form.apellidos ?? ""
        ).trim();

      const email =
        String(
          form.email ?? ""
        )
          .trim()
          .toLowerCase();

      const telefono =
        String(
          form.telefono ?? ""
        ).trim();

      const institucion =
        String(
          form.institucionEmpresa ??
          ""
        ).trim();

      const password =
        form.password ?? "";

      const confirmPassword =
        form.confirmPassword ?? "";


      /*
       * =========================
       * VALIDACIONES
       * =========================
       */

      if (!nombre) {
        setError(
          "Escribe tu nombre."
        );
        return;
      }

      if (!apellidos) {
        setError(
          "Escribe tus apellidos."
        );
        return;
      }

      if (!email) {
        setError(
          "Escribe tu correo electrónico."
        );
        return;
      }

      const emailRegex =
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (
        !emailRegex.test(email)
      ) {
        setError(
          "Escribe un correo electrónico válido."
        );
        return;
      }

      if (!telefono) {
        setError(
          "Escribe un número telefónico."
        );
        return;
      }

      if (!password) {
        setError(
          "Escribe una contraseña."
        );
        return;
      }

      if (
        password.length < 8
      ) {
        setError(
          "La contraseña debe tener al menos 8 caracteres."
        );
        return;
      }

      if (
        password !==
        confirmPassword
      ) {
        setError(
          "Las contraseñas no coinciden."
        );
        return;
      }


      if (!aceptaTerminos) {
        setError(
          "Para crear tu cuenta debes aceptar los Términos y condiciones y el Aviso de privacidad."
        );
        return;
      }


      /*
       * =========================
       * REGISTRO EN SUPABASE
       * =========================
       */

      try {
        setLoading(true);

        console.log(
          "Creando cuenta..."
        );

        const result =
          await registerRequest({
            nombre,
            apellidos,
            email,
            telefono,
            institucion,
            password,
            terminosVersion:
              TERMINOS_VERSION,

            avisoPrivacidadVersion:
              AVISO_PRIVACIDAD_VERSION,
          });

        console.log(
          "USUARIO CREADO:",
          result.user?.email
        );

        console.log(
          "REQUIERE CONFIRMACIÓN:",
          result.requiresVerification
        );


        /*
         * Si Supabase exige
         * confirmación de correo:
         */
        if (
          result.requiresVerification
        ) {
          navigation.replace(
            "EmailVerificationPending",
            {
              email,
            }
          );

          return;
        }


        /*
         * Si Supabase tiene desactivada
         * la confirmación de correo,
         * puede devolver sesión
         * inmediatamente.
         *
         * Aun así mandamos al Login.
         */
        navigation.replace(
          "Login",
          {
            email,
          }
        );

      } catch (err) {
        console.error(
          "REGISTER ERROR:",
          err
        );

        const message =
          err?.message ?? "";

        const lower =
          message.toLowerCase();


        if (
          lower.includes(
            "already registered"
          ) ||
          lower.includes(
            "already been registered"
          )
        ) {
          setError(
            "Ya existe una cuenta con este correo."
          );

        } else if (
          lower.includes(
            "invalid api key"
          )
        ) {
          setError(
            "La configuración de Supabase no es válida."
          );

        } else if (
          lower.includes(
            "password"
          )
        ) {
          setError(
            message
          );

        } else {
          setError(
            message ||
              "No se pudo crear la cuenta."
          );
        }

      } finally {
        setLoading(false);
      }
    };


  return (
    <AuthLayout
      title="Crear cuenta"
      subtitle="Únete a KaabMap para registrar tus meliponarios y compartirlos en el mapa."
      onBack={() => navigation.goBack()}
    >
      {/* DATOS PERSONALES */}
      <Text style={styles.group}>Tus datos</Text>

      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <FormInput
            label="Nombre(s)"
            icon="person-outline"
            value={form.nombre}
            onChangeText={(value) => setField("nombre", value)}
            placeholder="Nombre"
            autoCapitalize="words"
          />
        </View>
        <View style={{ flex: 1 }}>
          <FormInput
            label="Apellidos"
            value={form.apellidos}
            onChangeText={(value) => setField("apellidos", value)}
            placeholder="Apellidos"
            autoCapitalize="words"
          />
        </View>
      </View>

      <FormInput
        label="Correo electrónico"
        icon="mail-outline"
        value={form.email}
        onChangeText={(value) => setField("email", value)}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        placeholder="nombre@correo.com"
      />

      <FormInput
        label="Teléfono"
        icon="call-outline"
        value={form.telefono}
        onChangeText={(value) => setField("telefono", value)}
        keyboardType="phone-pad"
        placeholder="985 000 0000"
      />

      {/* CONTRASEÑA */}
      <Text style={styles.group}>Seguridad</Text>

      <FormInput
        label="Contraseña"
        icon="lock-closed-outline"
        value={form.password}
        onChangeText={(value) => setField("password", value)}
        secureTextEntry={!showPassword}
        rightIcon={showPassword ? "eye-outline" : "eye-off-outline"}
        onRightIconPress={() => setShowPassword((value) => !value)}
        placeholder="Mínimo 8 caracteres"
        autoCapitalize="none"
      />

      {/* Indicador de longitud */}
      <View style={styles.strength}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[
              styles.strengthBar,
              form.password.length >= 2 + i * 2 && {
                backgroundColor:
                  form.password.length >= 8 ? COLORS.primary : COLORS.honey,
              },
            ]}
          />
        ))}
        <Text style={styles.strengthText}>
          {form.password.length >= 8
            ? "Longitud correcta"
            : `${Math.max(0, 8 - form.password.length)} caracteres más`}
        </Text>
      </View>

      <FormInput
        label="Confirmar contraseña"
        icon="shield-checkmark-outline"
        value={form.confirmPassword}
        onChangeText={(value) => setField("confirmPassword", value)}
        secureTextEntry={!showPassword}
        placeholder="Repite tu contraseña"
        autoCapitalize="none"
        error={
          form.confirmPassword && form.confirmPassword !== form.password
            ? "Las contraseñas no coinciden."
            : undefined
        }
      />

      {/* TÉRMINOS Y CONDICIONES */}
      <TouchableOpacity
        style={[styles.terms, aceptaTerminos && styles.termsActive]}
        onPress={() => {
          setAceptaTerminos((v) => !v);
          setError("");
        }}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: aceptaTerminos }}
        accessibilityLabel="Acepto los Términos y condiciones y el Aviso de privacidad"
        activeOpacity={0.85}
      >
        <View style={[styles.check, aceptaTerminos && styles.checkOn]}>
          {aceptaTerminos ? (
            <Ionicons name="checkmark" size={16} color="white" />
          ) : null}
        </View>

        <Text style={styles.termsText}>
          Acepto los{" "}
          <Text
            style={styles.termsLink}
            onPress={() =>
              navigation.navigate("Terms", { desdeRegistro: true })
            }
            accessibilityRole="link"
          >
            Términos y condiciones y el Aviso de privacidad
          </Text>{" "}
          de KaabMap.
        </Text>
      </TouchableOpacity>

      {/* ERROR */}
      {error ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={18} color="#B42318" />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <PrimaryButton
        title="Crear cuenta"
        icon="person-add-outline"
        loading={loading}
        onPress={handleRegister}
        style={{ marginTop: 18 }}
      />

      <View style={styles.loginRow}>
        <Text style={styles.loginText}>¿Ya tienes cuenta? </Text>
        <TouchableOpacity onPress={() => navigation.navigate("Login")}>
          <Text style={styles.link}>Inicia sesión</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.note}>
        <Ionicons name="information-circle-outline" size={16} color={COLORS.gray} />
        <Text style={styles.noteText}>
          El personal de campo se crea o asigna desde el sistema administrativo.
        </Text>
      </View>
    </AuthLayout>
  );
}


const styles = StyleSheet.create({
  group: {
    color: COLORS.primaryDark,
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginTop: 4,
    marginBottom: 12,
  },
  row: {
    flexDirection: "row",
    gap: 10,
  },
  strength: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: -6,
    marginBottom: 14,
  },
  strengthBar: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#E6E1D5",
  },
  strengthText: {
    marginLeft: 6,
    color: COLORS.gray,
    fontSize: 11,
    fontWeight: "700",
  },
  terms: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: "#F4F2EA",
    borderWidth: 1.5,
    borderColor: "transparent",
    marginTop: 4,
  },
  termsActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: "#BFD8C4",
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#B8B3A6",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkOn: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  termsText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
    color: COLORS.text,
  },
  termsLink: {
    color: COLORS.primary,
    fontWeight: "800",
    textDecorationLine: "underline",
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
    borderRadius: 14,
    padding: 12,
    backgroundColor: "#FDECEC",
  },
  errorText: {
    flex: 1,
    color: "#B42318",
    fontSize: 13,
    lineHeight: 18,
  },
  loginRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 20,
  },
  loginText: {
    color: COLORS.gray,
  },
  link: {
    color: COLORS.primary,
    fontWeight: "900",
  },
  note: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 16,
  },
  noteText: {
    flexShrink: 1,
    color: COLORS.gray,
    fontSize: 12,
    textAlign: "center",
  },
});
