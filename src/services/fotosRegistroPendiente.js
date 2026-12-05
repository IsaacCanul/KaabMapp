import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";

import { MAX_FOTOS } from "../config/fotos";
import { getJob, updateJob } from "./offline/queue";
import { subirFotosSeleccionadas } from "./meliponarioRemotePhotos";

/*
 * Fotos de los registros guardados sin conexión (Android / iOS).
 *
 * Las fotos de la cámara o la galería pueden vivir en una carpeta
 * temporal; al guardar sin señal se copian a una carpeta propia de la
 * app (una por registro pendiente). Cada descriptor guarda su `uri`
 * dentro del propio registro, así se pueden volver a abrir para editar
 * y se suben al servidor cuando vuelve la conexión.
 */

const carpeta = (jobId) =>
  `${FileSystem.documentDirectory}registros-pendientes/${jobId}/`;

// Formato anterior (solo rutas en AsyncStorage, fuera del registro).
const clavePendienteAnterior = (jobId) => `@kaabmap:photos:pending:${jobId}`;
const carpetaAnterior = (jobId) =>
  `${FileSystem.documentDirectory}kaabmap-photos/pending/${jobId}/`;

const extension = (foto) => {
  const tipo = foto?.mimeType ?? "";
  if (tipo.includes("png")) return "png";
  if (tipo.includes("webp")) return "webp";
  return "jpg";
};

const tipoPorRuta = (uri) => {
  const r = String(uri).toLowerCase();
  if (r.endsWith(".png")) return "image/png";
  if (r.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
};

// Copia las fotos locales y regresa sus descriptores persistentes.
export async function persistPendingPhotos(jobId, imagenes = []) {
  const lista = Array.isArray(imagenes) ? imagenes.slice(0, MAX_FOTOS) : [];
  if (!lista.length) return [];

  const dir = carpeta(jobId);
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});

  const resultado = [];
  for (let i = 0; i < lista.length; i++) {
    const foto = lista[i];
    // Las que ya están en el servidor no se copian.
    if (foto?.remoteId) {
      resultado.push(foto);
      continue;
    }
    if (!foto?.uri) throw new Error(`No se encontró la foto ${i + 1}.`);
    const destino = `${dir}${i}.${extension(foto)}`;
    await FileSystem.copyAsync({ from: foto.uri, to: destino });
    resultado.push({ ...foto, uri: destino, base64: undefined });
  }
  return resultado;
}

/*
 * Fotos de un registro pendiente listas para usarse (editar o subir).
 * Los registros guardados con la versión anterior tienen las rutas
 * aparte; se combinan con sus descripciones.
 */
export async function leerFotosPendientes(jobId) {
  const job = await getJob(jobId);
  const imagenes = Array.isArray(job?.draft?.imagenes) ? job.draft.imagenes : [];
  if (imagenes.every((f) => f?.uri || f?.remoteId)) return imagenes;

  let rutas = [];
  try {
    rutas = JSON.parse((await AsyncStorage.getItem(clavePendienteAnterior(jobId))) ?? "[]");
  } catch {}
  return imagenes.map((f, i) =>
    f?.uri || f?.remoteId || !rutas[i]
      ? f
      : { ...f, uri: rutas[i], mimeType: f?.mimeType ?? tipoPorRuta(rutas[i]) }
  );
}

// Sube las fotos del registro pendiente al meliponario ya creado.
export async function attachPendingPhotos(jobId, meliponarioId) {
  const imagenes = (await leerFotosPendientes(jobId)).filter((f) => f?.uri || f?.remoteId);
  if (imagenes.some((f) => !f?.remoteId)) {
    // Cada foto subida se marca en el registro: si se corta la señal a
    // la mitad, al reintentar no se vuelve a subir.
    await subirFotosSeleccionadas(meliponarioId, imagenes, async (parcial) => {
      const job = await getJob(jobId);
      if (job) {
        await updateJob(jobId, { draft: { ...job.draft, imagenes: parcial } }).catch(() => {});
      }
    });
  }
  await discardPendingPhotos(jobId);
}

export async function discardPendingPhotos(jobId) {
  if (!jobId) return;
  await FileSystem.deleteAsync(carpeta(jobId), { idempotent: true }).catch(() => {});
  await FileSystem.deleteAsync(carpetaAnterior(jobId), { idempotent: true }).catch(() => {});
  await AsyncStorage.removeItem(clavePendienteAnterior(jobId)).catch(() => {});
}
