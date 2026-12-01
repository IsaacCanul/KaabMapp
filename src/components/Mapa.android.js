import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";

import LeafletWebMap from "./LeafletWebMap";
import { getMarkerColor, getMarkerCoordinates } from "./kaabMarkerStyle";

/*
 * Mapa principal en Android: Leaflet + MapTiler (OpenStreetMap) dentro
 * de un WebView, sin Google Maps. Mismas props que Mapa.native.js.
 */

const YUCATAN = { latitude: 20.85, longitude: -89.0, zoom: 7 };

export default function KaabMapMap({
  mode = "explorar",
  markers,
  meliponarios,
  selected = null,
  centerOn = null,
  userLocation = null,
  onSelect,
  onMarkerPress,
  onSelectMeliponario,
  onMapPress,
}) {
  const lista = Array.isArray(markers) ? markers : Array.isArray(meliponarios) ? meliponarios : [];

  const porId = useMemo(() => {
    const m = new Map();
    lista.forEach((item, i) => m.set(String(item.id ?? `m${i}`), item));
    return m;
  }, [lista]);

  const seleccion = getMarkerCoordinates(selected);
  const usuario = getMarkerCoordinates(userLocation);
  const foco = getMarkerCoordinates(centerOn) ?? (mode === "registro" ? seleccion : null);

  const marcadores = [];
  if (mode === "registro") {
    if (seleccion) marcadores.push({ id: "seleccion", ...seleccion, kind: "abeja", color: "#718096", sinPopup: true });
  } else {
    lista.forEach((item, i) => {
      const c = getMarkerCoordinates(item);
      if (!c) return;
      marcadores.push({
        id: String(item.id ?? `m${i}`),
        ...c,
        kind: "abeja",
        color: getMarkerColor(item),
        title: item.nombre ?? "Meliponario",
        subtitle: [item.localidad, item.municipio].filter(Boolean).join(", "),
      });
    });
    if (usuario) marcadores.push({ id: "usuario", ...usuario, kind: "usuario", title: "Tu ubicación" });
  }

  const centro = foco ? { ...foco, zoom: centerOn?.zoom ?? 13 } : YUCATAN;

  return (
    <View style={styles.container}>
      <LeafletWebMap
        style={styles.map}
        center={centro}
        centerKey={centerOn?.t}
        markers={marcadores}
        onMarkerPress={(id) => {
          if (id === "usuario" || id === "seleccion") return;
          const item = porId.get(String(id));
          if (item) (onMarkerPress ?? onSelectMeliponario)?.(item);
        }}
        onMapPress={(coords) => {
          if (mode === "registro") onSelect?.(coords);
          else onMapPress?.();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, minHeight: 300, width: "100%" },
  map: { flex: 1 },
});
