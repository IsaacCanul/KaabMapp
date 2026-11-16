import { supabase } from "../lib/supabase";

import { construirFormularioBackend } from "./backend/formularioApi";
import { getMeliponarioByIdRequest } from "./meliponariosApi";
import { getEspeciesRequest } from "./especiesApi";
import {
  BUCKET,
  obtenerArrayBuffer,
  obtenerImagenesRemotas,
  rutaDeReserva,
} from "./meliponarioRemotePhotos";
import { MAX_FOTOS, MIN_FOTOS } from "../config/fotos";


/* =====================================================
   CAMBIOS A MELIPONARIOS APROBADOS

   Reglas:
   - El CLIENTE no cambia su meliponario aprobado directamente:
     envía una solicitud de cambios que revisa un trabajador de
     campo de su zona. Mientras tanto el meliponario sigue igual.
   - El TRABAJADOR DE CAMPO, en un meliponario que el coordinador
     le asignó, verifica todos los datos durante la visita y los
     corrige; las correcciones se aplican al enviar la ficha técnica.
   - Las fotos nuevas se suben aparte y solo se publican al aprobar
     (cliente) o al enviar la ficha (trabajador).

   Usa funciones propuestas al backend en
   supabase/migrations/20261109000000_solicitudes_cambio_meliponarios.sql
   y 20261110000000_agenda_verificacion_push.sql.
   Mientras no estén instaladas, la app avisa en lugar de fallar.
===================================================== */

const esFaltaBackend = (error) =>
  error?.code === "PGRST202" || error?.code === "42883";

function mensaje(error, accion) {
  if (esFaltaBackend(error)) {
    return new Error(
      `${accion} todavía no está disponible: el equipo de backend debe ` +
      "instalar las funciones de solicitudes de cambios."
    );
  }

  return error instanceof Error ? error : new Error(error?.message ?? String(error));
}

const numero = (v) => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};


/* =====================================================
   CONVERTIR UN MELIPONARIO EN FORMULARIO
   Misma forma que usa el registro (MeliponarioDraftContext).
===================================================== */

export function draftDesdeDetalle(detalle, imagenes = [], extra = {}) {
  return {
    meliponarioId: detalle.id,
    localJobId: null,

    nombre: detalle.nombre ?? "",
    descripcion: detalle.descripcion ?? "",

    responsableNombre: [
      detalle.responsable?.nombre,
      detalle.responsable?.apellidos,
    ]
      .filter(Boolean)
      .join(" "),

    municipioId: detalle.municipio_id ?? null,
    municipio: detalle.municipio ?? "",
    localidadId: detalle.localidad_id ?? null,
    localidad: detalle.localidad ?? "",

    latitude: numero(detalle.latitude ?? detalle.latitud),
    longitude: numero(detalle.longitude ?? detalle.longitud),
    locationSource: detalle.metodo_captura === "gps" ? "gps" : "manual",
    locationAccuracy: numero(detalle.precision_metros),

    referenciaUbicacion: detalle.referencia_ubicacion ?? "",
    observacionesCliente: detalle.observaciones_cliente ?? "",

    autorizacionUbicacionExacta: Boolean(detalle.autorizacion_ubicacion_exacta),
    telefonoContacto: detalle.telefono_contacto_publico ?? "",
    nombreContacto: detalle.nombre_contacto_publico ?? "",

    ofreceVentaMiel: Boolean(detalle.ofrece_venta_miel),
    ofreceVisitas: Boolean(detalle.ofrece_visitas),

    especies: (Array.isArray(detalle.especies) ? detalle.especies : []).map((s) => {
      const id = s.especieId ?? s.especie_id ?? s.id;
      return {
        id,
        especieId: id,
        nombre: s.nombre ?? s.nombre_comun ?? "",
        cientifico: s.nombreCientifico ?? s.nombre_cientifico ?? s.cientifico ?? "",
        maya: s.maya ?? "",
        cajasTecnificadas: Number(s.cajasTecnificadas ?? s.cantidad_cajas ?? 0),
        jobones: Number(s.jobones ?? s.cantidad_jobones ?? 0),
      };
    }),

    imagenes: imagenes.slice(0, MAX_FOTOS),

    ...extra,
  };
}


/* =====================================================
   ABRIR PARA EDITAR
===================================================== */

