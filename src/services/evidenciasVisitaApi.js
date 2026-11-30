import { supabase } from "../lib/supabase";
import { obtenerArrayBuffer } from "./meliponarioRemotePhotos";


/* =====================================================
   EVIDENCIAS FOTOGRÁFICAS Y MONITOREO DE LA VISITA TÉCNICA

   Fotos (trabajador asignado, ficha en borrador o corrección):
     1. reservar_evidencia_visita_tecnica → id y ruta en el bucket
     2. subir el archivo a Storage (bucket privado)
     3. confirmar_evidencia_visita_tecnica
     Si la subida falla se cancela la reserva.
   Límites del backend: 20 fotos por visita, JPEG/PNG/WebP, 5 MiB.

   Monitoreo: cinco textos de hasta 5000 caracteres; solo se
   guarda con la ficha en borrador o corrección.
===================================================== */

export const BUCKET_EVIDENCIAS = "kaabmap-evidencias-visitas";
export const MAX_EVIDENCIAS = 20;
export const MAX_BYTES_EVIDENCIA = 5 * 1024 * 1024;
const TIPOS = ["image/jpeg", "image/png", "image/webp"];
const URL_SEGUNDOS = 900;

export const CAMPOS_MONITOREO = [
  {
    id: "condicion_observada",
    titulo: "Condición observada",
    placeholder: "Estado general de las colonias, cajas y hobones...",
  },
  {
    id: "plagas_problemas",
    titulo: "Plagas o problemas",
    placeholder: "Fóridos, hormigas, humedad, colonias débiles...",
  },
  {
    id: "actividades_realizadas",
    titulo: "Actividades realizadas",
    placeholder: "Revisión, división, alimentación, limpieza...",
  },
  {
    id: "observaciones",
    titulo: "Observaciones",
    placeholder: "Otros detalles de la visita...",
  },
  {
    id: "recomendaciones",
    titulo: "Recomendaciones",
    placeholder: "Lo que se recomienda al productor...",
  },
];

const legible = (error, accion) => {
  const m = String(error?.message ?? "");
  if (error?.code === "PGRST202") return new Error(`${accion}: la función aún no está disponible en el servidor.`);
  return new Error(m ? `${accion}: ${m}` : `${accion}: no se pudo completar.`);
};


/* ---------- Monitoreo ---------- */

export function monitoreoVacio() {
  return Object.fromEntries(CAMPOS_MONITOREO.map((c) => [c.id, ""]));
}

export function hayMonitoreo(datos) {
  return CAMPOS_MONITOREO.some((c) => String(datos?.[c.id] ?? "").trim());
}

export async function obtenerMonitoreoRequest(visitaTecnicaId) {
  if (!visitaTecnicaId) return null;
  const { data, error } = await supabase.rpc("obtener_monitoreo_visita_tecnica", {
    p_visita_tecnica_id: visitaTecnicaId,
  });
  if (error) throw legible(error, "Cargar el monitoreo");
  if (!data) return null;
  return Object.fromEntries(CAMPOS_MONITOREO.map((c) => [c.id, data[c.id] ?? ""]));
}

export async function guardarMonitoreoRequest(asignacionId, datos) {
  const p_datos = Object.fromEntries(
    CAMPOS_MONITOREO.map((c) => [c.id, String(datos?.[c.id] ?? "").trim().slice(0, 5000)])
  );
  const { data, error } = await supabase.rpc("guardar_monitoreo_visita_tecnica", {
    p_asignacion_id: asignacionId,
    p_datos,
  });
  if (error) throw legible(error, "Guardar el monitoreo");
  return data;
}


/* ---------- Evidencias ---------- */

async function firmar(rutas) {
  if (!rutas.length) return {};
  const { data, error } = await supabase.storage
    .from(BUCKET_EVIDENCIAS)
    .createSignedUrls(rutas, URL_SEGUNDOS);
  if (error) return {};
  return Object.fromEntries((data ?? []).map((d) => [d.path, d.signedUrl]));
}

// Lista las fotos confirmadas con un enlace temporal (15 min) para verlas.
export async function listarEvidenciasRequest(visitaTecnicaId) {
  if (!visitaTecnicaId) return [];
  const { data, error } = await supabase.rpc("listar_evidencias_visita_tecnica", {
    p_visita_tecnica_id: visitaTecnicaId,
  });
  if (error) throw legible(error, "Cargar las fotografías");
  const filas = Array.isArray(data) ? data : [];
  const urls = await firmar(filas.map((f) => f.ruta_storage));
  return filas.map((f) => ({ ...f, uri: urls[f.ruta_storage] ?? null }));
}

function leerReserva(reserva) {
  const obj = typeof reserva === "string" ? JSON.parse(reserva) : reserva ?? {};
  const c = obj?.data && typeof obj.data === "object" ? obj.data : obj;
  const id = c.evidencia_id ?? c.id ?? null;
  const ruta = c.ruta_storage ?? c.storage_path ?? c.ruta ?? c.path ?? null;
  const bucket = c.bucket_id ?? c.bucket ?? BUCKET_EVIDENCIAS;
  if (!id || typeof ruta !== "string" || !ruta.trim()) {
    throw new Error(
      "La reserva de la fotografía no devolvió id y ruta. Campos recibidos: " +
        Object.keys(c ?? {}).join(", ")
    );
  }
  return { id, ruta, bucket };
}

/*
 * foto: { uri, mimeType, fileSize? } (de expo-image-picker).
 * Regresa la evidencia confirmada con su enlace para verla.
 */
export async function subirEvidenciaRequest(visitaTecnicaId, foto) {
  if (!visitaTecnicaId) throw new Error("Guarda primero el borrador de la ficha.");

  const tipo = foto?.mimeType || "image/jpeg";
  if (!TIPOS.includes(tipo)) throw new Error("Solo se permiten fotografías JPG, PNG o WebP.");

  const bytes = await obtenerArrayBuffer(foto);
  if (bytes.byteLength > MAX_BYTES_EVIDENCIA) {
    throw new Error("La fotografía pesa más de 5 MB. Elige otra o tómala con menor calidad.");
  }

  const { data: reserva, error: errReserva } = await supabase.rpc(
    "reservar_evidencia_visita_tecnica",
    { p_visita_tecnica_id: visitaTecnicaId, p_tipo_mime: tipo }
  );
  if (errReserva) throw legible(errReserva, "Reservar la fotografía");

  const { id, ruta, bucket } = leerReserva(reserva);

  const cancelar = async () => {
    try {
      await supabase.rpc("cancelar_reserva_evidencia_visita_tecnica", { p_evidencia_id: id });
    } catch {
      // Si no se puede cancelar, la reserva queda sin confirmar y no se muestra.
    }
  };

  const { error: errSubida } = await supabase.storage
    .from(bucket)
    .upload(ruta, bytes, { contentType: tipo, upsert: false });
  if (errSubida) {
    await cancelar();
    throw new Error(`No se pudo subir la fotografía: ${errSubida.message}`);
  }

  const { error: errConfirmar } = await supabase.rpc("confirmar_evidencia_visita_tecnica", {
    p_evidencia_id: id,
  });
  if (errConfirmar) {
    await cancelar();
    throw legible(errConfirmar, "Confirmar la fotografía");
  }

  const urls = await firmar([ruta]);
  return { id, ruta_storage: ruta, tipo_mime: tipo, uri: urls[ruta] ?? foto.uri };
}
