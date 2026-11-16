import React from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import BeeIcon from "./BeeIcons";
import { UI } from "./ModernHeader";

/*
 * Marco de las pantallas de acceso (iniciar sesión, crear cuenta):
 * parte superior verde con el logo y una hoja blanca redondeada
 * con el formulario.
 */
export default function AuthLayout({ title, subtitle, onBack, children }) {
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      style={s.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={s.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[s.hero, { paddingTop: insets.top + 14 }]}>
          {/* Panales decorativos */}
          <View style={s.deco1} pointerEvents="none">
            <BeeIcon name="panal" size={150} color="#FFFFFF" />
          </View>
          <View style={s.deco2} pointerEvents="none">
            <BeeIcon name="abeja" size={70} color="#FFFFFF" />
          </View>

          {onBack ? (
            <TouchableOpacity
              style={s.back}
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel="Regresar"
            >
              <Ionicons name="arrow-back" size={21} color="white" />
            </TouchableOpacity>
          ) : null}

          <View style={s.brand}>
            <View style={s.logo}>
              <Image
                source={require("../../assets/kaabmap-logo.png")}
                style={s.logoImg}
                resizeMode="contain"
              />
            </View>
            <View>
              <Text style={s.brandName}>KaabMap</Text>
              <Text style={s.brandTag}>Abejas nativas, territorios vivos</Text>
            </View>
          </View>
        </View>

        <View style={[s.sheet, { paddingBottom: insets.bottom + 28 }]}>
          <View style={s.inner}>
            {!!title && <Text style={s.title}>{title}</Text>}
            {!!subtitle && <Text style={s.subtitle}>{subtitle}</Text>}
            {children}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: UI.green,
  },
  scroll: {
    flexGrow: 1,
  },
  hero: {
    paddingHorizontal: 24,
    paddingBottom: 54,
    overflow: "hidden",
  },
  deco1: {
    position: "absolute",
    right: -30,
    top: -10,
    opacity: 0.09,
  },
  deco2: {
    position: "absolute",
    right: 40,
    bottom: 34,
    opacity: 0.12,
    transform: [{ rotate: "-18deg" }],
  },
  back: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#FFFFFF22",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 18,
  },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: "white",
    alignItems: "center",
    justifyContent: "center",
  },
  logoImg: {
    width: 50,
    height: 50,
  },
  brandName: {
    color: "white",
    fontSize: 26,
    fontWeight: "900",
  },
  brandTag: {
    color: "#F3D48A",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 2,
  },
  sheet: {
    flexGrow: 1,
    marginTop: -28,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    backgroundColor: UI.cream,
    paddingTop: 28,
  },
  inner: {
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    paddingHorizontal: 24,
  },
  title: {
    color: UI.green,
    fontSize: 28,
    fontWeight: "900",
  },
  subtitle: {
    color: UI.gray,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
    marginBottom: 22,
  },
});
