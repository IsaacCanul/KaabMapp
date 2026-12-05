import { getSesionConRespaldo, supabase } from "../lib/supabase";
import { getMeliponariosPublicosRequest } from "./meliponariosPublicosApi";
import { listarProductosMeliponarioRequest } from "./meliponariosPublicosApi";
import {
  getMisMeliponariosMapaRequest,
  getMisMeliponariosRequest,
} from "./meliponariosApi";

function numero(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function normalizar(item, esMio = false) {
  if (!item) return null;

  const id = item.id ?? item.meliponario_id;
  const latitude = numero(item.latitude ?? item.latitud);
  const longitude = numero(item.longitude ?? item.longitud);

  if (!id || latitude === null || longitude === null) return null;

  return {
    ...item,
    id,
    latitude,
    longitude,
    latitud: latitude,
    longitud: longitude,
    es_mio: esMio,
    categoria_marcador: item.categoria_marcador ?? "neutro",
    vende_miel:
      item.vende_miel ??
      item.ofrece_venta_miel ??
      item.vendeMiel ??
      false,
    acepta_visitas:
      item.acepta_visitas ??
      item.ofrece_visitas ??
      item.visitable ??
      false,
  };
}

/**
 * Público: RPC de publicación.
 * Privado: solo la cuenta propietaria.
 *
 * Nunca consulta directamente las coordenadas
 * privadas de otros usuarios.
 */
export async function getMeliponariosMapaRequest() {
  const {
    data: sesion,
    error: errorSesion,
  } = await getSesionConRespaldo();

  if (errorSesion) {
    console.warn(
      "MAPA SESIÓN:",
      errorSesion.message
    );
  }

  const autenticado = Boolean(
    sesion?.session?.user?.id
  );

  const [
    publicosRes,
    privadosRes,
    propiosRes,
  ] = await Promise.allSettled([
    getMeliponariosPublicosRequest(),

    autenticado
      ? getMisMeliponariosMapaRequest()
      : Promise.resolve([]),

    autenticado
      ? getMisMeliponariosRequest()
      : Promise.resolve([]),
  ]);

  const publico =
    publicosRes.status === "fulfilled" &&
    Array.isArray(publicosRes.value)
      ? publicosRes.value
      : [];

  const privados =
    privadosRes.status === "fulfilled" &&
    Array.isArray(privadosRes.value)
      ? privadosRes.value
      : [];

  const propios =
    propiosRes.status === "fulfilled" &&
    Array.isArray(propiosRes.value)
      ? propiosRes.value
      : [];

  if (publicosRes.status === "rejected") {
    console.warn(
      "MAPA PÚBLICO:",
      publicosRes.reason?.message
    );
  }

  if (privadosRes.status === "rejected") {
    console.warn(
      "MAPA PRIVADO:",
      privadosRes.reason?.message
    );
  }

  if (propiosRes.status === "rejected") {
    console.warn(
      "MAPA DATOS PROPIOS:",
      propiosRes.reason?.message
    );
  }

  // No ocultar un fallo de permisos
  // como si fuera una lista vacía legítima.
  if (
    publicosRes.status === "rejected" &&
    (
      !autenticado ||
      privadosRes.status === "rejected"
    )
  ) {
    throw new Error(
      "No se pudieron consultar los marcadores. " +
      "Revisa los permisos de las RPC de Supabase."
    );
  }

  const porId = new Map();

  // 1. Meliponarios publicados.
  for (const p of publico) {
    const item = normalizar(p);

    if (item) {
      porId.set(
        String(item.id),
        item
      );
    }
  }

  // 2. Datos descriptivos de mis registros.
  const propiosPorId = new Map(
    propios.map((p) => [
      String(p.id),
      p,
    ])
  );

  // 3. Ubicaciones privadas autorizadas
  // únicamente para el propietario.
  for (const p of privados) {
    const id =
      p.id ??
      p.meliponario_id;

    if (!id) continue;

    const extra =
      propiosPorId.get(String(id)) ?? {};

    const publicoPrevio =
      porId.get(String(id)) ?? {};

    const item = normalizar(
      {
        ...publicoPrevio,
        ...extra,
        ...p,

        id,

        nombre:
          p.nombre ??
          extra.nombre ??
          publicoPrevio.nombre ??
          "Meliponario",

        descripcion:
          extra.descripcion ??
          publicoPrevio.descripcion ??
          "",

        municipio:
          extra.municipio ??
          p.municipio ??
          publicoPrevio.municipio ??
          "",

        localidad:
          extra.localidad ??
          p.localidad ??
          publicoPrevio.localidad ??
          "",
      },
      true
    );

    if (item) {
      porId.set(
        String(id),
        item
      );
    }
  }

  console.log(
    "MAPA: públicos",
    publico.length
  );

  console.log(
    "MAPA: privados propios",
    privados.length
  );

  console.log(
    "MAPA: marcadores válidos",
    porId.size
  );

  if (autenticado) {
    await agregarDatosPropios(porId);
  }

  return [...porId.values()];
}

/*
 * Especies y productos de los meliponarios propios, para los filtros.
 * La consulta pública todavía no los incluye; de los ajenos se usarán
 * cuando el backend los agregue (campos `especies` y `productos`).
 */
async function agregarDatosPropios(porId) {
  const propios = [...porId.values()].filter((i) => i.es_mio);
  if (!propios.length) return;

  const ids = propios.map((i) => i.id);

  const [especiesRes, productosRes] = await Promise.allSettled([
    supabase
      .from("meliponarios_especies_declaradas")
      .select("meliponario_id, especies(nombre_comun, nombre_cientifico)")
      .in("meliponario_id", ids),
    // Productos del catálogo que ofrece cada meliponario propio.
    Promise.all(
      propios.map((m) =>
        listarProductosMeliponarioRequest(m.id)
          .then((lista) => lista.map((p) => ({ ...p, meliponario_id: m.id })))
          .catch(() => [])
      )
    ).then((listas) => listas.flat()),
  ]);

  const especiesPorId = new Map();
  const filas =
    especiesRes.status === "fulfilled" && !especiesRes.value.error
      ? especiesRes.value.data ?? []
      : [];

  for (const fila of filas) {
    const e = fila.especies;
    const nombre = e?.nombre_comun || e?.nombre_cientifico;
    if (!nombre) continue;
    const k = String(fila.meliponario_id);
    especiesPorId.set(k, [...(especiesPorId.get(k) ?? []), nombre]);
  }

  const productosPorId = new Map();
  const productos =
    productosRes.status === "fulfilled" && Array.isArray(productosRes.value)
      ? productosRes.value
      : [];

  for (const p of productos) {
    if (p?.estado === "no_disponible" || !p?.nombre) continue;
    const k = String(p.meliponario_id);
    productosPorId.set(k, [...(productosPorId.get(k) ?? []), p.nombre]);
  }

  for (const item of propios) {
    const k = String(item.id);
    porId.set(k, {
      ...item,
      especies: item.especies ?? especiesPorId.get(k) ?? [],
      productos: item.productos ?? productosPorId.get(k) ?? [],
    });
  }
}