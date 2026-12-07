const fs = require("fs");
const path = require("path");
const { withAndroidManifest, withDangerousMod } = require("expo/config-plugins");

/*
 * Botón / gesto «atrás» en Android 16 (API 36) o superior.
 *
 * Con android:enableOnBackInvokedCallback="false", después de usar el
 * teclado Android 16 manda «atrás» por la vía de compatibilidad, que con
 * targetSdk 36 ya no llega a React Native: la app dejaba de responder a
 * «atrás» hasta pasar a segundo plano.
 *
 * En API 36+ React Native registra su propio callback de «atrás», así que
 * ahí se activa enableOnBackInvokedCallback. En Android 13–15 se deja en
 * false (React Native depende de onBackPressed en esas versiones).
 */
const RECURSO = "kaabmap_atras_predictivo";

const xml = (valor) =>
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <bool name="${RECURSO}">${valor}</bool>\n</resources>\n`;

module.exports = function withAtrasAndroid16(config) {
  config = withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (!app) throw new Error("withAtrasAndroid16: no se encontró <application>.");
    app.$["android:enableOnBackInvokedCallback"] = `@bool/${RECURSO}`;
    return cfg;
  });

  return withDangerousMod(config, [
    "android",
    async (cfg) => {
      const res = path.join(cfg.modRequest.platformProjectRoot, "app/src/main/res");
      for (const [carpeta, valor] of [["values", "false"], ["values-v36", "true"]]) {
        const dir = path.join(res, carpeta);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "kaabmap_atras.xml"), xml(valor));
      }
      return cfg;
    },
  ]);
};
