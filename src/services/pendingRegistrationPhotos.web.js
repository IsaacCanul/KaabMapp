import localforage from "localforage";

import { getJob } from "./offline/queue";

// Fotos guardadas en el navegador de un registro pendiente (para editarlo):
// el registro guarda las descripciones y localforage las imágenes.
export async function readPendingRegistrationPhotos(jobId) {
  const job = await getJob(jobId);
  const imagenes = Array.isArray(job?.draft?.imagenes) ? job.draft.imagenes : [];
  const datos = (await localforage.getItem(`@kaabmap:photos:pending:${jobId}`).catch(() => null)) ?? [];
  return imagenes.map((f, i) =>
    f?.uri || f?.remoteId || !datos[i] ? f : { ...f, uri: datos[i] }
  );
}
