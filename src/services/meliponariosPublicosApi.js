import { supabase } from "../lib/supabase";
import { urlEspecie } from "./especiesMultimedia";

// Esta RPC debe ser provista por el equipo del backend.
// No se consulta auth.getUser(): funciona con la clave publishable
// siempre que el servidor autorice al rol anon.
async function consultarPublicados(id = null) {
  const { data, error } = await supabase.rpc(
    "listar_meliponarios_publicos",
    { p_id: id }
  );

  if (error) {
    console.warn("KAABMAP CONSULTA PÚBLICA:", error.code, error.message);

    if (error.code === "PGRST202" || error.code === "42883") {
      throw new Error(
        "El backend todavía no tiene disponible la función " +
        "listar_meliponarios_publicos(p_id). Contacta al equipo de base de datos."
      );
    }
    if (error.code === "42501" || error.code === "PGRST301") {
      throw new Error(
        "El servidor no permite consultar los meliponarios sin iniciar sesión. " +
        "El equipo de backend debe revisar el acceso de lectura pública."
      );
    }
    throw error;
  }

  // Es útil admitir una respuesta de un registro o una lista.
  // El backend es el responsable de filtrar lo realmente publicable.
  return Array.isArray(data) ? data : data ? [data] : [];
}

export async function getMeliponariosPublicosRequest() {
  return consultarPublicados(null);
}

export async function getDetalleMeliponarioPublicoRequest(id) {
  if (!id) throw new Error("Falta el ID del meliponario.");
  const lista = await consultarPublicados(id);
  return lista.find((m) =>
    String(m.id ?? m.meliponario_id) === String(id)
  ) ?? null;
}

// Las fotografías públicas requieren una función y URLs autorizadas
// por el backend. No leer el bucket privado directamente como visitante.
export async function getImagenesPublicasRequest(id) {
  if (!id) return [];
  const { data, error } = await supabase.rpc(
    "listar_imagenes_meliponario",
    { p_meliponario_id: id }
  );
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}


/* =====================================================
   ESPECIES Y PRODUCTOS DE UN MELIPONARIO
   Especies: las de la ficha técnica aprobada (solo publicados).
   Productos: del catálogo, con su disponibilidad. Los ven el dueño
   y, si está publicado, cualquier persona.
===================================================== */

export async function listarEspeciesPublicasRequest(meliponarioId) {
  const { data, error } = await supabase.rpc(
    "listar_especies_meliponario_publicas",
    { p_meliponario_id: meliponarioId }
  );
  if (error) return [];
  return (data ?? []).map((e) => ({
    id: e.especie_id,
    nombre: e.nombre_comun || e.nombre_cientifico,
    nombre_comun: e.nombre_comun,
    nombre_cientifico: e.nombre_cientifico,
    cantidad_cajas: e.cantidad_cajas,
    cantidad_jobones: e.cantidad_jobones,
    // Imagen y zumbido de la especie (bucket público kaabmap-especies).
    imagen: urlEspecie(e.imagen_storage),
    audio: urlEspecie(e.audio_storage),
  }));
}

export const DISPONIBILIDAD_PRODUCTO = {
  disponible: { label: "Disponible", color: "#257849", fondo: "#E5F3DF" },
  bajo_pedido: { label: "Bajo pedido", color: "#926000", fondo: "#FFF0CE" },
  no_disponible: { label: "No disponible", color: "#B42318", fondo: "#FDECEC" },
};

export async function listarProductosMeliponarioRequest(meliponarioId) {
  const { data, error } = await supabase.rpc("listar_productos_meliponario", {
    p_meliponario_id: meliponarioId,
  });
  if (error) {
    if (error.code === "42501") return [];
    throw error;
  }

  return Promise.all(
    (data ?? []).map(async (p) => {
      let foto = null;
      if (p.imagen_storage) {
        const { data: firmada } = await supabase.storage
          .from("kaabmap-productos")
          .createSignedUrl(p.imagen_storage, 3600);
        foto = firmada?.signedUrl ?? null;
      }
      return { ...p, foto };
    })
  );
}
