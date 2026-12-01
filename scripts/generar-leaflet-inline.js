// Genera src/components/leafletInline.js con Leaflet incluido en la app
// (mapa de Android sin conexión). Uso: node scripts/generar-leaflet-inline.js
const fs = require("fs");
const path = require("path");
const raiz = path.join(__dirname, "..");
const js = fs.readFileSync(path.join(raiz, "node_modules/leaflet/dist/leaflet.js"), "utf8");
const css = fs.readFileSync(path.join(raiz, "node_modules/leaflet/dist/leaflet.css"), "utf8");
const version = require(path.join(raiz, "node_modules/leaflet/package.json")).version;
fs.writeFileSync(
  path.join(raiz, "src/components/leafletInline.js"),
  `// Generado desde node_modules/leaflet ${version} (licencia BSD-2-Clause).\n` +
    "// Leaflet incluido en la app para que el mapa de Android funcione sin conexión.\n" +
    "// Para regenerar: node scripts/generar-leaflet-inline.js\n" +
    `export const LEAFLET_JS = ${JSON.stringify(js)};\nexport const LEAFLET_CSS = ${JSON.stringify(css)};\n`
);
console.log("leafletInline.js generado");
