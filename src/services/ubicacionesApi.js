import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  supabase,
} from "../lib/supabase";

/*
 * Catálogo de municipios y localidades.
 *
 * Se consulta en línea y, además, se guarda completo en el teléfono
 * (agrupado por municipio) para poder registrar sin conexión. Se
 * descarga en segundo plano la primera vez que hay sesión y señal, y
 * se renueva cada 15 días. El catálogo es público para cualquier
 * cuenta, por eso no se borra al cerrar sesión.
 */

// v2: incluye las claves INEGI (para ubicar en el mapa sin conexión).
const CLAVE = "kaabmap:catalogo:v2:";
const CLAVE_ANTERIOR = "kaabmap:catalogo:v1:";
const CLAVE_MUNICIPIOS = `${CLAVE}municipios`;
const CLAVE_FECHA = `${CLAVE}fecha`;
const claveLocalidades = (municipioId) => `${CLAVE}loc:${municipioId}`;
const VIGENCIA_MS = 15 * 24 * 60 * 60 * 1000;


/* =====================================================
   PAGINACIÓN
===================================================== */

async function allPages(
  createQuery,
  pageSize = 500
) {
  const all = [];

  for (
    let from = 0;
    ;
    from += pageSize
  ) {
    const { data, error } =
      await createQuery().range(
        from,
        from + pageSize - 1
      );

    if (error) {
      throw error;
    }

    const batch =
      data ?? [];

    all.push(...batch);

    if (
      batch.length < pageSize
    ) {
      break;
    }
  }

  return all;
}


/* =====================================================
   COPIA EN EL TELÉFONO
===================================================== */

async function leerJson(clave) {
  try {
    const t = await AsyncStorage.getItem(clave);
    return t ? JSON.parse(t) : null;
  } catch {
    return null;
  }
}

// Localidades guardadas en forma compacta: [id, nombre, clave_localidad].
const expandir = (municipioId, filas) =>
  (filas ?? []).map(([id, nombre, clave]) => ({
    id,
    nombre,
    clave_localidad: clave ?? null,
    municipio_id: municipioId,
    activo: true,
  }));

async function guardarLocalidades(municipioId, localidades) {
  try {
    await AsyncStorage.setItem(
      claveLocalidades(municipioId),
      JSON.stringify(localidades.map((l) => [l.id, l.nombre, l.clave_localidad ?? null]))
    );
  } catch {
    // Sin espacio: se seguirá consultando en línea.
  }
}

// Usa la consulta en línea; si falla (sin señal), la copia guardada.
async function conCopia(enLinea, deCopia) {
  try {
    return await enLinea();
  } catch (error) {
    const copia = await deCopia();
    if (copia && copia.length) return copia;
    throw error;
  }
}


/* =====================================================
   MUNICIPIOS ACTIVOS
===================================================== */

export function getMunicipiosRequest() {
  return conCopia(
    async () => {
      const data = await allPages(
        () =>
          supabase
            .from("municipios")
            .select(
              "id,nombre,clave_municipio,activo"
            )
            .eq(
              "activo",
              true
            )
            .order("nombre")
            .order("id")
      );
      if (data.length) {
        AsyncStorage.setItem(CLAVE_MUNICIPIOS, JSON.stringify(data)).catch(() => {});
      }
      return data;
    },
    () => leerJson(CLAVE_MUNICIPIOS)
  );
}


/* =====================================================
   LOCALIDADES POR MUNICIPIO
===================================================== */

export function getLocalidadesByMunicipioRequest(
  municipioId
) {
  if (!municipioId) {
    return Promise.resolve([]);
  }

  return conCopia(
    async () => {
      const data = await allPages(
        () =>
          supabase
            .from("localidades")
            .select(
              "id,nombre,clave_localidad,municipio_id,activo"
            )
            .eq(
              "municipio_id",
              municipioId
            )
            .eq(
              "activo",
              true
            )
            .order("nombre")
            .order("id")
      );
      if (data.length) guardarLocalidades(municipioId, data);
      return data;
    },
    async () => expandir(municipioId, await leerJson(claveLocalidades(municipioId)))
  );
}


/* =====================================================
   LOCALIDADES POR IDENTIFICADOR
===================================================== */

export async function getLocalidadesByIdsRequest(
  ids = []
) {
  const safe = [
    ...new Set(
      ids.filter(Boolean)
    ),
  ];

  if (!safe.length) {
    return [];
  }

  const all = [];

  for (
    let i = 0;
    i < safe.length;
    i += 100
  ) {
    const { data, error } =
      await supabase
        .from("localidades")
        .select(
          "id,nombre,municipio_id,activo"
        )
        .in(
          "id",
          safe.slice(
            i,
            i + 100
          )
        );

    if (error) {
      throw error;
    }

    all.push(
      ...(data ?? [])
    );
  }

  return all;
}


/* =====================================================
   DESCARGA COMPLETA PARA USO SIN CONEXIÓN
===================================================== */

let descargando = null;

export function precargarCatalogoUbicaciones({ forzar = false } = {}) {
  if (descargando) return descargando;

  descargando = (async () => {
    const fecha = Number(await AsyncStorage.getItem(CLAVE_FECHA).catch(() => 0)) || 0;
    if (!forzar && Date.now() - fecha < VIGENCIA_MS) return false;

    const municipios = await getMunicipiosRequest();

    const todas = await allPages(
      () =>
        supabase
          .from("localidades")
          .select("id,nombre,clave_localidad,municipio_id")
          .eq("activo", true)
          .order("municipio_id")
          .order("nombre")
          .order("id")
          // Ya se guarda aquí; que no se duplique en la copia general.
          .setHeader("x-kaabmap-sin-copia", "1"),
      1000
    );

    const porMunicipio = new Map(municipios.map((m) => [m.id, []]));
    for (const l of todas) {
      if (!porMunicipio.has(l.municipio_id)) porMunicipio.set(l.municipio_id, []);
      porMunicipio.get(l.municipio_id).push([l.id, l.nombre, l.clave_localidad ?? null]);
    }

    await AsyncStorage.multiSet([
      ...[...porMunicipio].map(([id, filas]) => [claveLocalidades(id), JSON.stringify(filas)]),
      [CLAVE_FECHA, String(Date.now())],
    ]);

    // Quita la versión anterior del catálogo (sin claves).
    const viejas = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(CLAVE_ANTERIOR));
    if (viejas.length) await AsyncStorage.multiRemove(viejas);
    return true;
  })().finally(() => {
    descargando = null;
  });

  return descargando;
}
