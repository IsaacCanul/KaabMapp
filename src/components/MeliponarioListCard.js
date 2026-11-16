import React from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import BeeIcon, { HexDot } from "./BeeIcons";
import { MARKER_COLORS, getMarkerCategory } from "./kaabMarkerStyle";
import { UI } from "./ModernHeader";

const CATEGORIAS = {
  miel: "Miel",
  visitas: "Visitas",
  ambos: "Miel y visitas",
  otro: "Sin categoría",
};

/*
 * Tarjeta compacta de meliponario: miniatura, nombre, lugar y
 * etiquetas. `chips` permite agregar etiquetas extra: [{ text, color }].
 */
export default function MeliponarioListCard({
  item,
  foto,
  onPress,
  chips = [],
  mostrarCategoria = true,
  right,
}) {
  const cat = getMarkerCategory(item);
  const lugar =
    [item.localidad, item.municipio].filter(Boolean).join(", ") || "Yucatán";

  return (
    <TouchableOpacity
      style={s.card}
      onPress={onPress}
      activeOpacity={0.85}
      disabled={!onPress}
    >
      {foto ? (
        <Image source={{ uri: foto }} style={s.thumb} />
      ) : (
        <View style={[s.thumb, s.placeholder]}>
          <BeeIcon name="jobon" color={UI.action} size={36} />
        </View>
      )}

      <View style={s.body}>
        <Text style={s.title} numberOfLines={1}>
          {item.nombre ?? "Meliponario"}
        </Text>

        <View style={s.metaRow}>
          <BeeIcon name="pin" size={13} color={UI.gray} />
          <Text style={s.meta} numberOfLines={1}>
            {lugar}
          </Text>
        </View>

        <View style={s.chips}>
          {mostrarCategoria && (
            <View
              style={[s.chip, { backgroundColor: `${MARKER_COLORS[cat]}1F` }]}
            >
              <HexDot color={MARKER_COLORS[cat]} />
              <Text style={s.chipText}>{CATEGORIAS[cat]}</Text>
            </View>
          )}

          {chips.map((c) => (
            <View
              key={c.text}
              style={[s.chip, { backgroundColor: c.background ?? UI.soft }]}
            >
              {c.color ? <HexDot color={c.color} /> : null}
              <Text style={[s.chipText, c.textColor && { color: c.textColor }]}>
                {c.text}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {right ??
        (onPress ? (
          <View style={s.arrow}>
            <Ionicons name="chevron-forward" size={18} color={UI.action} />
          </View>
        ) : null)}
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
    padding: 10,
    borderRadius: 22,
    backgroundColor: "white",
    boxShadow: UI.shadow,
  },
  thumb: {
    width: 78,
    height: 78,
    borderRadius: 16,
  },
  placeholder: {
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  title: {
    color: UI.text,
    fontSize: 16,
    fontWeight: "900",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  meta: {
    flexShrink: 1,
    color: UI.gray,
    fontSize: 12,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 2,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  chipText: {
    color: UI.text,
    fontSize: 11,
    fontWeight: "800",
  },
  arrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
});
