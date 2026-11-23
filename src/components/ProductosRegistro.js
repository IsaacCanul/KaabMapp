import React from "react";
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import BeeIcon from "./BeeIcons";
import { UI } from "./ModernHeader";
import { DISPONIBILIDAD_PRODUCTO } from "../services/meliponariosPublicosApi";

const ESTADOS = ["disponible", "bajo_pedido", "no_disponible"];

/*
 * Productos del catálogo que ofrece el meliponario, dentro del registro.
 * value: { [producto_id]: estado }. Tocar el estado activo lo quita
 * (solo si todavía no estaba guardado en el servidor).
 */
export default function ProductosRegistro({
  catalogo,
  value,
  guardados = {},
  onChange,
  cargando,
  error,
}) {
  const elegir = (id, estado) => {
    const siguiente = { ...value };
    if (siguiente[id] === estado && !guardados[id]) delete siguiente[id];
    else siguiente[id] = estado;
    onChange(siguiente);
  };

  return (
    <View style={s.card}>
      <View style={s.header}>
        <BeeIcon name="frasco" size={22} color={UI.honey} />
        <Text style={s.title}>Productos que ofreces (opcional)</Text>
      </View>
      <Text style={s.sub}>
        Elige del catálogo de KaabMap y marca su disponibilidad. Puedes
        cambiarlos después en «Mis productos». No se manejan precios.
      </Text>

      {cargando && <ActivityIndicator color={UI.green} style={{ marginVertical: 12 }} />}

      {!cargando && !!error && <Text style={s.muted}>{error}</Text>}

      {!cargando && !error && catalogo.length === 0 && (
        <Text style={s.muted}>
          El catálogo todavía no tiene productos. Cuando el administrador los
          agregue podrás elegirlos en «Mis productos».
        </Text>
      )}

      {!cargando &&
        catalogo.map((p) => {
          const actual = value[p.id];
          return (
            <View key={p.id} style={s.item}>
              <View style={s.row}>
                {p.foto ? (
                  <Image source={{ uri: p.foto }} style={s.photo} />
                ) : (
                  <View style={s.icon}>
                    <BeeIcon name="frasco" size={24} color={UI.honey} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={s.name}>{p.nombre}</Text>
                  {!!p.descripcion && (
                    <Text style={s.desc} numberOfLines={2}>{p.descripcion}</Text>
                  )}
                </View>
              </View>
              <View style={s.estados}>
                {ESTADOS.map((e) => {
                  const info = DISPONIBILIDAD_PRODUCTO[e];
                  const activo = actual === e;
                  return (
                    <TouchableOpacity
                      key={e}
                      style={[s.estado, activo && { backgroundColor: info.fondo, borderColor: info.color }]}
                      onPress={() => elegir(p.id, e)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: activo }}
                      accessibilityLabel={`${p.nombre}: ${info.label}`}
                    >
                      <Text style={[s.estadoText, activo && { color: info.color }]}>{info.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          );
        })}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    marginTop: 14,
    marginBottom: 14,
    padding: 16,
    borderRadius: 22,
    backgroundColor: "white",
    boxShadow: UI.shadow,
  },
  header: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { color: UI.green, fontSize: 16, fontWeight: "900", flex: 1 },
  sub: { color: UI.gray, fontSize: 12, lineHeight: 17, marginTop: 6 },
  muted: { color: UI.gray, fontSize: 13, lineHeight: 19, marginTop: 10 },
  item: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: UI.border },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  photo: { width: 48, height: 48, borderRadius: 12 },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#FFF6DF",
    alignItems: "center",
    justifyContent: "center",
  },
  name: { color: UI.text, fontWeight: "900", fontSize: 15 },
  desc: { color: UI.gray, fontSize: 12, marginTop: 2 },
  estados: { flexDirection: "row", gap: 6, marginTop: 10 },
  estado: {
    flex: 1,
    minHeight: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: "transparent",
    backgroundColor: "#F4F2EA",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  estadoText: { fontSize: 12, fontWeight: "800", color: UI.gray, textAlign: "center" },
});
