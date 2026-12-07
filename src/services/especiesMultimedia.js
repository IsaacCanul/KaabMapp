import { supabase } from "../lib/supabase";

/*
 * Imagen y audio (zumbido) de las especies. El administrador los sube al
 * bucket público kaabmap-especies; las consultas de especies devuelven
 * imagen_storage y audio_storage. Como el bucket es público, la URL se arma
 * sin pedir nada al servidor (funciona igual con la copia sin conexión).
 */

const BUCKET = "kaabmap-especies";

export function urlEspecie(ruta) {
  if (!ruta || typeof ruta !== "string") return null;
  return supabase.storage.from(BUCKET).getPublicUrl(ruta).data?.publicUrl ?? null;
}

// Agrega `imagen` y `audio` (URLs) a una fila de especie del backend.
export function conMultimediaEspecie(fila) {
  if (!fila) return fila;
  return {
    ...fila,
    imagen: urlEspecie(fila.imagen_storage) ?? fila.imagen ?? null,
    audio: urlEspecie(fila.audio_storage) ?? fila.audio ?? null,
  };
}
