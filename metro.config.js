// Configuración de Metro (empaquetador de Expo).
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Mapa de Yucatán sin conexión (assets/mapa/yucatan.pmtiles) para el
// registro de meliponarios: se incluye en la APK como recurso.
config.resolver.assetExts.push("pmtiles");

module.exports = config;
