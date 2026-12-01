import React, { useEffect, useMemo, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";

import { ATRIBUCION_HTML, MAX_ZOOM, TILE_URL_HD } from "../config/mapTiles";
import { BEE_PIN_PATHS } from "./kaabMarkerStyle";
// Leaflet va incluido en la app: el mapa funciona sin conexión
// (sin capas de fondo, pero con pines, toques y arrastre).
import { LEAFLET_CSS, LEAFLET_JS } from "./leafletInline";

/*
 * Mapa con Leaflet dentro de un WebView y cartografía de MapTiler
 * (datos de OpenStreetMap). Se usa en Android para no depender de
 * Google Maps (que exige una llave propia en una APK).
 *
 * props
 *   center:   { latitude, longitude, zoom }     vista inicial y al recentrar
 *   centerKey: cualquier valor; si cambia, se vuelve a centrar en `center`
 *   fitTo:    [{ latitude, longitude }]         ajusta la vista a estos puntos
 *   markers:  [{ id, latitude, longitude, kind: "abeja"|"usuario"|"punto",
 *                color, title, subtitle, draggable }]
 *   interactive: false → mapa fijo (sin arrastre ni zoom)
 *   onMarkerPress(id), onMapPress({ latitude, longitude }),
 *   onMarkerDrag({ id, latitude, longitude })
 */


function html(inicial) {
  const p = BEE_PIN_PATHS;
  return `<!doctype html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>${LEAFLET_CSS}</style>
<script>${LEAFLET_JS}</script>
<style>
  html, body, #mapa { margin: 0; padding: 0; height: 100%; width: 100%; background: #EFECE4; }
  .leaflet-container { font-family: sans-serif; }
  .abeja { background: none; border: none; }
  .usuario { width: 18px; height: 18px; border-radius: 9px; background: #2878ED; border: 3px solid #fff; box-shadow: 0 1px 4px rgba(0,0,0,.4); }
  .punto { width: 18px; height: 18px; border-radius: 9px; border: 3px solid #fff; box-shadow: 0 1px 4px rgba(0,0,0,.4); }
  .leaflet-control-attribution { font-size: 9px; }
</style></head><body><div id="mapa"></div>
<script>
  const enviar = (m) => window.ReactNativeWebView.postMessage(JSON.stringify(m));
  const inicial = ${JSON.stringify(inicial)};
  const mapa = L.map("mapa", {
    zoomControl: false,
    attributionControl: true,
    dragging: inicial.interactive,
    touchZoom: inicial.interactive,
    doubleClickZoom: inicial.interactive,
    scrollWheelZoom: false,
    boxZoom: false,
    keyboard: false,
    tap: inicial.interactive,
  }).setView([inicial.center.latitude, inicial.center.longitude], inicial.center.zoom);
  mapa.attributionControl.setPrefix(false);
  L.tileLayer(${JSON.stringify(TILE_URL_HD)}, {
    maxZoom: ${MAX_ZOOM},
    attribution: ${JSON.stringify(ATRIBUCION_HTML)},
  }).addTo(mapa);

  const pin = (color) => '<svg width="38" height="48" viewBox="0 0 48 60"><path d="${p.pin}" fill="' + color + '" stroke="#fff" stroke-width="2.7" stroke-linejoin="round"/>' +
    ['${p.leftWing}','${p.rightWing}','${p.body}','${p.antennae}','${p.stripes}']
      .map((d) => '<path d="' + d + '" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>').join('') + '</svg>';

  function icono(m) {
    if (m.kind === "usuario") return L.divIcon({ className: "", html: '<div class="usuario"></div>', iconSize: [24, 24], iconAnchor: [12, 12] });
    if (m.kind === "punto") return L.divIcon({ className: "", html: '<div class="punto" style="background:' + (m.color || "#075A3D") + '"></div>', iconSize: [24, 24], iconAnchor: [12, 12] });
    return L.divIcon({ className: "abeja", html: pin(m.color || "#718096"), iconSize: [38, 48], iconAnchor: [19, 45], popupAnchor: [0, -40] });
  }

  let capa = L.layerGroup().addTo(mapa);
  window.ponerMarcadores = (lista) => {
    capa.clearLayers();
    (lista || []).forEach((m) => {
      const mk = L.marker([m.latitude, m.longitude], { icon: icono(m), draggable: !!m.draggable, keyboard: false });
      if (m.title && !m.sinPopup) mk.bindTooltip(m.title + (m.subtitle ? "<br><small>" + m.subtitle + "</small>" : ""), { direction: "top", offset: [0, -42] });
      mk.on("click", (e) => { L.DomEvent.stopPropagation(e); enviar({ tipo: "marcador", id: m.id }); });
      mk.on("dragend", () => { const ll = mk.getLatLng(); enviar({ tipo: "arrastre", id: m.id, latitude: ll.lat, longitude: ll.lng }); });
      capa.addLayer(mk);
    });
  };
  window.centrar = (c) => mapa.flyTo([c.latitude, c.longitude], c.zoom || mapa.getZoom(), { duration: 0.6 });
  window.ajustar = (puntos) => {
    if (!puntos || !puntos.length) return;
    if (puntos.length === 1) return mapa.setView([puntos[0].latitude, puntos[0].longitude], 12);
    mapa.fitBounds(puntos.map((q) => [q.latitude, q.longitude]), { padding: [30, 30], maxZoom: 13 });
  };
  mapa.on("click", (e) => enviar({ tipo: "mapa", latitude: e.latlng.lat, longitude: e.latlng.lng }));
  window.ponerMarcadores(inicial.markers);
  if (inicial.fitTo) window.ajustar(inicial.fitTo);
  enviar({ tipo: "listo" });
</script></body></html>`;
}

export default function LeafletWebMap({
  style,
  center,
  centerKey,
  fitTo,
  markers = [],
  interactive = true,
  onMarkerPress,
  onMapPress,
  onMarkerDrag,
}) {
  const ref = useRef(null);
  const listo = useRef(false);

  // El HTML se arma una sola vez; los cambios se inyectan después.
  const fuente = useMemo(
    () => ({
      html: html({
        center: center ?? { latitude: 20.85, longitude: -89.0, zoom: 7 },
        markers,
        fitTo: fitTo ?? null,
        interactive,
      }),
      baseUrl: "https://kaabmap.local/",
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [interactive]
  );

  const inyectar = (codigo) => ref.current?.injectJavaScript(`${codigo};true;`);

  const marcadoresJson = JSON.stringify(markers);
  useEffect(() => {
    if (listo.current) inyectar(`window.ponerMarcadores(${marcadoresJson})`);
  }, [marcadoresJson]);

  useEffect(() => {
    if (listo.current && center) inyectar(`window.centrar(${JSON.stringify(center)})`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centerKey, center?.latitude, center?.longitude, center?.zoom]);

  const fitJson = fitTo ? JSON.stringify(fitTo) : "";
  useEffect(() => {
    if (listo.current && fitJson) inyectar(`window.ajustar(${fitJson})`);
  }, [fitJson]);

  const alMensaje = (e) => {
    let m;
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (m.tipo === "listo") {
      listo.current = true;
      // Por si cambiaron los datos mientras cargaba.
      inyectar(`window.ponerMarcadores(${JSON.stringify(markers)})`);
      if (fitTo) inyectar(`window.ajustar(${JSON.stringify(fitTo)})`);
    } else if (m.tipo === "marcador") onMarkerPress?.(m.id);
    else if (m.tipo === "mapa") onMapPress?.({ latitude: m.latitude, longitude: m.longitude });
    else if (m.tipo === "arrastre") onMarkerDrag?.({ id: m.id, latitude: m.latitude, longitude: m.longitude });
  };

  return (
    <View style={[styles.contenedor, style]} pointerEvents={interactive ? "auto" : "none"}>
      <WebView
        ref={ref}
        source={fuente}
        originWhitelist={["*"]}
        onMessage={alMensaje}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        overScrollMode="never"
        setBuiltInZoomControls={false}
        style={styles.web}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { overflow: "hidden", backgroundColor: "#EFECE4" },
  web: { flex: 1, backgroundColor: "#EFECE4" },
});