// Cliente: su propio meliponario (lectura que ya permite el backend).
export async function abrirAprobadoComoClienteRequest(meliponarioId) {
  const [detalle, imagenes] = await Promise.all([
    getMeliponarioByIdRequest(meliponarioId),
    obtenerImagenesRemotas(meliponarioId),
  ]);

  if (!detalle) throw new Error("No se encontró el meliponario.");

  return draftDesdeDetalle(detalle, imagenes, {
    modoEdicion: "aprobado",
    volverA: "MyMeliponarios",
  });
}

// Trabajador: verificación de un meliponario que le asignaron.
// Guarda una copia del original para saber después qué corrigió.
export async function abrirParaVerificacionRequest(visita) {
  const meliponarioId = visita?.meliponario_id;
  if (!meliponarioId) throw new Error("La visita no tiene meliponario.");

  const [res, listadas, catalogo] = await Promise.all([
    supabase.rpc("obtener_meliponario_para_edicion", {
      p_meliponario_id: meliponarioId,
    }),
    obtenerImagenesRemotas(meliponarioId).catch(() => []),
    getEspeciesRequest().catch(() => ({ data: [] })),
  ]);

  if (res.error) throw mensaje(res.error, "Abrir los datos del meliponario");
  if (!res.data) {
    throw new Error("No tienes asignado este meliponario o está fuera de tu zona.");
  }

  // Fotos: la función del backend las incluye para el trabajador
  // asignado (el listado normal solo las da al dueño o si es público).
  const fotosBackend = Array.isArray(res.data.fotos) ? res.data.fotos : [];
  const imagenes = fotosBackend.length
    ? (
        await Promise.all(
          fotosBackend.map(async (f) => ({
            id: f.id,
            remoteId: f.id,
            ruta_storage: f.ruta_storage,
            posicion: f.posicion,
            descripcion: f.descripcion,
            uri: await urlFirmada(f.ruta_storage),
            mimeType: "image/jpeg",
          }))
        )
      ).sort((a, b) => Number(a.posicion ?? 0) - Number(b.posicion ?? 0))
    : listadas;

  // Si el backend dice que hay más fotos de las que se pudieron ver,
  // la verificación NO toca las fotos existentes (solo agrega nuevas).
  const totalFotos = Number(res.data.total_fotos ?? imagenes.length);
  const fotosIncompletas = totalFotos > imagenes.filter((f) => f.uri).length;

  // Completar los nombres de las especies con el catálogo.
  const porId = new Map((catalogo?.data ?? []).map((e) => [String(e.id), e]));
  const detalle = {
    ...res.data,
    especies: (res.data.especies ?? []).map((s) => ({
      ...s,
      nombre_comun: porId.get(String(s.especie_id))?.nombre_comun ?? "",
      nombre_cientifico: porId.get(String(s.especie_id))?.nombre_cientifico ?? "",
    })),
  };

  const draft = draftDesdeDetalle(detalle, imagenes, {
    modoEdicion: "verificacion",
    volverA: "FichaTecnica",
    asignacionId: visita.asignacion_id,
    // Para regresar a la ficha con sus datos (popTo reemplaza los params).
    visita,
    fotosIncompletas,
    totalFotosServidor: totalFotos,
  });

  return { ...draft, original: instantanea(draft) };
}


/* =====================================================
   ¿QUÉ CAMBIÓ?
   Copia simple de los datos (sin validar, para que la verificación
   abra aunque al meliponario le falte algo que hay que corregir)
   y comparación con lo capturado.
===================================================== */

const txt = (v) => String(v ?? "").trim();
const num = (v) => (v == null || v === "" ? null : Number(Number(v).toFixed(6)));

function instantanea(draft) {
  return {
    nombre: txt(draft.nombre),
    descripcion: txt(draft.descripcion),
    referencia: txt(draft.referenciaUbicacion),
    localidad: txt(draft.localidadId),
    lat: num(draft.latitude),
    lon: num(draft.longitude),
    miel: Boolean(draft.ofreceVentaMiel),
    visitas: Boolean(draft.ofreceVisitas),
    especies: (draft.especies ?? [])
      .map((e) => [
        txt(e.especieId ?? e.id),
        Number(e.cajasTecnificadas ?? 0),
        Number(e.jobones ?? 0),
      ])
      .sort((a, b) => a[0].localeCompare(b[0])),
    fotos: (draft.imagenes ?? []).map((f) =>
      f?.remoteId ? [txt(f.remoteId), txt(f.descripcion)] : ["nueva"]
    ),
    telefono: txt(draft.telefonoContacto),
    contacto: txt(draft.nombreContacto),
  };
}

