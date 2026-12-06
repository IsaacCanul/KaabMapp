import { Platform } from "react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import * as FileSystem from "expo-file-system/legacy";

import { subirFotoPerfil } from "./profilePhotoStorage";

/*
 * Foto de perfil elegida al crear la cuenta.
 *
 * 1. Antes de registrarse se genera un permiso temporal (64 caracteres
 *    hexadecimales) que viaja en los metadatos de la cuenta como
 *    kaabmap_registro_foto_token.
 * 2. Con la cuenta creada se envía la foto a la Edge Function
 *    registro-foto-perfil (todavía no hay sesión, por eso se usa el permiso).
 * 3. Si la función no la acepta (por ejemplo, la APK no envía el encabezado
 *    Origin que la función exige a los navegadores) o no hay señal, la foto
 *    se queda en el teléfono y se sube sola en el primer inicio de sesión
 *    con actualizar_mi_foto_perfil.
 */

const URL_FUNCION = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/registro-foto-perfil`;
const LLAVE = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const clavePendiente = (email) =>
  `@kaabmap:foto-registro-pendiente:${String(email ?? "").trim().toLowerCase()}`;

export async function generarTokenFotoRegistro() {
  const bytes = await Crypto.getRandomBytesAsync(32);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// foto: { uri, base64?, mimeType: "image/jpeg" } ya procesada.
async function enviarAFuncion({ userId, token, foto }) {
  // Android / iOS: el fetch de la app no acepta archivos en FormData
  // («Unsupported FormDataPart implementation»); se usa la subida nativa.
  if (Platform.OS !== "web") {
    const r = await FileSystem.uploadAsync(URL_FUNCION, foto.uri, {
      httpMethod: "POST",
      uploadType: FileSystem.FileSystemUploadType.MULTIPART,
      fieldName: "photo",
      mimeType: "image/jpeg",
      parameters: { userId, registrationToken: token },
      headers: { apikey: LLAVE, Authorization: `Bearer ${LLAVE}` },
    });
    let cuerpoNativo = {};
    try {
      cuerpoNativo = JSON.parse(r.body || "{}");
    } catch {}
    if (r.status < 200 || r.status >= 300 || !cuerpoNativo?.ok) {
      throw new Error(cuerpoNativo?.error || `La foto no se pudo subir (${r.status}).`);
    }
    return cuerpoNativo.foto_perfil_storage;
  }

  const form = new FormData();
  form.append("userId", userId);
  form.append("registrationToken", token);

  const blob = await (await fetch(foto.uri)).blob();
  form.append("photo", new File([blob], "perfil.jpg", { type: "image/jpeg" }));

  const respuesta = await fetch(URL_FUNCION, {
    method: "POST",
    headers: { apikey: LLAVE, Authorization: `Bearer ${LLAVE}` },
    body: form,
  });

  let cuerpo = {};
  try {
    cuerpo = await respuesta.json();
  } catch {}

  if (!respuesta.ok || !cuerpo?.ok) {
    throw new Error(cuerpo?.error || `La foto no se pudo subir (${respuesta.status}).`);
  }
  return cuerpo.foto_perfil_storage;
}

async function guardarPendiente(email, foto) {
  if (Platform.OS === "web") {
    if (foto.base64) {
      await AsyncStorage.setItem(clavePendiente(email), `data:image/jpeg;base64,${foto.base64}`);
    }
    return;
  }
  const dir = `${FileSystem.documentDirectory}kaabmap-profile/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
  const destino = `${dir}registro-${Date.now()}.jpg`;
  await FileSystem.copyAsync({ from: foto.uri, to: destino });
  await AsyncStorage.setItem(clavePendiente(email), destino);
}

/*
 * Se llama justo después de crear la cuenta. Nunca lanza error: la cuenta
 * ya existe y la foto es opcional. Regresa "subida" o "pendiente".
 */
export async function enviarFotoDeRegistro({ userId, email, token, foto }) {
  if (!foto?.uri) return null;
  try {
    if (!userId || !token) throw new Error("Sin datos de la cuenta.");
    await enviarAFuncion({ userId, token, foto });
    return "subida";
  } catch (e) {
    console.warn("FOTO DE REGISTRO (queda pendiente):", e?.message);
    await guardarPendiente(email, foto).catch(() => {});
    return "pendiente";
  }
}

/*
 * En cada inicio de sesión: si al crear la cuenta en este teléfono quedó
 * una foto sin subir, se sube ahora. Si falla (sin señal), se reintenta
 * en el siguiente inicio de sesión.
 */
export async function subirFotoRegistroPendiente(user) {
  if (!user?.id || !user?.email) return;
  const clave = clavePendiente(user.email);
  let uri = null;
  try {
    uri = await AsyncStorage.getItem(clave);
  } catch {}
  if (!uri) return;

  try {
    const foto = uri.startsWith("data:")
      ? { uri, base64: uri.split(",")[1], mimeType: "image/jpeg" }
      : { uri, mimeType: "image/jpeg" };
    await subirFotoPerfil(user.id, foto);
    await AsyncStorage.removeItem(clave);
    if (!uri.startsWith("data:")) {
      await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
    }
  } catch (e) {
    console.warn("FOTO DE REGISTRO PENDIENTE:", e?.message);
  }
}
