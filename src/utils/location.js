import {
  Platform,
} from "react-native";

import * as Location
  from "expo-location";

import NetInfo
  from "@react-native-community/netinfo";


/* =====================================================
   LÍMITES APROXIMADOS DE YUCATÁN
===================================================== */

export const YUCATAN_BOUNDS = {
  minLatitude: 19.45,
  maxLatitude: 21.65,

  minLongitude: -90.45,
  maxLongitude: -87.45,
};


/* =====================================================
   NORMALIZAR TEXTO
===================================================== */

export function normalizarLugar(
  value = ""
) {
  return String(value)
    .normalize("NFD")
    .replace(
      /[\u0300-\u036f]/g,
      ""
    )
    .toLowerCase()
    .replace(
      /^municipio de\s+/,
      ""
    )
    .replace(
      /^estado de\s+/,
      ""
    )
    .replace(
      /,\s*yucatan$/,
      ""
    )
    .trim();
}


/* =====================================================
   VALIDAR YUCATÁN
===================================================== */

export function estaEnYucatan(
  latitudeOrCoords,
  longitude
) {
  let latitude =
    latitudeOrCoords;

  let finalLongitude =
    longitude;


  if (
    typeof latitudeOrCoords ===
    "object"
  ) {
    latitude =
      latitudeOrCoords?.latitude;

    finalLongitude =
      latitudeOrCoords?.longitude;
  }


  const lat =
    Number(latitude);

  const lng =
    Number(
      finalLongitude
    );


  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  ) {
    return false;
  }


  return (
    lat >=
      YUCATAN_BOUNDS.minLatitude &&
    lat <=
      YUCATAN_BOUNDS.maxLatitude &&
    lng >=
      YUCATAN_BOUNDS.minLongitude &&
    lng <=
      YUCATAN_BOUNDS.maxLongitude
  );
}


/*
 * Alias para no romper código viejo
 * de MapScreen.
 */
export function pareceEstarEnYucatan(
  coords
) {
  return estaEnYucatan(
    coords
  );
}


/* =====================================================
   OBTENER UBICACIÓN ACTUAL
===================================================== */

export async function obtenerUbicacionActual() {
  /* -------------------------------
     WEB
  -------------------------------- */

  if (
    Platform.OS === "web"
  ) {
    if (
      typeof navigator ===
        "undefined" ||
      !navigator.geolocation
    ) {
      throw new Error(
        "Este navegador no permite obtener tu ubicación."
      );
    }


    return new Promise(
      (
        resolve,
        reject
      ) => {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            resolve({
              latitude:
                position.coords
                  .latitude,

              longitude:
                position.coords
                  .longitude,

              accuracy:
                position.coords
                  .accuracy,
            });
          },

          (error) => {
            console.error(
              "ERROR GEOLOCALIZACIÓN WEB:",
              error
            );


            if (
              error.code === 1
            ) {
              reject(
                new Error(
                  "Debes permitir el acceso a tu ubicación."
                )
              );

              return;
            }


            if (
              error.code === 2
            ) {
              reject(
                new Error(
                  "No fue posible determinar tu ubicación."
                )
              );

              return;
            }


            if (
              error.code === 3
            ) {
              reject(
                new Error(
                  "La ubicación tardó demasiado en responder."
                )
              );

              return;
            }


            reject(
              new Error(
                "No se pudo obtener tu ubicación."
              )
            );
          },

          {
            enableHighAccuracy:
              true,

            maximumAge:
              0,

            timeout:
              20000,
          }
        );
      }
    );
  }


  /* -------------------------------
     ANDROID / IOS
  -------------------------------- */

  const {
    status,
  } =
    await Location.requestForegroundPermissionsAsync();


  if (
    status !== "granted"
  ) {
    throw new Error(
      "Debes permitir el acceso a tu ubicación."
    );
  }


  // El GPS puede tardar (o no responder) bajo techo o sin señal: se
  // espera hasta 25 s y, si no llega, se usa la última posición
  // conocida del teléfono (si es de los últimos 10 minutos).
  const ESPERA_MS = 25000;
  let position = await Promise.race([
    Location.getCurrentPositionAsync({
      accuracy:
        Location.Accuracy.High,
    }).catch(() => null),
    new Promise((resolve) => setTimeout(() => resolve(null), ESPERA_MS)),
  ]);

  if (!position) {
    position = await Location.getLastKnownPositionAsync({
      maxAge: 10 * 60 * 1000,
    }).catch(() => null);
  }

  if (!position) {
    throw new Error(
      "El GPS no respondió. Sal a un lugar abierto e inténtalo de nuevo, o toca el mapa para señalar el meliponario."
    );
  }

  return {
    latitude:
      position.coords.latitude,

    longitude:
      position.coords.longitude,

    accuracy:
      position.coords.accuracy,
  };
}


