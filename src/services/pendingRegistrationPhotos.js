import { getJob } from "./offline/queue";

// Fotos guardadas en el teléfono de un registro pendiente (para editarlo).
export async function readPendingRegistrationPhotos(jobId) {
  const job = await getJob(jobId);
  return Array.isArray(job?.draft?.imagenes) ? job.draft.imagenes : [];
}
