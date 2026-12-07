import { leerFotosPendientes } from "./fotosRegistroPendiente";

// Fotos guardadas en el teléfono de un registro pendiente (para editarlo).
export async function readPendingRegistrationPhotos(jobId) {
  return leerFotosPendientes(jobId);
}