/* =====================================================
   GEOCODIFICACIÓN INVERSA
===================================================== */

/*
 * MapTiler (el mismo proveedor de los mapas) devuelve el municipio
 * de forma confiable y, en zonas urbanas, la localidad. Funciona
 * igual en web y en el teléfono.
 */
async function direccionDesdeMapTiler(latitude, longitude) {
  const key = process.env.EXPO_PUBLIC_MAPTILER_KEY;
  if (!key) return null;

  const response = await fetch(
    `https://api.maptiler.com/geocoding/${longitude},${latitude}.json` +
      `?key=${encodeURIComponent(key)}&language=es`
  );

  if (!response.ok) return null;

  const data = await response.json();
  const features = Array.isArray(data?.features) ? data.features : [];

  const textos = (tipos) =>
    features
      .filter((f) => (f.place_type ?? []).some((t) => tipos.includes(t)))
      .map((f) => f.text)
      .filter(Boolean);

  const municipioCandidates = textos(["municipality", "county"]);

  // Primero los nombres de poblado y al final las colonias.
  const localidadCandidates = [
    ...textos(["municipal_district", "locality", "village", "town", "city"]),
    ...textos(["place"]),
    ...textos(["neighbourhood"]),
  ];

  if (!municipioCandidates.length) return null;

  return {
    estado: textos(["region"])[0] ?? "",
    municipioCandidates,
    localidadCandidates,
    displayName: features[0]?.place_name ?? "",
    raw: data,
  };
}


export async function obtenerDireccionDesdeCoordenadas(punto) {
  // Identificar el lugar requiere internet: sin señal se avisa de
  // inmediato para elegir municipio y localidad de la lista.
  const red = await NetInfo.fetch().catch(() => null);
  if (red && (red.isConnected === false || red.isInternetReachable === false)) {
    throw new Error(SIN_RED_DIRECCION);
  }

  let reloj;
  try {
    return await Promise.race([
      direccionDesdeCoordenadas(punto),
      new Promise((_, rechazar) => {
        reloj = setTimeout(() => rechazar(new Error(SIN_RED_DIRECCION)), 15000);
      }),
    ]);
  } finally {
    clearTimeout(reloj);
  }
}

export const SIN_RED_DIRECCION =
  "Sin conexión no se puede identificar el lugar automáticamente.";

async function direccionDesdeCoordenadas({
  latitude,
  longitude,
}) {
  try {
    const maptiler = await direccionDesdeMapTiler(latitude, longitude);
    if (maptiler) return maptiler;
  } catch (err) {
    console.warn("GEOCODIFICACIÓN MAPTILER:", err?.message);
  }

  /* ===================================================
     WEB → NOMINATIM / OSM (respaldo)
  =================================================== */

  if (
    Platform.OS === "web"
  ) {
    const params =
      new URLSearchParams({
        format:
          "jsonv2",

        lat:
          String(latitude),

        lon:
          String(longitude),

        addressdetails:
          "1",

        zoom:
          "18",

        "accept-language":
          "es",
      });


    const response =
      await fetch(
        `https://nominatim.openstreetmap.org/reverse?${params.toString()}`
      );


    if (
      !response.ok
    ) {
      throw new Error(
        "No fue posible identificar el municipio y la localidad."
      );
    }


    const result =
      await response.json();


    const address =
      result?.address ??
      {};


    /*
     * Nominatim puede variar los nombres
     * dependiendo del lugar.
     *
     * Por eso regresamos varios candidatos.
     */
    const municipioCandidates = [
      address.municipality,
      address.county,
      address.city_district,
      address.city,
      address.town,
    ].filter(Boolean);


    const localidadCandidates = [
      address.village,
      address.hamlet,
      address.town,
      address.city,
      address.suburb,
      address.neighbourhood,
      address.quarter,
      address.locality,
    ].filter(Boolean);


    return {
      estado:
        address.state ??
        "",

      municipioCandidates,

      localidadCandidates,

      displayName:
        result?.display_name ??
        "",

      raw:
        result,
    };
  }


  /* ===================================================
     ANDROID / IOS → EXPO LOCATION (respaldo)
  =================================================== */

  const results =
    await Location.reverseGeocodeAsync({
      latitude,
      longitude,
    });


  const address =
    results?.[0];


  if (!address) {
    throw new Error(
      "No fue posible identificar el municipio y la localidad."
    );
  }


  const municipioCandidates = [
    address.subregion,
    address.district,
    address.city,
  ].filter(Boolean);


  const localidadCandidates = [
    address.city,
    address.district,
    address.name,
    address.subregion,
  ].filter(Boolean);


  return {
    estado:
      address.region ??
      "",

    municipioCandidates,

    localidadCandidates,

    displayName:
      address.formattedAddress ??
      "",

    raw:
      address,
  };
}