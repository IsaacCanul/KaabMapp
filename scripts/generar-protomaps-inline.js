// Genera src/components/protomapsInline.js con protomaps-leaflet y pmtiles
// incluidos en la app. Los usa el mapa del registro (Android) para dibujar
// el mapa de Yucatán guardado en assets/mapa/yucatan.pmtiles, sin conexión.
// Uso: node scripts/generar-protomaps-inline.js
const fs = require("fs");
const path = require("path");
const raiz = path.join(__dirname, "..");
const leer = (p) => fs.readFileSync(path.join(raiz, "node_modules", p), "utf8");
const version = (p) => require(path.join(raiz, "node_modules", p, "package.json")).version;

fs.writeFileSync(
  path.join(raiz, "src/components/protomapsInline.js"),
  `// Generado desde node_modules: protomaps-leaflet ${version("protomaps-leaflet")} y ` +
    `pmtiles ${version("pmtiles")} (licencia BSD-3-Clause).\n` +
    "// Para regenerar: node scripts/generar-protomaps-inline.js\n" +
    `export const PROTOMAPS_JS = ${JSON.stringify(leer("protomaps-leaflet/dist/protomaps-leaflet.js"))};\n` +
    `export const PMTILES_JS = ${JSON.stringify(leer("pmtiles/dist/pmtiles.js"))};\n`
);
console.log("protomapsInline.js generado");
