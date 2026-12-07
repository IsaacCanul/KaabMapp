import { COORDENADAS_LOCALIDADES } from "./coordenadasLocalidades";

/*
 * Coordenadas oficiales (INEGI) de municipios y localidades de Yucatán,
 * incluidas en la app: el mapa del registro se ubica en el lugar elegido
 * aunque no haya conexión. Se cruzan con el catálogo del backend por
 * clave_municipio (3 dígitos) y clave_localidad (4 dígitos).
 */

const clave3 = (v) => (v == null || v === "" ? null : String(v).padStart(3, "0"));
const clave4 = (v) => (v == null || v === "" ? null : String(v).padStart(4, "0"));

const punto = (par) => (par ? { latitud: par[0], longitud: par[1] } : null);

// Centro de un municipio: su cabecera (localidad 0001).
export function coordenadasMunicipio(municipio) {
  const m = clave3(municipio?.clave_municipio);
  return m ? punto(COORDENADAS_LOCALIDADES[`${m}0001`]) : null;
}

export function coordenadasLocalidad(municipio, localidad) {
  const m = clave3(municipio?.clave_municipio);
  const l = clave4(localidad?.clave_localidad);
  return m && l ? punto(COORDENADAS_LOCALIDADES[`${m}${l}`]) : null;
}

// Distancia aproximada en km (suficiente a escala de un estado).
function distanciaKm(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const x = (lon2 - lon1) * rad * Math.cos(((lat1 + lat2) / 2) * rad);
  const y = (lat2 - lat1) * rad;
  return Math.sqrt(x * x + y * y) * 6371;
}

/*
 * Localidad más cercana a un punto (para el toque en el mapa o el GPS
 * sin conexión). Es una aproximación: la más cercana no siempre es la
 * que contiene el punto, por eso el usuario puede corregirla.
 */
export function localidadMasCercana(latitude, longitude, maxKm = 5) {
  let mejor = null;
  for (const [clave, [lat, lon]] of Object.entries(COORDENADAS_LOCALIDADES)) {
    const d = distanciaKm(latitude, longitude, lat, lon);
    if (d <= maxKm && (!mejor || d < mejor.distanciaKm)) {
      mejor = { claveMunicipio: clave.slice(0, 3), claveLocalidad: clave.slice(3), distanciaKm: d };
    }
  }
  return mejor;
}

export const mismaClaveMunicipio = (municipio, clave) =>
  clave3(municipio?.clave_municipio) === clave3(clave);

export const mismaClaveLocalidad = (localidad, clave) =>
  clave4(localidad?.clave_localidad) === clave4(clave);
