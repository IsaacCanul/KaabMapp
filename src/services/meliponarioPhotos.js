import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";

import { getJob } from "./offline/queue";
import { subirFotosSeleccionadas } from "./meliponarioRemotePhotos";

/*
 * Fotos de los registros guardados sin conexión.
 *
 * Las fotos de la cámara o la galería pueden vivir en una carpeta
 * temporal; al guardar sin señal se copian a una carpeta propia de la
 * app (una por registro pendiente) y se suben cuando vuelve la conexión.
 */

const carpeta = (jobId) => `${FileSystem.documentDirectory}registros-pendientes/${jobId}/`;

const extension = (foto) => {
  const tipo = foto?.mimeType ?? "";
  if (tipo.includes("png")) return "png";
  if (tipo.includes("webp")) return "webp";
  return "jpg";
};

// Copia las fotos locales y regresa sus descriptores persistentes.
export async function persistPendingPhotos(jobId, imagenes = []) {
  if (Platform.OS === "web") return imagenes;

  const dir = carpeta(jobId);
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});

  const resultado = [];
  for (let i = 0; i < imagenes.length; i++) {
    const foto = imagenes[i];
    // Las que ya están en el servidor no se copian.
    if (foto?.remoteId || !foto?.uri) {
      resultado.push(foto);
      continue;
    }
    const destino = `${dir}${i}.${extension(foto)}`;
    await FileSystem.copyAsync({ from: foto.uri, to: destino });
    resultado.push({ ...foto, uri: destino, base64: undefined });
  }
  return resultado;
}

// Sube las fotos del registro pendiente al meliponario ya creado.
export async function attachPendingPhotos(jobId, meliponarioId) {
  const job = await getJob(jobId);
  const imagenes = job?.draft?.imagenes ?? [];
  if (imagenes.some((f) => !f?.remoteId)) {
    await subirFotosSeleccionadas(meliponarioId, imagenes);
  }
  await discardPendingPhotos(jobId);
}

export async function discardPendingPhotos(jobId) {
  if (Platform.OS === "web") return;
  await FileSystem.deleteAsync(carpeta(jobId), { idempotent: true }).catch(() => {});
}
