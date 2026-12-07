import React from "react";

import LeafletWebMap from "./LeafletWebMap";
import { getMarkerColor } from "./kaabMarkerStyle";

// Mini mapa del Inicio en Android (Leaflet + MapTiler, sin Google Maps).
export default function HomeMiniMap({ points = [], userLocation = null }) {
  const hayUsuario = userLocation?.latitude != null && userLocation?.longitude != null;

  const marcadores = points
    .filter((p) => p.latitude != null && p.longitude != null)
    .map((p) => ({
      id: String(p.id),
      latitude: p.latitude,
      longitude: p.longitude,
      kind: "abeja",
      color: getMarkerColor(p),
      title: p.nombre,
    }));

  if (hayUsuario) {
    marcadores.push({ id: "usuario", latitude: userLocation.latitude, longitude: userLocation.longitude, kind: "usuario" });
  }

  return (
    <LeafletWebMap
      style={{ width: "100%", height: "100%" }}
      interactive={false}
      center={
        hayUsuario
          ? { latitude: userLocation.latitude, longitude: userLocation.longitude, zoom: 9 }
          : { latitude: 20.72, longitude: -89.05, zoom: 7 }
      }
      markers={marcadores}
    />
  );
}
