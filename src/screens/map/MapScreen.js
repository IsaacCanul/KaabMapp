import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import KaabMapMap from "../../components/Mapa";
import FilterSelect from "../../components/FilterSelect";
import BeeIcon, { HexDot } from "../../components/BeeIcons";
import useFiltrosMeliponarios from "../../hooks/useFiltrosMeliponarios";
import { infoEstadoOperativo } from "../../services/meliponarioClienteApi";
import {
  MARKER_COLORS,
  getMarkerCategory,
} from "../../components/kaabMarkerStyle";
import {
  getMeliponariosMapaRequest,
} from "../../services/mapaMeliponariosApi";
import {
  obtenerImagenesRemotas,
} from "../../services/meliponarioRemotePhotos";
import {
  obtenerUbicacionActual,
  pareceEstarEnYucatan,
} from "../../utils/location";

const C = {
  green: "#06492E",
  action: "#075A3D",
  cream: "#FCFAF2",
  soft: "#E7F0E8",
  border: "#E6E1D5",
  gray: "#747A76",
  text: "#15261F",
};

const SOMBRA = "0px 4px 16px rgba(6, 73, 46, 0.18)";

const CENTRO_YUCATAN = { latitude: 20.85, longitude: -89.0, zoom: 8 };

// Separación inferior para no tapar la atribución del mapa.
const MARGEN_INFERIOR = 26;

const RADIO_CERCA_KM = 50;

const CATEGORIAS = {
  miel: "Miel",
  visitas: "Visitas",
  ambos: "Miel y visitas",
  otro: "Sin categoría",
};

const OPCIONES_DISTANCIA = [
  { value: "todas", label: "Cualquiera" },
  { value: "cerca", label: `A ${RADIO_CERCA_KM} km` },
];

