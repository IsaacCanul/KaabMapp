import React, { useRef } from "react";
import { StyleSheet } from "react-native";

import LeafletWebMap from "./LeafletWebMap";

/*
 * Mapa del paso 2 del registro en Android (Leaflet + MapTiler).
 * Tocar el mapa marca el punto exacto; el marcador se puede arrastrar.
 */
export default function RegisterLocationMap({ value, preview = false, focus, onChange }) {
  // Vista inicial: el punto guardado o la región de Yucatán.
  const inicial = useRef(
    value
      ? { latitude: value.latitude, longitude: value.longitude, zoom: 16 }
      : { latitude: 20.7099, longitude: -89.0943, zoom: 9 }
  ).current;

  // Solo se recentra cuando el formulario lo pide (GPS o localidad).
  const enfocar =
    Number.isFinite(focus?.latitude) && Number.isFinite(focus?.longitude)
      ? { latitude: focus.latitude, longitude: focus.longitude, zoom: focus.zoom ?? 15 }
      : inicial;

  const marcadores = value
    ? [{
        id: "punto",
        latitude: value.latitude,
        longitude: value.longitude,
        kind: "abeja",
        color: preview ? "#84918A" : "#075A3D",
        draggable: true,
        sinPopup: true,
      }]
    : [];

  return (
    <LeafletWebMap
      style={styles.map}
      center={enfocar}
      centerKey={focus}
      markers={marcadores}
      onMapPress={(c) => onChange?.(c)}
      onMarkerDrag={({ latitude, longitude }) => onChange?.({ latitude, longitude })}
    />
  );
}

const styles = StyleSheet.create({
  map: { flex: 1, width: "100%", height: "100%" },
});
