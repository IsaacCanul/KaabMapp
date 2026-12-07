import React from "react";

import LeafletWebMap from "./LeafletWebMap";

// Vista previa fija de un punto en Android (Leaflet + MapTiler).
export default function PuntoVentaMiniMap({ latitude, longitude }) {
  return (
    <LeafletWebMap
      key={`${latitude}:${longitude}`}
      style={{ flex: 1, width: "100%", height: "100%" }}
      interactive={false}
      center={{ latitude, longitude, zoom: 16 }}
      markers={[{ id: "punto", latitude, longitude, kind: "abeja", color: "#075A3D", sinPopup: true }]}
    />
  );
}