export function hayCambios(draft) {
  if (!draft?.original) return true;
  return JSON.stringify(instantanea(draft)) !== JSON.stringify(draft.original);
}


/* =====================================================
   ENVIAR UNA SOLICITUD DE CAMBIOS
   1. solicitar_cambio_meliponario: guarda los datos propuestos
      (queda «preparando», nadie la ve todavía).
   2. Sube las fotos nuevas a la carpeta de la solicitud.
   3. enviar_solicitud_cambio: la pasa a «pendiente» de revisión.
   Si algo falla a la mitad, volver a enviar reemplaza la
   solicitud que quedó «preparando»; no se duplica.
===================================================== */

export function datosPropuestos(draft) {
  const fotos = (draft.imagenes ?? []).slice(0, MAX_FOTOS);
  const verificacion = draft.modoEdicion === "verificacion";

  const datos = {
    ...construirFormularioBackend(draft),

    // Contacto público: solo lo cambia el dueño (no la verificación).
    ...(verificacion
      ? {}
      : {
          contacto: {
            telefono: String(draft.telefonoContacto ?? "").trim() || null,
            nombre: String(draft.nombreContacto ?? "").trim() || null,
          },
        }),

    // Fotos ya publicadas que se quedan (las que no aparecen aquí
    // se quitan al aprobar), con su orden y descripción.
    fotos_conservar: fotos
      .map((foto, i) => ({ foto, posicion: i + 1 }))
      .filter(({ foto }) => foto?.remoteId)
      .map(({ foto, posicion }) => ({
        imagen_id: foto.remoteId,
        posicion,
        descripcion: String(foto.descripcion ?? "").trim().slice(0, 120) || null,
      })),
  };

  // Sin la lista completa de fotos no se manda «fotos_conservar»: el
  // backend deja las fotos como están y solo agrega las nuevas.
  if (draft.fotosIncompletas) delete datos.fotos_conservar;

  return datos;
}

async function subirFotoDeSolicitud(solicitudId, foto, posicion) {
  const mimeType = foto?.mimeType ?? "image/jpeg";

  if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
    throw new Error("Solo se permiten imágenes JPG, PNG o WebP.");
  }

  const bytes = await obtenerArrayBuffer(foto);

  const { data: reserva, error } = await supabase.rpc(
    "reservar_imagen_solicitud_cambio",
    {
      p_solicitud_cambio_id: solicitudId,
      p_tipo_mime: mimeType,
      p_posicion: posicion,
      p_descripcion: String(foto.descripcion ?? "").trim().slice(0, 120) || null,
    }
  );

  if (error) throw mensaje(error, "Subir las fotografías de la solicitud");

  const ruta = rutaDeReserva(reserva);

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(ruta, bytes, { contentType: mimeType, upsert: false });

  if (uploadError) {
    throw new Error(
      "No se pudo subir una fotografía de la solicitud: " + uploadError.message
    );
  }
}

// Crea la solicitud («preparando») y sube sus fotos nuevas.
// La usan el cliente (después la envía a revisión) y la ficha
// técnica del trabajador (la aplica al enviar la ficha).
export async function prepararSolicitudCambioRequest(
  draft,
  motivo,
  { onPhotosProgress } = {}
) {
  const fotos = (draft.imagenes ?? []).slice(0, MAX_FOTOS);

  // Con fotos que no se pudieron ver, cuentan las del servidor + las nuevas.
  const total = draft.fotosIncompletas
    ? Number(draft.totalFotosServidor ?? 0) + fotos.filter((f) => !f?.remoteId).length
    : fotos.length;

  if (total < MIN_FOTOS) {
    throw new Error(`El meliponario debe conservar al menos ${MIN_FOTOS} fotografías.`);
  }
  if (total > MAX_FOTOS) {
    throw new Error(`El meliponario puede tener máximo ${MAX_FOTOS} fotografías.`);
  }

  const { data: solicitudId, error } = await supabase.rpc(
    "solicitar_cambio_meliponario",
    {
      p_meliponario_id: draft.meliponarioId,
      p_datos: datosPropuestos(draft),
      p_motivo: String(motivo ?? "").trim().slice(0, 500) || null,
    }
  );

  if (error) throw mensaje(error, "Guardar los cambios");
  if (!solicitudId) throw new Error("El backend no devolvió la solicitud de cambios.");

  // Fotos nuevas: se guardan en la solicitud, no en el meliponario.
  const nuevas = fotos
    .map((foto, i) => ({ foto, posicion: i + 1 }))
    .filter(({ foto }) => !foto?.remoteId);

  let subidas = 0;
  for (const { foto, posicion } of nuevas) {
    await subirFotoDeSolicitud(solicitudId, foto, posicion);
    subidas += 1;
    onPhotosProgress?.(subidas, nuevas.length);
  }

  return solicitudId;
}

