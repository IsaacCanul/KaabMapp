/*
 * Punto de entrada genérico. En la práctica Metro usa
 * meliponarioPhotos.native.js (Android / iOS) o meliponarioPhotos.web.js.
 */
export {
  attachPendingPhotos,
  discardPendingPhotos,
  persistPendingPhotos,
} from "./fotosRegistroPendiente";

export async function getMeliponarioPhotos() {
  return [];
}
