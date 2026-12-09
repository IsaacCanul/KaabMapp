import React, { useEffect, useMemo, useRef, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";
import { File, FileMode } from "expo-file-system";

import { ATRIBUCION_HTML, MAX_ZOOM, TILE_URL_HD } from "../config/mapTiles";
import { BEE_PIN_PATHS } from "./kaabMarkerStyle";
// Leaflet va incluido en la app: el mapa funciona sin conexión
// (sin capas de fondo, pero con pines, toques y arrastre).
import { LEAFLET_CSS, LEAFLET_JS } from "./leafletInline";
// Mapa de Yucatán incluido en la app (solo el registro lo usa).
import { PMTILES_JS, PROTOMAPS_JS } from "./protomapsInline";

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
 *   fondoLocal: true → en lugar de MapTiler dibuja el mapa de Yucatán
 *               guardado en la app (funciona sin conexión).
 *   fondoLocalUri: ruta file:// del archivo .pmtiles (cuando ya está listo).
 */

// iOS no deja que el WebView lea archivos del teléfono: la app le pasa
// el mapa local por pedazos. Android lo lee directo (file://).
const POR_PEDAZOS = Platform.OS === "ios";

// Bytes → base64 por tramos (String.fromCharCode no acepta arreglos enormes).
function aBase64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

function html(inicial) {
  const p = BEE_PIN_PATHS;
  return `<!doctype html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>${LEAFLET_CSS}</style>
<script>${LEAFLET_JS}</script>
${inicial.fondoLocal ? `<script>${PMTILES_JS}</script><script>${PROTOMAPS_JS}</script>` : ""}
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
  const capaMapTiler = () => L.tileLayer(${JSON.stringify(TILE_URL_HD)}, {
    maxZoom: ${MAX_ZOOM},
    attribution: ${JSON.stringify(ATRIBUCION_HTML)},
  }).addTo(mapa);

  if (!inicial.fondoLocal) capaMapTiler();

  /*
   * Mapa de Yucatán guardado en la app (PMTiles, datos de OpenStreetMap).
   * Se lee el archivo completo una vez y se sirven sus partes desde memoria.
   * Si algo falla, se usa MapTiler como antes.
   */
  let fondoCargado = false;
  const ponerFondo = (getBytes) => {
    protomapsL.leafletLayer({
      url: new pmtiles.PMTiles({ getKey: () => "yucatan", getBytes }),
      flavor: "light",
      lang: "es",
      maxDataZoom: 14,
      maxZoom: ${MAX_ZOOM},
      attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a> · <a href="https://protomaps.com">Protomaps</a>',
    }).addTo(mapa);
    enviar({ tipo: "fondo", ok: true });
  };
  const fondoFallido = (e) => {
    capaMapTiler();
    enviar({ tipo: "fondo", ok: false, error: String(e && e.message || e) });
  };

  /*
   * iOS: el WebView no puede abrir archivos del teléfono, así que pide a
   * la app cada pedazo del archivo que necesita (window.recibirBytes).
   */
  const pendientes = new Map();
  let siguiente = 0;
  window.recibirBytes = (id, b64, error) => {
    const p = pendientes.get(id);
    if (!p) return;
    pendientes.delete(id);
    if (error) return p.reject(new Error(error));
    const bin = atob(b64);
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    p.resolve(u.buffer);
  };
  const pedirBytes = (inicio, largo) => new Promise((resolve, reject) => {
    const id = ++siguiente;
    pendientes.set(id, { resolve, reject });
    enviar({ tipo: "bytes", id, inicio, largo });
  });
  window.cargarFondoPuente = async () => {
    if (fondoCargado) return;
    fondoCargado = true;
    try {
      // Prueba de lectura: si el archivo no está, se usa MapTiler.
      const prueba = await pedirBytes(0, 7);
      if (!prueba.byteLength) throw new Error("archivo vacío");
      ponerFondo(async (inicio, largo) => ({ data: await pedirBytes(inicio, largo) }));
    } catch (e) {
      fondoFallido(e);
    }
  };

  window.cargarFondoLocal = (uri) => {
    if (fondoCargado || !uri) return;
    fondoCargado = true;
    const xhr = new XMLHttpRequest();
    xhr.open("GET", uri);
    xhr.responseType = "blob";
    xhr.onload = () => {
      try {
        const archivo = xhr.response;
        if (!archivo || !archivo.size) throw new Error("archivo vacío");
        ponerFondo(async (inicio, largo) => ({
          data: await archivo.slice(inicio, inicio + largo).arrayBuffer(),
        }));
      } catch (e) {
        fondoFallido(e);
      }
    };
    xhr.onerror = () => fondoFallido("no se pudo leer el archivo");
    xhr.send();
  };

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
  fondoLocal = false,
  fondoLocalUri = null,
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
        fondoLocal,
      }),
      // Con el mapa local en Android la página lee un archivo del teléfono.
      baseUrl: fondoLocal && !POR_PEDAZOS ? "file:///android_asset/" : "https://kaabmap.local/",
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [interactive, fondoLocal]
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

  // El archivo del mapa local puede quedar listo antes o después que la página.
  const [paginaLista, setPaginaLista] = useState(false);
  useEffect(() => {
    if (fondoLocal && paginaLista && fondoLocalUri) {
      inyectar(
        POR_PEDAZOS
          ? "window.cargarFondoPuente()"
          : `window.cargarFondoLocal(${JSON.stringify(fondoLocalUri)})`
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fondoLocal, paginaLista, fondoLocalUri]);

  // Archivo abierto para responder los pedidos de pedazos (solo iOS).
  const archivo = useRef(null);
  useEffect(
    () => () => {
      try {
        archivo.current?.close();
      } catch {}
      archivo.current = null;
    },
    []
  );
  const enviarPedazo = (id, inicio, largo) => {
    try {
      if (!fondoLocalUri) throw new Error("mapa local no disponible");
      if (!archivo.current) archivo.current = new File(fondoLocalUri).open(FileMode.ReadOnly);
      // Lectura síncrona: dos pedidos seguidos no se mezclan la posición.
      archivo.current.offset = inicio;
      const datos = archivo.current.readBytesSync(largo);
      inyectar(`window.recibirBytes(${id}, "${aBase64(datos)}")`);
    } catch (e) {
      inyectar(`window.recibirBytes(${id}, null, ${JSON.stringify(String(e?.message ?? e))})`);
    }
  };

  const alMensaje = (e) => {
    let m;
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (m.tipo === "listo") {
      listo.current = true;
      setPaginaLista(true);
      // Por si cambiaron los datos mientras cargaba.
      inyectar(`window.ponerMarcadores(${JSON.stringify(markers)})`);
      if (fitTo) inyectar(`window.ajustar(${JSON.stringify(fitTo)})`);
    } else if (m.tipo === "marcador") onMarkerPress?.(m.id);
    else if (m.tipo === "mapa") onMapPress?.({ latitude: m.latitude, longitude: m.longitude });
    else if (m.tipo === "bytes") enviarPedazo(m.id, m.inicio, m.largo);
    else if (m.tipo === "fondo" && !m.ok) console.warn("MAPA LOCAL:", m.error);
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
        // Mosaicos ya vistos: se toman de la caché aunque haya pasado
        // tiempo, así esas zonas se ven sin conexión.
        cacheEnabled
        cacheMode="LOAD_CACHE_ELSE_NETWORK"
        // Solo el mapa local lee un archivo del teléfono.
        allowFileAccess={fondoLocal}
        allowFileAccessFromFileURLs={fondoLocal}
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
