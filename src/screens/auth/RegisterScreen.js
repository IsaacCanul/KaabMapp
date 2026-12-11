import React, {
  useEffect,
  useState,
} from "react";

import {
  ActivityIndicator,
  Image,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import * as ImagePicker
  from "expo-image-picker";

import * as ImageManipulator
  from "expo-image-manipulator";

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
  enviarFotoDeRegistro,
  generarTokenFotoRegistro,
} from "../../services/fotoPerfilRegistro";

import {
  AVISO_PRIVACIDAD_VERSION,
  CONSENTIMIENTOS,
  TERMINOS_VERSION,
} from "../../legal/terminos";

import {
  COLORS,
} from "../../theme/colors";



export default function RegisterScreen({
  navigation,
  route,
}) {
  // Casillas de términos, aviso de privacidad y autorizaciones (todas
  // obligatorias). id de la casilla -> marcada.
  const [aceptadas, setAceptadas] =
    useState({});
  const aceptaTerminos = CONSENTIMIENTOS.every(
    (c) => aceptadas[c.id]
  );
  const alternarCasilla = (id) => {
    setAceptadas((a) => ({ ...a, [id]: !a[id] }));
    setError("");
  };
  const alternarTodas = () => {
    const marcar = !aceptaTerminos;
    setAceptadas(
      Object.fromEntries(
        CONSENTIMIENTOS.map((c) => [c.id, marcar])
      )
    );
    setError("");
  };

  // «He leído y acepto» en la pantalla de términos marca los términos y el
  // aviso de privacidad (están en el mismo documento).
  useEffect(() => {
    if (route?.params?.aceptoTerminos) {
      setAceptadas((a) => ({
        ...a,
        terminos: true,
        privacidad: true,
      }));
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

  // Foto de perfil opcional: { uri, base64?, mimeType }.
  const [foto, setFoto] = useState(null);
  const [preparandoFoto, setPreparandoFoto] = useState(false);

  const elegirFoto = async () => {
    if (preparandoFoto || loading) return;
    try {
      setPreparandoFoto(true);
      setError("");

      if (Platform.OS !== "web") {
        const permiso = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permiso.granted) {
          setError("Necesitamos permiso para acceder a tus fotografías.");
          return;
        }
      }

      const resultado = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.75,
      });
      if (resultado.canceled || !resultado.assets?.length) return;

      // Igual que en Mi perfil: 512 × 512 en JPEG.
      const procesada = await ImageManipulator.manipulateAsync(
        resultado.assets[0].uri,
        [{ resize: { width: 512, height: 512 } }],
        {
          compress: 0.7,
          format: ImageManipulator.SaveFormat.JPEG,
          base64: Platform.OS === "web",
        }
      );

      setFoto({
        uri: procesada.uri,
        base64: procesada.base64 ?? null,
        mimeType: "image/jpeg",
      });
    } catch (e) {
      setError(e?.message ?? "No se pudo preparar la fotografía.");
    } finally {
      setPreparandoFoto(false);
    }
  };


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
        password.length < 6
      ) {
        setError(
          "La contraseña debe tener al menos 6 caracteres."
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
          "Para crear tu cuenta marca todas las casillas de Términos y condiciones, Aviso de privacidad y autorizaciones."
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

        // Permiso temporal para subir la foto sin sesión iniciada.
        const fotoToken = foto
          ? await generarTokenFotoRegistro()
          : null;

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

            fotoRegistroToken:
              fotoToken,
          });

        // La foto nunca bloquea el registro: si no se puede subir ahora,
        // se sube sola en el primer inicio de sesión en este teléfono.
        if (foto) {
          await enviarFotoDeRegistro({
            userId: result.user?.id,
            email,
            token: fotoToken,
            foto,
          });
        }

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
            "No pudimos crear tu cuenta en este momento. Inténtalo más tarde."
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
      {/* FOTO DE PERFIL (OPCIONAL) */}
      <View style={styles.fotoBloque}>
        <TouchableOpacity
          style={styles.fotoCirculo}
          onPress={elegirFoto}
          disabled={preparandoFoto || loading}
          accessibilityRole="button"
          accessibilityLabel={foto ? "Cambiar foto de perfil" : "Agregar foto de perfil"}
          activeOpacity={0.85}
        >
          {preparandoFoto ? (
            <ActivityIndicator color={COLORS.primary} />
          ) : foto ? (
            <Image source={{ uri: foto.uri }} style={styles.fotoImagen} />
          ) : (
            <Ionicons name="camera-outline" size={30} color={COLORS.primary} />
          )}
        </TouchableOpacity>

        <View style={styles.fotoTextos}>
          <Text style={styles.fotoTitulo}>
            {foto ? "Foto de perfil lista" : "Foto de perfil"}
          </Text>
          <Text style={styles.fotoAyuda}>
            Opcional. Puedes agregarla o cambiarla después en Mi perfil.
          </Text>
          {foto ? (
            <TouchableOpacity
              onPress={() => setFoto(null)}
              disabled={loading}
              accessibilityRole="button"
            >
              <Text style={styles.fotoQuitar}>Quitar foto</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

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
        placeholder="Mínimo 6 caracteres"
        autoCapitalize="none"
      />

      {/* Indicador de longitud */}
      <View style={styles.strength}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[
              styles.strengthBar,
              form.password.length >= Math.ceil(((i + 1) * 6) / 4) && {
                backgroundColor:
                  form.password.length >= 6 ? COLORS.primary : COLORS.honey,
              },
            ]}
          />
        ))}
        <Text style={styles.strengthText}>
          {form.password.length >= 6
            ? "Longitud correcta"
            : `${Math.max(0, 6 - form.password.length)} caracteres más`}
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

      {/* TÉRMINOS, AVISO DE PRIVACIDAD Y AUTORIZACIONES */}
      <View style={styles.terms}>
        <Text style={styles.termsTitle}>
          Términos y autorizaciones
        </Text>

        <TouchableOpacity
          style={[styles.termsRow, styles.termsAll]}
          onPress={alternarTodas}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: aceptaTerminos }}
          accessibilityLabel="Aceptar todo"
          activeOpacity={0.85}
        >
          <View style={[styles.check, aceptaTerminos && styles.checkOn]}>
            {aceptaTerminos ? (
              <Ionicons name="checkmark" size={16} color="white" />
            ) : null}
          </View>
          <Text style={[styles.termsText, styles.termsAllText]}>
            Aceptar todo
          </Text>
        </TouchableOpacity>

        {CONSENTIMIENTOS.map((c) => {
          const marcada = Boolean(aceptadas[c.id]);
          return (
            <TouchableOpacity
              key={c.id}
              style={[styles.termsRow, marcada && styles.termsActive]}
              onPress={() => alternarCasilla(c.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: marcada }}
              accessibilityLabel={`${c.antes}${c.enlace ?? ""}${c.despues ?? ""}`}
              activeOpacity={0.85}
            >
              <View style={[styles.check, marcada && styles.checkOn]}>
                {marcada ? (
                  <Ionicons name="checkmark" size={16} color="white" />
                ) : null}
              </View>

              <Text style={styles.termsText}>
                {c.antes}
                {c.enlace ? (
                  <Text
                    style={styles.termsLink}
                    onPress={() =>
                      navigation.navigate("Terms", { desdeRegistro: true })
                    }
                    accessibilityRole="link"
                  >
                    {c.enlace}
                  </Text>
                ) : null}
                {c.despues ?? ""}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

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
  fotoBloque: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 18,
  },
  fotoCirculo: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 2,
    borderColor: "#BFD8C4",
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  fotoImagen: {
    width: "100%",
    height: "100%",
  },
  fotoTextos: {
    flex: 1,
    gap: 3,
  },
  fotoTitulo: {
    color: COLORS.primaryDark,
    fontSize: 15,
    fontWeight: "900",
  },
  fotoAyuda: {
    color: COLORS.gray,
    fontSize: 12,
    lineHeight: 17,
  },
  fotoQuitar: {
    color: COLORS.error,
    fontSize: 13,
    fontWeight: "800",
    marginTop: 4,
  },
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
    padding: 12,
    borderRadius: 18,
    backgroundColor: "#F4F2EA",
    marginTop: 4,
    gap: 8,
  },
  termsTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: COLORS.primary,
    marginLeft: 2,
    marginBottom: 2,
  },
  termsRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "white",
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  termsAll: {
    backgroundColor: "transparent",
    paddingVertical: 6,
  },
  termsAllText: {
    fontWeight: "800",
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
