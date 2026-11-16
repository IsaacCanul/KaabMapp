import { useCallback, useMemo, useState } from "react";

/*
 * Filtros compartidos de Inicio y Mapa.
 *
 * Datos que usa de cada meliponario (si existen):
 *  - municipio, localidad
 *  - ofrece_venta_miel / ofrece_visitas (oferta)
 *  - especies:  ["Xunán kab", ...] o [{ nombre_comun, nombre_cientifico }]
 *  - productos: ["Miel", "Propóleo", ...] o [{ nombre }]
 *  - tipo_meliponario: "comercial" | "investigacion"
 *    (también acepta finalidad / proposito)
 *
 * Especies, productos y tipo todavía no vienen en la consulta pública
 * del backend; cuando se agreguen, los filtros funcionan sin cambios.
 */

export function normalizar(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function tipoOferta(item) {
  const miel = Boolean(
    item.vende_miel ?? item.vendeMiel ?? item.ofrece_venta_miel
  );
  const visitas = Boolean(
    item.acepta_visitas ?? item.visitable ?? item.ofrece_visitas
  );

  if (miel && visitas) return "ambos";
  if (miel) return "miel";
  if (visitas) return "visitas";
  return "neutro";
}

function nombresDe(lista, ...campos) {
  if (!Array.isArray(lista)) return [];

  return [
    ...new Set(
      lista
        .map((x) => {
          if (typeof x === "string") return x.trim();
          for (const c of campos) {
            const v = String(x?.[c] ?? "").trim();
            if (v) return v;
          }
          return "";
        })
        .filter(Boolean)
    ),
  ];
}

export function especiesDe(item) {
  return nombresDe(
    item.especies ?? item.especies_declaradas,
    "nombre_comun",
    "nombre",
    "nombre_cientifico"
  );
}

export function productosDe(item) {
  return nombresDe(item.productos ?? item.productos_ofrecidos, "nombre");
}

export function finalidadDe(item) {
  if (item.es_investigacion === true) return "investigacion";
  if (item.es_comercial === true) return "comercial";

  const v = normalizar(
    item.tipo_meliponario ?? item.finalidad ?? item.proposito ?? ""
  );

  if (v.includes("investig")) return "investigacion";
  if (v.includes("comerc")) return "comercial";
  return null;
}

// Productos que maneja la app (pantalla de productos).
const PRODUCTOS_BASE = [
  "Miel",
  "Propóleo",
  "Polen",
  "Geopropóleo",
  "Crema",
  "Jabón",
  "Shampoo",
];

const OFERTA = [
  ["todos", "Todas"],
  ["miel", "Venta de miel"],
  ["visitas", "Visitas"],
  ["ambos", "Miel y visitas"],
  ["neutro", "Sin categoría"],
];

const SEP = "||";

const claveLocalidad = (municipio, localidad) =>
  `${municipio}${SEP}${localidad}`;

function contar(lista, fn) {
  const mapa = new Map();
  for (const item of lista) {
    for (const v of fn(item)) {
      const k = normalizar(v);
      if (!k) continue;
      const previo = mapa.get(k);
      mapa.set(k, { nombre: previo?.nombre ?? v, n: (previo?.n ?? 0) + 1 });
    }
  }
  return mapa;
}

export default function useFiltrosMeliponarios(registros) {
  const [buscar, setBuscar] = useState("");
  const [oferta, setOferta] = useState("todos");
  const [municipio, setMunicipio] = useState("");
  const [localidad, setLocalidad] = useState(""); // clave municipio||localidad
  const [especie, setEspecie] = useState("");
  const [producto, setProducto] = useState("");
  const [finalidad, setFinalidad] = useState("");

  /* ---------- Municipios y localidades enlazados ---------- */

  const municipios = useMemo(() => {
    const m = contar(registros, (i) => [String(i.municipio ?? "").trim()]);
    return [...m.values()].sort((a, b) =>
      a.nombre.localeCompare(b.nombre, "es")
    );
  }, [registros]);

  const localidades = useMemo(() => {
    const mapa = new Map();

    for (const i of registros) {
      const mun = String(i.municipio ?? "").trim();
      const loc = String(i.localidad ?? "").trim();
      if (!loc) continue;
      if (municipio && normalizar(mun) !== normalizar(municipio)) continue;

      const k = claveLocalidad(normalizar(mun), normalizar(loc));
      const previo = mapa.get(k);
      mapa.set(k, {
        clave: claveLocalidad(mun, loc),
        municipio: mun,
        localidad: loc,
        n: (previo?.n ?? 0) + 1,
      });
    }

    return [...mapa.values()].sort(
      (a, b) =>
        a.localidad.localeCompare(b.localidad, "es") ||
        a.municipio.localeCompare(b.municipio, "es")
    );
  }, [registros, municipio]);

  const [locMunicipio, locNombre] = localidad
    ? localidad.split(SEP)
    : ["", ""];

  const elegirMunicipio = (m) => {
    setMunicipio(m);
    // Si la localidad elegida no pertenece al municipio nuevo, se quita.
    if (m && localidad && normalizar(locMunicipio) !== normalizar(m)) {
      setLocalidad("");
    }
    if (!m) setLocalidad("");
  };

  const elegirLocalidad = (clave) => {
    setLocalidad(clave);
    // Al elegir una localidad se fija su municipio.
    if (clave) setMunicipio(clave.split(SEP)[0]);
  };

  /* ---------- Especies, productos y tipo ---------- */

  const especies = useMemo(
    () =>
      [...contar(registros, especiesDe).values()].sort((a, b) =>
        a.nombre.localeCompare(b.nombre, "es")
      ),
    [registros]
  );

  const productos = useMemo(() => {
    const m = contar(registros, productosDe);
    for (const p of PRODUCTOS_BASE) {
      const k = normalizar(p);
      if (!m.has(k)) m.set(k, { nombre: p, n: 0 });
    }
    return [...m.values()].sort(
      (a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre, "es")
    );
  }, [registros]);

  const finalidades = useMemo(() => {
    let comercial = 0;
    let investigacion = 0;
    for (const i of registros) {
      const f = finalidadDe(i);
      if (f === "comercial") comercial += 1;
      if (f === "investigacion") investigacion += 1;
    }
    return { comercial, investigacion };
  }, [registros]);

  const conEspecies = especies.reduce((s, e) => s + e.n, 0) > 0;
  const conProductos = productos.some((p) => p.n > 0);
  const conFinalidad = finalidades.comercial + finalidades.investigacion > 0;

  /* ---------- Aplicar ---------- */

  // Memorizado: las pantallas lo usan dentro de useMemo.
  const coincide = useCallback((item) => {
    if (buscar) {
      const texto = [
        item.nombre,
        item.descripcion,
        item.municipio,
        item.localidad,
        ...especiesDe(item),
        ...productosDe(item),
      ]
        .map(normalizar)
        .join(" ");

      if (!texto.includes(normalizar(buscar))) return false;
    }

    if (oferta !== "todos" && tipoOferta(item) !== oferta) return false;

    if (municipio && normalizar(item.municipio) !== normalizar(municipio)) {
      return false;
    }

    if (
      localidad &&
      (normalizar(item.localidad) !== normalizar(locNombre) ||
        normalizar(item.municipio) !== normalizar(locMunicipio))
    ) {
      return false;
    }

    if (
      especie &&
      !especiesDe(item).some((e) => normalizar(e) === normalizar(especie))
    ) {
      return false;
    }

    if (
      producto &&
      !productosDe(item).some((p) => normalizar(p) === normalizar(producto))
    ) {
      return false;
    }

    if (finalidad && finalidadDe(item) !== finalidad) return false;

    return true;
  }, [buscar, oferta, municipio, localidad, especie, producto, finalidad]);

  const hayFiltros = Boolean(
    buscar ||
      municipio ||
      localidad ||
      especie ||
      producto ||
      finalidad ||
      oferta !== "todos"
  );

  const limpiar = () => {
    setBuscar("");
    setOferta("todos");
    setMunicipio("");
    setLocalidad("");
    setEspecie("");
    setProducto("");
    setFinalidad("");
  };

  const sinDatos = (que) =>
    `Los meliponarios publicados todavía no incluyen ${que}. ` +
    "Por ahora solo aparecen los datos de tus propios registros.";

  /* ---------- Configuración de los desplegables ---------- */

  const filtros = [
    {
      key: "municipio",
      label: "Municipio",
      icon: "bee:panal",
      value: municipio,
      onChange: elegirMunicipio,
      options: [
        { value: "", label: "Todos", count: registros.length },
        ...municipios.map((m) => ({
          value: m.nombre,
          label: m.nombre,
          count: m.n,
        })),
      ],
    },
    {
      key: "localidad",
      label: "Localidad",
      icon: "bee:pin",
      value: localidad,
      onChange: elegirLocalidad,
      note: municipio
        ? `Localidades de ${municipio}.`
        : "Al elegir una localidad se selecciona también su municipio.",
      options: [
        { value: "", label: "Todas" },
        ...localidades.map((l) => ({
          value: l.clave,
          label: l.localidad,
          sub: municipio ? undefined : l.municipio,
          count: l.n,
        })),
      ],
    },
    {
      key: "especie",
      label: "Especie",
      icon: "bee:abeja",
      value: especie,
      onChange: setEspecie,
      note: conEspecies ? undefined : sinDatos("sus especies"),
      options: [
        { value: "", label: "Todas" },
        ...especies.map((e) => ({
          value: e.nombre,
          label: e.nombre,
          count: e.n,
        })),
      ],
    },
    {
      key: "producto",
      label: "Producto",
      icon: "bee:frasco",
      value: producto,
      onChange: setProducto,
      note: conProductos ? undefined : sinDatos("sus productos"),
      options: [
        { value: "", label: "Todos" },
        ...productos.map((p) => ({
          value: p.nombre,
          label: p.nombre,
          count: p.n,
        })),
      ],
    },
    {
      key: "finalidad",
      label: "Tipo",
      icon: "bee:lupa",
      value: finalidad,
      onChange: setFinalidad,
      note: conFinalidad
        ? undefined
        : "Los meliponarios todavía no indican si son comerciales o de investigación.",
      options: [
        { value: "", label: "Todos" },
        { value: "comercial", label: "Comercial", count: finalidades.comercial },
        {
          value: "investigacion",
          label: "Investigación",
          count: finalidades.investigacion,
        },
      ],
    },
    {
      key: "oferta",
      label: "Oferta",
      icon: "bee:gota",
      value: oferta,
      onChange: setOferta,
      options: OFERTA.map(([value, label]) => ({
        value,
        label,
        count:
          value === "todos"
            ? undefined
            : registros.filter((i) => tipoOferta(i) === value).length,
      })),
    },
  ];

  return {
    buscar,
    setBuscar,
    filtros,
    coincide,
    hayFiltros,
    limpiar,
  };
}
