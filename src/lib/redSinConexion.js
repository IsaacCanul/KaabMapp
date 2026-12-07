import AsyncStorage from "@react-native-async-storage/async-storage";

/*
 * fetch para el cliente de Supabase con soporte sin conexión.
 *
 * - Lecturas (consultas GET, RPC de solo lectura y el usuario de la
 *   sesión): cuando hay señal se guarda la última respuesta en el
 *   teléfono; sin señal se devuelve esa copia. La copia se separa por
 *   cuenta (identificador del usuario del token) para no mezclar datos.
 * - Cualquier otra petición sin señal recibe una respuesta 503 con un
 *   mensaje claro en español, en lugar del error técnico de Android.
 */

export const MENSAJE_SIN_CONEXION =
  "Sin conexión a internet. Revisa tu señal e inténtalo de nuevo.";

const PREFIJO = "kaabmap:cache:v1:";
// Última cuenta que consultó con señal. Sin señal y con el token vencido
// las peticiones salen sin identidad; así se encuentran sus copias.
const CLAVE_ULTIMA_CUENTA = `${PREFIJO}ultima-cuenta`;
const MAX_BYTES = 400 * 1024;

// RPC que solo consultan datos (se pueden guardar y reutilizar).
const RPC_LECTURA =
  /\/rest\/v1\/rpc\/(listar_|obtener_|mis_|bandeja_|coord_agenda|coord_calendario|coord_historial|coord_bandeja|coord_mis_|coord_trabajadores|cliente_mis_|cliente_obtener|historial_|get_|buscar_)/;

function cuentaDe(headers) {
  try {
    const auth =
      (typeof headers?.get === "function" ? headers.get("Authorization") : headers?.Authorization ?? headers?.authorization) ?? "";
    const token = String(auth).replace(/^Bearer\s+/i, "");
    const parte = token.split(".")[1];
    if (!parte) return "anon";
    const json = JSON.parse(globalThis.atob(parte.replace(/-/g, "+").replace(/_/g, "/")));
    return json.sub || json.role || "anon";
  } catch {
    return "anon";
  }
}

function leerEncabezado(headers, nombre) {
  if (!headers) return null;
  if (typeof headers.get === "function") return headers.get(nombre);
  const k = Object.keys(headers).find((h) => h.toLowerCase() === nombre);
  return k ? headers[k] : null;
}

// Quita un encabezado interno antes de enviar (el servidor no lo acepta).
function sinEncabezado(headers, nombre) {
  if (typeof headers?.get === "function") {
    const h = new Headers(headers);
    h.delete(nombre);
    return h;
  }
  return Object.fromEntries(Object.entries(headers ?? {}).filter(([k]) => k.toLowerCase() !== nombre));
}

function esLectura(url, metodo) {
  if (metodo === "GET") {
    return url.includes("/rest/v1/") || url.includes("/auth/v1/user");
  }
  return metodo === "POST" && RPC_LECTURA.test(url);
}

function textoCuerpo(body) {
  if (body == null) return "";
  return typeof body === "string" ? body : "";
}

function respuesta(cuerpo, estado = 200, extra = {}) {
  return new Response(cuerpo, {
    status: estado,
    headers: { "Content-Type": "application/json", ...extra },
  });
}

function esErrorDeRed(e) {
  const m = String(e?.message ?? e ?? "");
  return /network|fetch failed|UnknownHost|resolve host|Failed to connect|timeout|ECONN|ENOTFOUND|offline/i.test(m) || e?.name === "TypeError";
}

export async function fetchSinConexion(entrada, opciones = {}) {
  const url = typeof entrada === "string" ? entrada : entrada?.url ?? String(entrada);
  const metodo = String(opciones.method ?? entrada?.method ?? "GET").toUpperCase();
  // Descargas que ya se guardan aparte (catálogo de ubicaciones).
  const sinCopia = leerEncabezado(opciones.headers, "x-kaabmap-sin-copia");
  if (sinCopia) opciones = { ...opciones, headers: sinEncabezado(opciones.headers, "x-kaabmap-sin-copia") };
  const lectura = !sinCopia && esLectura(url, metodo);
  const cuenta = cuentaDe(opciones.headers);
  const resto = `${metodo}:${url}:${textoCuerpo(opciones.body)}`;
  const clave = lectura ? `${PREFIJO}${cuenta}:${resto}` : null;

  try {
    const r = await fetch(entrada, opciones);
    // Guardar copia de las lecturas correctas.
    if (clave && r.ok && cuenta !== "anon") {
      AsyncStorage.setItem(CLAVE_ULTIMA_CUENTA, cuenta).catch(() => {});
    }
    if (clave && r.ok) {
      r.clone()
        .text()
        .then((t) => {
          if (t.length <= MAX_BYTES) {
            const encabezados = {};
            ["content-range", "content-profile"].forEach((h) => {
              const v = r.headers.get(h);
              if (v) encabezados[h] = v;
            });
            return AsyncStorage.setItem(clave, JSON.stringify({ t, s: r.status, h: encabezados }));
          }
          return null;
        })
        .catch(() => {});
    }
    return r;
  } catch (e) {
    if (!esErrorDeRed(e)) throw e;

    if (clave) {
      try {
        let guardado = await AsyncStorage.getItem(clave);
        if (!guardado && cuenta === "anon") {
          const ultima = await AsyncStorage.getItem(CLAVE_ULTIMA_CUENTA);
          if (ultima) guardado = await AsyncStorage.getItem(`${PREFIJO}${ultima}:${resto}`);
        }
        if (guardado) {
          const { t, s, h } = JSON.parse(guardado);
          return respuesta(t, s, { ...(h ?? {}), "x-kaabmap-sin-conexion": "1" });
        }
      } catch {
        // Sin copia utilizable: se informa sin conexión.
      }
    }

    return respuesta(
      JSON.stringify({ message: MENSAJE_SIN_CONEXION, msg: MENSAJE_SIN_CONEXION, error: MENSAJE_SIN_CONEXION, code: "OFFLINE" }),
      503
    );
  }
}

// Borra las copias guardadas (por ejemplo, al cerrar sesión).
export async function limpiarCopiasSinConexion() {
  try {
    const claves = await AsyncStorage.getAllKeys();
    await AsyncStorage.multiRemove(claves.filter((k) => k.startsWith(PREFIJO)));
  } catch {
    // Nada que limpiar.
  }
}
