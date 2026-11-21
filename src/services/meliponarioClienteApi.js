import { supabase } from "../lib/supabase";

/*
 * Acciones del cliente sobre sus meliponarios (backend actual).
 * Todas las valida el servidor: solo el dueño, con su sesión.
 */

export const ESTADOS_OPERATIVOS = [
  {
    value: "activo",
    label: "Activo",
    sub: "Opera con normalidad.",
    color: "#257849",
  },
  {
    value: "inactivo",
    label: "Inactivo",
    sub: "No realiza actividades con regularidad.",
    color: "#747A76",
  },
  {
    value: "temporalmente_suspendido",
    label: "Temporalmente suspendido",
    sub: "Suspendió sus actividades por un tiempo.",
    color: "#B07A00",
  },
  {
    value: "fuera_de_operacion",
    label: "Fuera de operación",
    sub: "Dejó de operar; no se muestra en el mapa público.",
    color: "#B42318",
  },
];

export function infoEstadoOperativo(valor) {
  return (
    ESTADOS_OPERATIVOS.find((e) => e.value === valor) ?? {
      value: valor,
      label: valor || "Sin estado",
      color: "#747A76",
    }
  );
}

function error(err, accion) {
  if (err?.code === "PGRST202" || err?.code === "42883") {
    return new Error(`${accion}: el servidor todavía no tiene disponible esta función.`);
  }
  return new Error(err?.message || `${accion}: no se pudo completar.`);
}

export async function cambiarEstadoOperativoRequest(meliponarioId, estado) {
  const { data, error: err } = await supabase.rpc(
    "cliente_actualizar_estado_operativo",
    { p_meliponario_id: meliponarioId, p_estado_operativo: estado }
  );
  if (err) throw error(err, "Cambiar el estado");
  return data;
}

export async function solicitarDesactivacionRequest(meliponarioId, motivo) {
  const texto = String(motivo ?? "").trim();
  if (texto.length < 10 || texto.length > 1000) {
    throw new Error("Escribe un motivo de 10 a 1000 caracteres.");
  }
  const { data, error: err } = await supabase.rpc(
    "cliente_solicitar_desactivacion_meliponario",
    { p_meliponario_id: meliponarioId, p_motivo: texto }
  );
  if (err) throw error(err, "Solicitar la baja");
  return data;
}

// Mensaje del trabajador cuando pidió corregir el registro básico.
export async function obtenerCorreccionRequest(meliponarioId) {
  const { data, error: err } = await supabase.rpc(
    "cliente_obtener_correccion_registro_basico",
    { p_meliponario_id: meliponarioId }
  );
  if (err) return null;
  return typeof data === "string" && data.trim() ? data.trim() : null;
}


/* =====================================================
   PRODUCTOS DEL MELIPONARIO (catálogo del administrador)
===================================================== */

async function conFoto(producto) {
  if (!producto?.imagen_storage) return { ...producto, foto: null };
  const { data } = await supabase.storage
    .from("kaabmap-productos")
    .createSignedUrl(producto.imagen_storage, 3600);
  return { ...producto, foto: data?.signedUrl ?? null };
}

export async function listarCatalogoProductosRequest() {
  const { data, error: err } = await supabase.rpc("listar_catalogo_productos");
  if (err) throw error(err, "Consultar el catálogo");
  return Promise.all((data ?? []).map(conFoto));
}

// Agrega el producto al meliponario o cambia su disponibilidad.
export async function guardarProductoMeliponarioRequest(meliponarioId, productoId, estado) {
  const { data, error: err } = await supabase.rpc("guardar_producto_meliponario", {
    p_meliponario_id: meliponarioId,
    p_producto_id: productoId,
    p_estado: estado,
  });
  if (err) throw error(err, "Guardar el producto");
  return data;
}
