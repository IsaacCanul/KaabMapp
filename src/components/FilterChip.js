import React from "react";
import { StyleSheet, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../theme/colors";

export default function FilterChip({ label, active = false, icon, onPress }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.8} style={[styles.chip, active && styles.active]}>
      {icon ? <Ionicons name={icon} size={14} color={active ? COLORS.white : COLORS.gray} style={styles.icon} /> : null}
      <Text style={[styles.text, active && styles.textActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  chip: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    backgroundColor: "#F4F2EA",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },
  active: { backgroundColor: COLORS.primary },
  text: { fontSize: 13, color: COLORS.text, fontWeight: "700" },
  textActive: { color: COLORS.white, fontWeight: "900" },
  icon: { marginRight: 5 },
});
