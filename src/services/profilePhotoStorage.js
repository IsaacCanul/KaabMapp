import { Platform } from "react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";

import { supabase } from "../lib/supabase";
import { obtenerArrayBuffer } from "./meliponarioRemotePhotos";

/*
 * Foto de perfil.
 *
 * Se guarda en el backend: bucket privado kaabmap-perfiles, en
 * perfiles/<id del usuario>/avatar.jpg, y se asocia al perfil con
 * actualizar_mi_foto_perfil. Para mostrarla se pide un enlace firmado.
 *
 * Además se conserva una copia en el teléfono para verla sin conexión.
 */

const BUCKET = "kaabmap-perfiles";
const MAX_BYTES = 5 * 1024 * 1024;

const rutaAvatar = (userId) => `perfiles/${userId}/avatar.jpg`;
const claveLocal = (userId) => `@kaabmap:profile-photo:${userId}`;
const carpetaLocal = () => `${FileSystem.documentDirectory}kaabmap-profile/`;
const archivoLocal = (userId) => `${carpetaLocal()}${userId}.jpg`;

async function leerCopiaLocal(userId) {
  try {
    const guardada = await AsyncStorage.getItem(claveLocal(userId));
    if (!guardada) return null;
    if (Platform.OS === "web") return guardada;
    const info = await FileSystem.getInfoAsync(guardada);
    return info.exists ? guardada : null;
  } catch {
    return null;
  }
}

// origen: { uri, base64? } local, o la URL firmada para descargarla.
async function guardarCopiaLocal(userId, origen) {
  try {
    if (Platform.OS === "web") {
      if (origen?.base64) {
        await AsyncStorage.setItem(claveLocal(userId), `data:image/jpeg;base64,${origen.base64}`);
      }
      return;
    }
    await FileSystem.makeDirectoryAsync(carpetaLocal(), { intermediates: true }).catch(() => {});
    const destino = archivoLocal(userId);
    await FileSystem.deleteAsync(destino, { idempotent: true });
    if (origen?.url) {
      await FileSystem.downloadAsync(origen.url, destino);
    } else {
      await FileSystem.copyAsync({ from: origen.uri, to: destino });
    }
    await AsyncStorage.setItem(claveLocal(userId), destino);
  } catch (e) {
    // La copia local es solo para verla sin conexión: no bloquea.
    console.warn("COPIA LOCAL FOTO PERFIL:", e?.message);
  }
}

/*
 * Enlace para mostrar la foto. rutaStorage es perfiles.foto_perfil_storage.
 * Sin conexión (o si falla el enlace) se usa la copia del teléfono.
 */
export async function obtenerFotoPerfil(userId, rutaStorage) {
  if (!userId) return null;

  const local = await leerCopiaLocal(userId);
  if (!rutaStorage) return local;

  try {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(rutaStorage, 60 * 60);
    if (error || !data?.signedUrl) return local;

    // Primera vez en este teléfono: se guarda una copia para sin conexión.
    if (!local) guardarCopiaLocal(userId, { url: data.signedUrl });

    // ?v evita que la imagen anterior quede en caché tras cambiarla.
    return `${data.signedUrl}&v=${Date.now()}`;
  } catch {
    return local;
  }
}

/*
 * Sube (o reemplaza) la foto del usuario y la asocia a su perfil.
 * image: { uri, base64?, mimeType } ya procesada en JPEG.
 */
export async function subirFotoPerfil(userId, image) {
  if (!userId) throw new Error("No existe usuario para guardar la fotografía.");
  if (!image?.uri && !image?.base64) throw new Error("No existe una imagen válida.");

  const bytes = await obtenerArrayBuffer(image);
  if (bytes.byteLength > MAX_BYTES) {
    throw new Error("La fotografía pesa más de 5 MB. Elige otra.");
  }

  const ruta = rutaAvatar(userId);

  const { error: errSubida } = await supabase.storage
    .from(BUCKET)
    .upload(ruta, bytes, { upsert: true, contentType: "image/jpeg" });
  if (errSubida) {
    throw new Error(`No se pudo subir la fotografía: ${errSubida.message}`);
  }

  const { error: errPerfil } = await supabase.rpc("actualizar_mi_foto_perfil", {
    p_ruta_storage: ruta,
  });
  if (errPerfil) {
    throw new Error(errPerfil.message || "No se pudo asociar la fotografía a tu perfil.");
  }

  await guardarCopiaLocal(userId, image);

  return (await obtenerFotoPerfil(userId, ruta)) ?? image.uri;
}
