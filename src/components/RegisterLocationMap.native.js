import React, { useEffect, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import { Asset } from "expo-asset";

import LeafletWebMap from "./LeafletWebMap";

/*
 * Mapa del paso 2 del registro (y de puntos de venta) en Android e iOS.
 * Usa el mapa de Yucatán incluido en la app (assets/mapa/yucatan.pmtiles,
 * datos de OpenStreetMap), así funciona sin conexión desde el primer día.
 * Los demás mapas de la app siguen con MapTiler.
 * Tocar el mapa marca el punto exacto; el marcador se puede arrastrar.
 */

const MAPA_YUCATAN = require("../../assets/mapa/yucatan.pmtiles");

// Ruta local del archivo (se copia una vez del paquete de la app).
let rutaMapa = null;
async function obtenerRutaMapa() {
  if (rutaMapa) return rutaMapa;
  const asset = Asset.fromModule(MAPA_YUCATAN);
  await asset.downloadAsync();
  rutaMapa = asset.localUri ?? asset.uri ?? null;
  return rutaMapa;
}
export default function RegisterLocationMap({ value, preview = false, focus, onChange }) {
  const [fondoUri, setFondoUri] = useState(rutaMapa);
  // Si no se puede preparar el archivo, el mapa usa MapTiler como antes.
  const [sinFondoLocal, setSinFondoLocal] = useState(false);

  useEffect(() => {
    let activo = true;
    obtenerRutaMapa()
      .then((uri) => {
        if (!activo) return;
        if (uri) setFondoUri(uri);
        else setSinFondoLocal(true);
      })
      .catch((e) => {
        console.warn("MAPA LOCAL:", e?.message);
        if (activo) setSinFondoLocal(true);
      });
    return () => {
      activo = false;
    };
  }, []);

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
      fondoLocal={!sinFondoLocal}
      fondoLocalUri={fondoUri}
      onMapPress={(c) => onChange?.(c)}
      onMarkerDrag={({ latitude, longitude }) => onChange?.({ latitude, longitude })}
    />
  );
}

const styles = StyleSheet.create({
  map: { flex: 1, width: "100%", height: "100%" },
});