function distancia(a, b) {
  const rad = (n) => (n * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(dLon / 2) ** 2;

  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function textoDistancia(km) {
  if (!Number.isFinite(km)) return "";
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

function lugar(item) {
  return (
    [item.localidad, item.municipio].filter(Boolean).join(", ") || "Yucatán"
  );
}

/* Etiqueta de color con la categoría del pin. */
function Categoria({ item }) {
  const cat = getMarkerCategory(item);
  return (
    <View style={[s.badge, { backgroundColor: `${MARKER_COLORS[cat]}22` }]}>
      <HexDot color={MARKER_COLORS[cat]} />
      <Text style={[s.badgeText, { color: C.text }]}>{CATEGORIAS[cat]}</Text>
    </View>
  );
}

function BotonFlotante({ icon, onPress, label, activo }) {
  return (
    <TouchableOpacity
      style={[s.fab, activo && s.fabActive]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      activeOpacity={0.85}
    >
      <Ionicons name={icon} size={22} color={activo ? "white" : C.green} />
    </TouchableOpacity>
  );
}

export default function MapScreen({ navigation }) {
  const insets = useSafeAreaInsets();

  const [todos, setTodos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [cerca, setCerca] = useState(false);
  const [ubicacion, setUbicacion] = useState(null);
  const [centrar, setCentrar] = useState(null);
  const [mensaje, setMensaje] = useState("");
  const [revision, setRevision] = useState(0);

  const [seleccionado, setSeleccionado] = useState(null);
  const [listaAbierta, setListaAbierta] = useState(false);
  const [portadas, setPortadas] = useState({});

  // Altura del panel inferior, para colocar encima los botones flotantes.
  const [altoPanel, setAltoPanel] = useState(90);

  const medirPanel = (e) => {
    const alto = Math.round(e.nativeEvent.layout.height);
    setAltoPanel((previo) => (previo === alto ? previo : alto));
  };

  const recargar = () => setRevision((n) => n + 1);

  /* =========================================
     CARGAR MAPA DESDE SUPABASE
  ========================================= */

  useFocusEffect(
    useCallback(() => {
      let activo = true;

      async function cargar() {
        setCargando(true);
        setError("");

        try {
          const lista = await getMeliponariosMapaRequest();
          if (activo) setTodos(Array.isArray(lista) ? lista : []);
        } catch (e) {
          if (activo) {
            setError(e?.message ?? "No fue posible cargar el mapa.");
            setTodos([]);
          }
        } finally {
          if (activo) setCargando(false);
        }
      }

      cargar();

      return () => {
        activo = false;
      };
    }, [revision])
  );

  // El aviso se oculta solo después de unos segundos.
  useEffect(() => {
    if (!mensaje) return undefined;
    const t = setTimeout(() => setMensaje(""), 5000);
    return () => clearTimeout(t);
  }, [mensaje]);

  // Portada del meliponario elegido (una sola consulta por registro).
  useEffect(() => {
    const id = seleccionado?.id;
    if (!id || portadas[id] !== undefined) return undefined;

    let activo = true;

    obtenerImagenesRemotas(id)
      .then((fotos) => {
        if (activo) {
          setPortadas((p) => ({ ...p, [id]: fotos?.[0]?.uri ?? null }));
        }
      })
      .catch(() => {
        if (activo) setPortadas((p) => ({ ...p, [id]: null }));
      });

    return () => {
      activo = false;
    };
  }, [seleccionado?.id]);

  /* =========================================
     FILTROS
  ========================================= */

  const conUbicacion = useMemo(
    () =>
      todos.filter(
        (item) =>
          item &&
          Number.isFinite(Number(item.latitude)) &&
          Number.isFinite(Number(item.longitude))
      ),
    [todos]
  );

  const {
    buscar,
    setBuscar,
    filtros,
    coincide,
    hayFiltros: hayFiltrosBase,
    limpiar: limpiarBase,
  } = useFiltrosMeliponarios(conUbicacion);

  const visibles = useMemo(() => {
    const lista = conUbicacion.filter((item) => {
      if (!coincide(item)) return false;

      if (cerca && ubicacion && distancia(ubicacion, item) > RADIO_CERCA_KM) {
        return false;
      }

      return true;
    });

    // Con ubicación conocida, los más cercanos primero.
    if (ubicacion) {
      return lista
        .map((item) => ({
          ...item,
          _km: distancia(ubicacion, {
            latitude: Number(item.latitude),
            longitude: Number(item.longitude),
          }),
        }))
        .sort((a, b) => a._km - b._km);
    }

    return lista;
  }, [conUbicacion, coincide, cerca, ubicacion]);

  // Mantiene al día el elegido (p. ej. su distancia) y cierra su
  // tarjeta si deja de cumplir los filtros.
  useEffect(() => {
    if (!seleccionado) return;
    const actual = visibles.find(
      (i) => String(i.id) === String(seleccionado.id)
    );
    setSeleccionado(actual ?? null);
  }, [visibles]);

  const hayFiltros = hayFiltrosBase || cerca;

  /* =========================================
     ACCIONES
  ========================================= */

  const irADetalle = (item) => {
    navigation.navigate("MeliponarioDetail", {
      id: item.id,
      meliponarioId: item.id,
      meliponario: item,
    });
  };

  const elegir = (item) => {
    setSeleccionado(item);
    setListaAbierta(false);
    setCentrar({
      latitude: Number(item.latitude),
      longitude: Number(item.longitude),
      zoom: 12,
      t: Date.now(),
    });
  };

  const comoLlegar = (item) => {
    const destino = `${Number(item.latitude)},${Number(item.longitude)}`;
    Linking.openURL(
      `https://www.google.com/maps/dir/?api=1&destination=${destino}`
    ).catch(() => setMensaje("No se pudo abrir la app de mapas."));
  };

  const pedirUbicacion = async () => {
    const pos = await obtenerUbicacionActual();

    if (!pareceEstarEnYucatan(pos)) {
      throw new Error(
        "Tu ubicación está fuera de Yucatán; no se puede usar aquí."
      );
    }

    setUbicacion(pos);
    return pos;
  };

  const irAMiUbicacion = async () => {
    try {
      setMensaje("");
      const pos = ubicacion ?? (await pedirUbicacion());
      setCentrar({ ...pos, zoom: 12, t: Date.now() });
    } catch (e) {
      setMensaje(e?.message ?? "No se pudo obtener tu ubicación.");
    }
  };

  const verTodoYucatan = () => {
    setSeleccionado(null);
    setCentrar({ ...CENTRO_YUCATAN, t: Date.now() });
  };

  const cambiarCerca = async (activar) => {
    if (!activar) {
      setCerca(false);
      return;
    }

    try {
      setMensaje("");
      const pos = ubicacion ?? (await pedirUbicacion());
      setCerca(true);
      setCentrar({ ...pos, zoom: 9, t: Date.now() });
    } catch (e) {
      setMensaje(e?.message ?? "No se pudo obtener tu ubicación.");
    }
  };

  const limpiar = () => {
    limpiarBase();
    setCerca(false);
  };

  /* =========================================
     PANTALLA
  ========================================= */

  const portada = seleccionado ? portadas[seleccionado.id] : undefined;
  const aviso = mensaje || error;

  return (
    <View style={s.screen}>
      {/* MAPA A PANTALLA COMPLETA */}

      <View style={StyleSheet.absoluteFill}>
        <KaabMapMap
          mode="explorar"
          markers={visibles}
          centerOn={centrar}
          userLocation={ubicacion}
          onMarkerPress={elegir}
          onMapPress={() => {
            setSeleccionado(null);
            setListaAbierta(false);
          }}
          controls={false}
        />
      </View>

      {/* BÚSQUEDA Y FILTROS FLOTANTES */}

      <View
        style={[s.top, { paddingTop: insets.top + 10 }]}
        pointerEvents="box-none"
      >
        <View style={s.search}>
          <Ionicons name="search-outline" size={20} color={C.green} />

          <TextInput
            style={s.input}
            value={buscar}
            onChangeText={setBuscar}
            placeholder="Buscar meliponarios"
            placeholderTextColor={C.gray}
            returnKeyType="search"
          />

          {!!buscar && (
            <TouchableOpacity
              onPress={() => setBuscar("")}
              accessibilityLabel="Borrar búsqueda"
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={20} color={C.gray} />
            </TouchableOpacity>
          )}

          <View style={s.searchDivider} />

          <TouchableOpacity
            onPress={recargar}
            accessibilityLabel="Actualizar mapa"
            hitSlop={8}
          >
            {cargando ? (
              <ActivityIndicator size="small" color={C.green} />
            ) : (
              <Ionicons name="refresh" size={20} color={C.green} />
            )}
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.pills}
          style={s.pillsScroll}
          keyboardShouldPersistTaps="handled"
        >
          {filtros.map(({ key, ...filtro }) => (
            <FilterSelect key={key} variant="pill" {...filtro} />
          ))}

          <FilterSelect
            variant="pill"
            label="Distancia"
            icon="bee:vuelo"
            value={cerca ? "cerca" : "todas"}
            options={OPCIONES_DISTANCIA}
            onChange={(v) => cambiarCerca(v === "cerca")}
          />

          {hayFiltros && (
            <TouchableOpacity
              style={s.clearPill}
              onPress={limpiar}
              accessibilityRole="button"
              accessibilityLabel="Limpiar filtros"
            >
              <Ionicons name="close" size={15} color={C.action} />
              <Text style={s.clearText}>Limpiar</Text>
            </TouchableOpacity>
          )}
        </ScrollView>

        {!!aviso && (
          <View style={s.toast}>
            <Ionicons name="alert-circle-outline" size={18} color="#9D5A00" />
            <Text style={s.toastText}>{aviso}</Text>
          </View>
        )}
      </View>

      {/* BOTONES FLOTANTES */}

      {!listaAbierta && (
        <View
          style={[
            s.fabs,
            // Siempre por encima del panel o la tarjeta, midiendo su
            // altura real (cambia según el tamaño de letra del teléfono).
            { bottom: MARGEN_INFERIOR + altoPanel + 16 },
          ]}
        >
          <BotonFlotante
            icon="scan-outline"
            label="Ver todo Yucatán"
            onPress={verTodoYucatan}
          />
          <BotonFlotante
            icon="locate"
            label="Ir a mi ubicación"
            onPress={irAMiUbicacion}
            activo={Boolean(ubicacion)}
          />
        </View>
      )}

      {/* TARJETA DEL MELIPONARIO ELEGIDO */}

      {seleccionado ? (
        <View style={[s.sheet, s.preview]} onLayout={medirPanel}>
          <TouchableOpacity
            style={s.previewClose}
            onPress={() => setSeleccionado(null)}
            accessibilityLabel="Cerrar"
            hitSlop={8}
          >
            <Ionicons name="close" size={18} color={C.green} />
          </TouchableOpacity>

          <TouchableOpacity
            style={s.previewRow}
            onPress={() => irADetalle(seleccionado)}
            activeOpacity={0.85}
          >
            <View style={s.photo}>
              {portada ? (
                <Image source={{ uri: portada }} style={s.photoImg} />
              ) : portada === undefined ? (
                <ActivityIndicator color={C.green} />
              ) : (
                <BeeIcon name="jobon" size={42} color={C.action} />
              )}
            </View>

            <View style={s.previewInfo}>
              <Text style={s.previewTitle} numberOfLines={2}>
                {seleccionado.nombre ?? "Meliponario"}
              </Text>

              <View style={s.metaRow}>
                <Ionicons name="location-outline" size={14} color={C.gray} />
                <Text style={s.meta} numberOfLines={1}>
                  {lugar(seleccionado)}
                  {seleccionado._km !== undefined
                    ? ` · ${textoDistancia(seleccionado._km)}`
                    : ""}
                </Text>
              </View>

              <View style={s.badges}>
                <Categoria item={seleccionado} />
                {!!seleccionado.estado_operativo &&
                  seleccionado.estado_operativo !== "activo" && (
                    <View
                      style={[
                        s.badge,
                        { backgroundColor: `${infoEstadoOperativo(seleccionado.estado_operativo).color}1F` },
                      ]}
                    >
                      <Text
                        style={[
                          s.badgeText,
                          { color: infoEstadoOperativo(seleccionado.estado_operativo).color },
                        ]}
                      >
                        {infoEstadoOperativo(seleccionado.estado_operativo).label}
                      </Text>
                    </View>
                  )}
                {seleccionado.es_mio && (
                  <View style={[s.badge, { backgroundColor: C.soft }]}>
                    <Text style={s.badgeText}>
                      {seleccionado.visibilidad === "privado"
                        ? "Tuyo · Privado"
                        : "Tuyo"}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </TouchableOpacity>

          <View style={s.actions}>
            <TouchableOpacity
              style={s.primary}
              onPress={() => irADetalle(seleccionado)}
              accessibilityRole="button"
            >
              <Text style={s.primaryText}>Ver detalles</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={s.secondary}
              onPress={() => comoLlegar(seleccionado)}
              accessibilityRole="button"
            >
              <Ionicons name="navigate" size={16} color={C.action} />
              <Text style={s.secondaryText}>Cómo llegar</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        /* PANEL CON LA LISTA */
        <View
          style={[s.sheet, listaAbierta && s.sheetOpen]}
          onLayout={medirPanel}
        >
          <TouchableOpacity
            style={s.sheetHeader}
            onPress={() => setListaAbierta((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={listaAbierta ? "Ocultar lista" : "Ver lista"}
            activeOpacity={0.85}
          >
            <View style={s.handle} />

            <View style={s.sheetTitleRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.sheetTitle}>
                  {cargando
                    ? "Cargando meliponarios…"
                    : `${visibles.length} meliponario${
                        visibles.length === 1 ? "" : "s"
                      }`}
                </Text>

                <View style={s.legend}>
                  {["miel", "visitas", "ambos"].map((cat) => (
                    <View key={cat} style={s.legendItem}>
                      <HexDot color={MARKER_COLORS[cat]} />
                      <Text style={s.legendText}>{CATEGORIAS[cat]}</Text>
                    </View>
                  ))}
                </View>
              </View>

              <View style={s.toggle}>
                <Text style={s.toggleText}>
                  {listaAbierta ? "Mapa" : "Lista"}
                </Text>
                <Ionicons
                  name={listaAbierta ? "chevron-down" : "chevron-up"}
                  size={16}
                  color={C.action}
                />
              </View>
            </View>
          </TouchableOpacity>

          {listaAbierta && (
            <ScrollView
              style={s.list}
              contentContainerStyle={{ paddingBottom: 12 }}
            >
              {!cargando && visibles.length === 0 && (
                <View style={s.empty}>
                  <BeeIcon name="abeja" size={38} color={C.gray} />
                  <Text style={s.emptyText}>
                    No hay meliponarios con estos filtros.
                  </Text>
                  {hayFiltros && (
                    <TouchableOpacity onPress={limpiar}>
                      <Text style={s.link}>Limpiar filtros</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {visibles.map((item) => {
                const cat = getMarkerCategory(item);
                return (
                  <TouchableOpacity
                    key={String(item.id)}
                    style={s.row}
                    onPress={() => elegir(item)}
                  >
                    <View
                      style={[
                        s.rowIcon,
                        { backgroundColor: `${MARKER_COLORS[cat]}22` },
                      ]}
                    >
                      <BeeIcon
                        name="pin"
                        size={22}
                        color={MARKER_COLORS[cat]}
                      />
                    </View>

                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.rowTitle} numberOfLines={1}>
                        {item.nombre ?? "Meliponario"}
                      </Text>
                      <Text style={s.meta} numberOfLines={1}>
                        {lugar(item)} · {CATEGORIAS[cat]}
                        {item.es_mio ? " · Tuyo" : ""}
                      </Text>
                    </View>

                    {item._km !== undefined && (
                      <Text style={s.km}>{textoDistancia(item._km)}</Text>
                    )}

                    <Ionicons name="chevron-forward" size={18} color={C.gray} />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>
      )}
    </View>
  );
}

/* =========================================
   ESTILOS
========================================= */

const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.cream,
  },

  /* Parte superior flotante */
  top: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 16,
    paddingHorizontal: 16,
    height: 52,
    borderRadius: 26,
    backgroundColor: "white",
    boxShadow: SOMBRA,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    color: C.text,
  },
  searchDivider: {
    width: 1,
    height: 22,
    backgroundColor: C.border,
  },
  pillsScroll: {
    flexGrow: 0,
  },
  pills: {
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
  },
  clearPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    backgroundColor: C.soft,
  },
  clearText: {
    color: C.action,
    fontWeight: "800",
    fontSize: 13,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: "#FFF4DC",
    boxShadow: SOMBRA,
  },
  toastText: {
    flex: 1,
    color: "#7A4600",
    fontSize: 13,
    lineHeight: 18,
  },

  /* Botones flotantes */
  fabs: {
    position: "absolute",
    right: 16,
    gap: 10,
  },
  fab: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "white",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: SOMBRA,
  },
  fabActive: {
    backgroundColor: C.action,
  },

  /* Panel y tarjeta inferiores */
  sheet: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: MARGEN_INFERIOR,
    borderRadius: 24,
    backgroundColor: "white",
    boxShadow: "0px 6px 24px rgba(6, 73, 46, 0.22)",
    overflow: "hidden",
  },
  sheetOpen: {
    top: "38%",
  },
  sheetHeader: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 12,
  },
  handle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.border,
    marginBottom: 8,
  },
  sheetTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  sheetTitle: {
    color: C.green,
    fontSize: 17,
    fontWeight: "900",
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 5,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  legendText: {
    color: C.gray,
    fontSize: 11,
    fontWeight: "700",
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  toggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 17,
    backgroundColor: C.soft,
  },
  toggleText: {
    color: C.action,
    fontWeight: "800",
    fontSize: 13,
  },
  list: {
    flex: 1,
    borderTopWidth: 1,
    borderColor: "#F0EDE4",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: "#F3F1EA",
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: {
    color: C.text,
    fontSize: 15,
    fontWeight: "800",
  },
  km: {
    color: C.action,
    fontSize: 12,
    fontWeight: "800",
  },
  empty: {
    alignItems: "center",
    gap: 8,
    padding: 24,
  },
  emptyText: {
    color: C.gray,
    textAlign: "center",
  },
  link: {
    color: C.action,
    fontWeight: "800",
  },

  preview: {
    padding: 14,
  },
  previewClose: {
    position: "absolute",
    top: 10,
    right: 10,
    zIndex: 2,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#F3F1EA",
    alignItems: "center",
    justifyContent: "center",
  },
  previewRow: {
    flexDirection: "row",
    gap: 12,
    paddingRight: 30,
  },
  photo: {
    width: 84,
    height: 84,
    borderRadius: 16,
    backgroundColor: C.soft,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  photoImg: {
    width: "100%",
    height: "100%",
  },
  previewInfo: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  previewTitle: {
    color: C.green,
    fontSize: 17,
    fontWeight: "900",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  meta: {
    flexShrink: 1,
    color: C.gray,
    fontSize: 12,
  },
  badges: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeText: {
    color: C.action,
    fontSize: 11,
    fontWeight: "800",
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  primary: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: C.action,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: {
    color: "white",
    fontWeight: "900",
    fontSize: 14,
  },
  secondary: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    flexDirection: "row",
    gap: 6,
    backgroundColor: C.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryText: {
    color: C.action,
    fontWeight: "900",
    fontSize: 14,
  },
});
