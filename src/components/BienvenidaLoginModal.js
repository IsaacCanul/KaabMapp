import React, { useEffect, useState } from "react";
import {
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { useAuth } from "../context/AuthContext";
import { navigationRef } from "../navigation/navigationRef";
import BeeIcon from "./BeeIcons";
import { UI } from "./ModernHeader";

// Se guarda en el dispositivo para mostrar la invitación una sola vez.
const CLAVE = "kaabmap:bienvenida-login:v1";

const BENEFICIOS = [
  ["jobon", "Registra tus meliponarios"],
  ["pin", "Publícalos en el mapa de Yucatán"],
  ["frasco", "Da a conocer tu miel y productos"],
];

/*
 * Invitación a iniciar sesión para quien abre la app sin cuenta.
 * Aparece una sola vez por dispositivo y se puede cerrar.
 */
export default function BienvenidaLoginModal() {
  const { isAuthenticated, loading } = useAuth();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (loading || isAuthenticated) return undefined;

    let activo = true;

    // Pequeña espera para que primero cargue la pantalla de inicio.
    const t = setTimeout(async () => {
      try {
        const visto = await AsyncStorage.getItem(CLAVE);
        if (!activo || visto) return;

        // No interrumpir si ya está en iniciar sesión o crear cuenta.
        const ruta = navigationRef.isReady()
          ? navigationRef.getCurrentRoute()?.name
          : null;
        if (
          ["Login", "Register", "ForgotPassword", "ResetPassword", "EmailVerificationPending", "EmailVerified"].includes(ruta)
        ) {
          return;
        }

        setVisible(true);
        await AsyncStorage.setItem(CLAVE, new Date().toISOString());
      } catch {
        // Sin almacenamiento disponible: no se muestra.
      }
    }, 1200);

    return () => {
      activo = false;
      clearTimeout(t);
    };
  }, [loading, isAuthenticated]);

  // Si inicia sesión mientras está abierta, se cierra.
  useEffect(() => {
    if (isAuthenticated) setVisible(false);
  }, [isAuthenticated]);

  const ir = (pantalla) => {
    setVisible(false);
    if (navigationRef.isReady()) {
      navigationRef.navigate("Auth", { screen: pantalla });
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => setVisible(false)}
    >
      <Pressable
        style={s.backdrop}
        onPress={() => setVisible(false)}
        accessibilityLabel="Cerrar"
      >
        <Pressable
          style={[s.sheet, { paddingBottom: insets.bottom + 20 }]}
          onPress={() => {}}
        >
          <View style={s.hero}>
            <View style={s.deco} pointerEvents="none">
              <BeeIcon name="panal" size={130} color="#FFFFFF" />
            </View>

            <TouchableOpacity
              style={s.close}
              onPress={() => setVisible(false)}
              accessibilityRole="button"
              accessibilityLabel="Cerrar y continuar sin cuenta"
              hitSlop={8}
            >
              <Ionicons name="close" size={20} color="white" />
            </TouchableOpacity>

            <View style={s.logo}>
              <Image
                source={require("../../assets/kaabmap-logo.png")}
                style={s.logoImg}
                resizeMode="contain"
              />
            </View>

            <Text style={s.title}>Bienvenido a KaabMap</Text>
            <Text style={s.subtitle}>
              Inicia sesión para sacarle todo el provecho a la app.
            </Text>
          </View>

          <View style={s.body}>
            {BENEFICIOS.map(([icono, texto]) => (
              <View key={texto} style={s.benefit}>
                <View style={s.benefitIcon}>
                  <BeeIcon name={icono} size={22} color={UI.action} />
                </View>
                <Text style={s.benefitText}>{texto}</Text>
              </View>
            ))}

            <TouchableOpacity
              style={s.primary}
              onPress={() => ir("Login")}
              accessibilityRole="button"
            >
              <Ionicons name="log-in-outline" size={19} color="white" />
              <Text style={s.primaryText}>Iniciar sesión</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={s.secondary}
              onPress={() => ir("Register")}
              accessibilityRole="button"
            >
              <Ionicons name="person-add-outline" size={18} color={UI.action} />
              <Text style={s.secondaryText}>Crear una cuenta</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={s.skip}
              onPress={() => setVisible(false)}
              accessibilityRole="button"
            >
              <Text style={s.skipText}>Explorar sin cuenta</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    backgroundColor: UI.cream,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: "hidden",
  },
  hero: {
    alignItems: "center",
    backgroundColor: UI.green,
    paddingTop: 28,
    paddingBottom: 26,
    paddingHorizontal: 24,
    overflow: "hidden",
  },
  deco: {
    position: "absolute",
    left: -30,
    top: -20,
    opacity: 0.08,
  },
  close: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFFFFF22",
    alignItems: "center",
    justifyContent: "center",
  },
  logo: {
    width: 70,
    height: 70,
    borderRadius: 24,
    backgroundColor: "white",
    alignItems: "center",
    justifyContent: "center",
  },
  logoImg: {
    width: 54,
    height: 54,
  },
  title: {
    color: "white",
    fontSize: 24,
    fontWeight: "900",
    marginTop: 14,
    textAlign: "center",
  },
  subtitle: {
    color: "#CFE3D5",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
    textAlign: "center",
  },
  body: {
    paddingHorizontal: 24,
    paddingTop: 20,
  },
  benefit: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
  },
  benefitIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  benefitText: {
    flex: 1,
    color: UI.text,
    fontSize: 15,
    fontWeight: "700",
  },
  primary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 54,
    borderRadius: 27,
    backgroundColor: UI.action,
    marginTop: 10,
    boxShadow: "0px 6px 16px rgba(6, 73, 46, 0.22)",
  },
  primaryText: {
    color: "white",
    fontSize: 16,
    fontWeight: "900",
  },
  secondary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 52,
    borderRadius: 26,
    backgroundColor: UI.soft,
    marginTop: 10,
  },
  secondaryText: {
    color: UI.action,
    fontSize: 15,
    fontWeight: "900",
  },
  skip: {
    alignSelf: "center",
    paddingVertical: 14,
    paddingHorizontal: 20,
  },
  skipText: {
    color: UI.gray,
    fontSize: 14,
    fontWeight: "800",
  },
});
