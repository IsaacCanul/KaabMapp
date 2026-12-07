import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { Icono } from "./BeeIcons";

export const UI = {
  green: "#06492E",
  action: "#075A3D",
  cream: "#FCFAF2",
  soft: "#E7F0E8",
  border: "#E6E1D5",
  gray: "#747A76",
  text: "#15261F",
  honey: "#C98F00",
  shadow: "0px 4px 14px rgba(6, 73, 46, 0.12)",
  shadowStrong: "0px 6px 20px rgba(6, 73, 46, 0.18)",
};

/*
 * Cabecera verde con esquinas inferiores redondeadas, la misma de Inicio.
 *
 * - onBack: muestra flecha para regresar.
 * - actions: [{ icon, label, onPress, badge }] botones redondos a la derecha.
 * - overlap: deja espacio abajo para un elemento flotante (buscador,
 *   pestañas) que se coloca justo después con marginTop negativo.
 */
export default function ModernHeader({
  eyebrow,
  title,
  subtitle,
  onBack,
  actions = [],
  overlap = false,
  children,
}) {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        s.hero,
        { paddingTop: insets.top + 12, paddingBottom: overlap ? 48 : 24 },
      ]}
    >
      {(onBack || actions.length > 0) && (
        <View style={s.top}>
          {onBack ? (
            <TouchableOpacity
              style={s.round}
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel="Regresar"
            >
              <Ionicons name="arrow-back" size={21} color="white" />
            </TouchableOpacity>
          ) : (
            <View />
          )}

          <View style={s.actions}>
            {actions.map((a) => (
              <TouchableOpacity
                key={a.label}
                style={s.round}
                onPress={a.onPress}
                accessibilityRole="button"
                accessibilityLabel={a.label}
              >
                <Icono name={a.icon} size={21} color="white" />
                {a.badge ? (
                  <View style={s.badge}>
                    <Text style={s.badgeText}>
                      {a.badge > 9 ? "9+" : a.badge}
                    </Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {!!eyebrow && <Text style={s.eyebrow}>{eyebrow}</Text>}
      {!!title && <Text style={s.title}>{title}</Text>}
      {!!subtitle && <Text style={s.subtitle}>{subtitle}</Text>}
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  hero: {
    backgroundColor: UI.green,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  actions: {
    flexDirection: "row",
    gap: 10,
  },
  round: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#FFFFFF22",
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: 3,
    right: 1,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: "#E5484D",
    borderWidth: 2,
    borderColor: UI.green,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    color: "white",
    fontSize: 10,
    fontWeight: "900",
  },
  eyebrow: {
    color: "#D8E9DD",
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  title: {
    color: "white",
    fontSize: 27,
    lineHeight: 33,
    fontWeight: "900",
    marginTop: 4,
  },
  subtitle: {
    color: "#CFE3D5",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },
});
