/*
 * Genera src/data/coordenadasLocalidades.js con las coordenadas oficiales
 * de las localidades de Yucatán (catálogo AGEEML del INEGI, servicio
 * público https://gaia.inegi.org.mx/wscatgeo/v2/localidades/31MMM).
 *
 * Uso: node scripts/generar-coordenadas-inegi.js
 *
 * La app las usa para centrar el mapa del registro en el municipio o la
 * localidad elegidos, también sin conexión. La clave es
 * municipio (3 dígitos) + localidad (4 dígitos), igual que en el
 * catálogo del backend (clave_municipio y clave_localidad).
 */
const fs = require("fs");
const path = require("path");

const ESTADO = "31";
const MUNICIPIOS = 106;
const SALIDA = path.join(__dirname, "..", "src", "data", "coordenadasLocalidades.js");

async function municipio(cve) {
  const url = `https://gaia.inegi.org.mx/wscatgeo/v2/localidades/${ESTADO}${cve}`;
  for (let intento = 1; intento <= 3; intento++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()).datos ?? [];
    } catch (e) {
      if (intento === 3) throw new Error(`${cve}: ${e.message}`);
      await new Promise((ok) => setTimeout(ok, 1500 * intento));
    }
  }
  return [];
}

(async () => {
  const coords = {};
  let total = 0;
  for (let n = 1; n <= MUNICIPIOS; n++) {
    const cve = String(n).padStart(3, "0");
    const lista = await municipio(cve);
    for (const l of lista) {
      const lat = Number(l.latitud);
      const lon = Number(l.longitud);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      // 5 decimales ≈ 1 m: suficiente para centrar el mapa.
      coords[`${l.cve_mun}${l.cve_loc}`] = [Number(lat.toFixed(5)), Number(lon.toFixed(5))];
      total++;
    }
    process.stdout.write(`\r${cve}/${MUNICIPIOS} · ${total} localidades`);
  }
  const js =
    "// Generado por scripts/generar-coordenadas-inegi.js — no editar a mano.\n" +
    "// Fuente: INEGI, Catálogo Único de Claves de Áreas Geoestadísticas (AGEEML), Yucatán.\n" +
    "// Clave: municipio (3) + localidad (4) → [latitud, longitud].\n" +
    `export const COORDENADAS_LOCALIDADES = ${JSON.stringify(coords)};\n`;
  fs.writeFileSync(SALIDA, js);
  console.log(`\nListo: ${SALIDA} (${(js.length / 1024).toFixed(0)} KB, ${total} localidades)`);
})().catch((e) => {
  console.error("\nError:", e.message);
  process.exit(1);
});