// Cliente: prepara la solicitud y la manda a revisión.
export async function enviarSolicitudCambioRequest(draft, opciones = {}) {
  const solicitudId = await prepararSolicitudCambioRequest(
    draft,
    draft.motivoCambio,
    opciones
  );

  const { error: envioError } = await supabase.rpc("enviar_solicitud_cambio", {
    p_solicitud_cambio_id: solicitudId,
  });

  if (envioError) throw mensaje(envioError, "Enviar la solicitud de cambios");

  return solicitudId;
}


/* =====================================================
   ESTADO DE MIS SOLICITUDES DE CAMBIOS
   La más reciente de cada meliponario, por id de meliponario.
===================================================== */

export async function getMisSolicitudesCambioRequest() {
  const { data, error } = await supabase.rpc("mis_solicitudes_cambio");

  if (error) {
    // Sin backend instalado: la app sigue funcionando sin estados.
    if (esFaltaBackend(error)) return {};
    throw error;
  }

  const porMeliponario = {};
  for (const s of Array.isArray(data) ? data : []) {
    porMeliponario[String(s.meliponario_id)] = s;
  }
  return porMeliponario;
}

export const cambioEnRevision = (s) =>
  s?.estado === "pendiente" || s?.estado === "en_revision";


/* =====================================================
   REVISIÓN (TRABAJADOR DE CAMPO)
===================================================== */

// Solicitudes de cambios de clientes en las zonas del trabajador.
export async function getBandejaCambiosRequest() {
  const { data, error } = await supabase.rpc("bandeja_solicitudes_cambio");

  if (error) throw mensaje(error, "La bandeja de solicitudes de cambios");

  return Array.isArray(data) ? data : [];
}

async function urlFirmada(ruta) {
  if (!ruta) return null;
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(ruta, 3600);
  return error ? null : data.signedUrl;
}

// Datos actuales frente a los propuestos, con sus fotos listas para ver.
export async function obtenerSolicitudCambioRequest(solicitudId) {
  const { data, error } = await supabase.rpc("obtener_solicitud_cambio", {
    p_solicitud_cambio_id: solicitudId,
  });

  if (error) throw mensaje(error, "Abrir la solicitud de cambios");
  if (!data) throw new Error("No tienes acceso a esta solicitud de cambios.");

  const conUrl = (lista) =>
    Promise.all(
      (Array.isArray(lista) ? lista : []).map(async (f) => ({
        ...f,
        uri: await urlFirmada(f.ruta_storage),
      }))
    );

  const [fotosActuales, fotosNuevas] = await Promise.all([
    conUrl(data.fotos_actuales),
    conUrl(data.fotos_nuevas),
  ]);

  return { ...data, fotos_actuales: fotosActuales, fotos_nuevas: fotosNuevas };
}

// decision: «aprobar» (aplica los cambios) o «rechazar» (pide comentario).
export async function resolverSolicitudCambioRequest(solicitudId, decision, comentario) {
  const texto = String(comentario ?? "").trim();

  if (decision === "rechazar" && texto.length < 5) {
    throw new Error("Explica al solicitante por qué se rechazan los cambios.");
  }

  const { error } = await supabase.rpc("resolver_solicitud_cambio", {
    p_solicitud_cambio_id: solicitudId,
    p_decision: decision,
    p_comentario: texto || null,
  });

  if (error) throw mensaje(error, "Resolver la solicitud de cambios");
}
