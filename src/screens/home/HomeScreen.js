import React, {
  useCallback,
  useMemo,
  useState,
} from "react";

import {
  ActivityIndicator,
  Dimensions,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import {
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import {
  useFocusEffect,
} from "@react-navigation/native";

import {
  Ionicons,
} from "@expo/vector-icons";

import { useAuth } from "../../context/AuthContext";
import { contarNoLeidasRequest } from "../../services/notificacionesApi";
import KaabMapMap from "../../components/Mapa";
import FilterSelect from "../../components/FilterSelect";
import BeeIcon, { HexDot } from "../../components/BeeIcons";
import useFiltrosMeliponarios from "../../hooks/useFiltrosMeliponarios";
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

const C = {
  green: "#06492E",
  action: "#075A3D",
  cream: "#FCFAF2",
  border: "#E6E1D5",
  gray: "#747A76",
  text: "#15261F",
};

// Ancho de las tarjetas del carrusel de destacados.
const CARD_W = Math.min(
  300,
  Math.round(Dimensions.get("window").width * 0.72)
);

const CATEGORIAS = {
  miel: "Miel",
  visitas: "Visitas",
  ambos: "Miel y visitas",
  otro: "Sin categoría",
};

// Accesos rápidos: aplican el filtro de oferta.
const ACCESOS = [
  { oferta: "miel", label: "Miel", icon: "gota", color: "#C98F00" },
  { oferta: "visitas", label: "Visitas", icon: "visita", color: "#159447" },
  { oferta: "ambos", label: "Ambos", icon: "panal", color: "#2878D9" },
];

function lugar(item) {
  return (
    [item.localidad, item.municipio].filter(Boolean).join(", ") || "Yucatán"
  );
}

function numero(v) {
  if (
    v === null ||
    v === undefined ||
    v === ""
  ) {
    return null;
  }

  const n = Number(v);

  return Number.isFinite(n)
    ? n
    : null;
}

export default function HomeScreen({
  navigation,
}) {
  const { perfil } = useAuth();
  const insets = useSafeAreaInsets();

  const [registros, setRegistros] =
    useState([]);

  // Contador de notificaciones sin leer para la campanita.
  const [noLeidas, setNoLeidas] =
    useState(0);

  useFocusEffect(
    useCallback(() => {
      let activo = true;

      contarNoLeidasRequest().then((n) => {
        if (activo) setNoLeidas(n);
      });

      return () => {
        activo = false;
      };
    }, [])
  );

  const [portadas, setPortadas] =
    useState({});

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [revision, setRevision] =
    useState(0);

  /* =========================================
     CARGAR MELIPONARIOS PÚBLICOS
  ========================================= */

  useFocusEffect(
    useCallback(() => {
      let activo = true;

      async function cargar() {
        setLoading(true);
        setError("");

        try {
          // Inicio muestra los meliponarios publicados
          // y, con sesión, también los propios ya
          // aprobados (no borradores ni pendientes).
          const data =
            await getMeliponariosMapaRequest();

          const lista = (
            Array.isArray(data) ? data : []
          ).filter((item) =>
            !item.es_mio ||
            item.solicitud_estado === "aprobada"
          ).map((item) => ({
            ...item,

            latitude: numero(
              item.latitude ?? item.latitud
            ),

            longitude: numero(
              item.longitude ?? item.longitud
            ),
          }));

          if (!activo) return;

          setRegistros(lista);

          /* PORTADAS DE SUPABASE */

          const resultados =
            await Promise.all(
              lista.map(async (item) => {
                try {
                  const fotos =
                    await obtenerImagenesRemotas(
                      item.id
                    );

                  return [
                    String(item.id),
                    fotos?.[0]?.uri ?? null,
                  ];
                } catch (e) {
                  console.warn(
                    "INICIO: foto remota",
                    item.id,
                    e?.message
                  );

                  return [
                    String(item.id),
                    null,
                  ];
                }
              })
            );

          if (activo) {
            setPortadas(
              Object.fromEntries(
                resultados
              )
            );
          }
        } catch (e) {
          if (activo) {
            setError(
              e?.message ??
              "No se pudieron consultar los meliponarios públicos."
            );

            setRegistros([]);
            setPortadas({});
          }
        } finally {
          if (activo) {
            setLoading(false);
          }
        }
      }

      cargar();

      return () => {
        activo = false;
      };
    }, [revision])
  );

  /* =========================================
     FILTROS (compartidos con el mapa)
  ========================================= */

  const {
    buscar: search,
    setBuscar: setSearch,
    filtros,
    coincide,
    hayFiltros,
    limpiar,
  } = useFiltrosMeliponarios(registros);

  const visibles = useMemo(
    () => registros.filter(coincide),
    [registros, coincide]
  );

  const marcadores = useMemo(
    () =>
      visibles.filter(
        (i) =>
          i.latitude !== null &&
          i.longitude !== null
      ),
    [visibles]
  );

  /* =========================================
     NAVEGACIÓN
  ========================================= */

  const verDetalle = (item) => {
    navigation.navigate(
      "MeliponarioDetail",
      {
        id: item.id,
        meliponarioId: item.id,
        meliponario: item,
      }
    );
  };

  const abrirMapa = () => {
    navigation.getParent()?.navigate(
      "Mapa",
      {
        screen: "MapScreen",
      }
    );
  };

  /* =========================================
     DATOS PARA LA PANTALLA
  ========================================= */

  const nombre = String(perfil?.nombre ?? "").trim().split(/\s+/)[0];

  const filtroOferta = filtros.find((f) => f.key === "oferta");

  const resumen = useMemo(
    () => ({
      total: registros.length,
      municipios: new Set(
        registros.map((i) => String(i.municipio ?? "").trim()).filter(Boolean)
      ).size,
      conMiel: registros.filter((i) =>
        ["miel", "ambos"].includes(getMarkerCategory(i))
      ).length,
    }),
    [registros]
  );

  // Destacados: primero los que tienen foto.
  const destacados = useMemo(
    () =>
      [...visibles]
        .sort(
          (a, b) =>
            Number(Boolean(portadas[String(b.id)])) -
            Number(Boolean(portadas[String(a.id)]))
        )
        .slice(0, 6),
    [visibles, portadas]
  );

  /* =========================================
     PANTALLA
  ========================================= */

  return (
    <View style={s.screen}>
      <ScrollView
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* CABECERA VERDE */}

        <View style={[s.hero, { paddingTop: insets.top + 12 }]}>
          <View style={s.heroTop}>
            <View style={s.brand}>
              <View style={s.brandLogo}>
                <Image
                  source={require("../../../assets/kaabmap-logo.png")}
                  style={s.brandImg}
                  resizeMode="contain"
                />
              </View>
              <Text style={s.brandText}>KaabMap</Text>
            </View>

            <TouchableOpacity
              onPress={() => navigation.navigate("Notifications")}
              accessibilityLabel={
                noLeidas
                  ? `Notificaciones, ${noLeidas} sin leer`
                  : "Notificaciones"
              }
              style={s.bell}
            >
              <Ionicons
                name={noLeidas ? "notifications" : "notifications-outline"}
                color="white"
                size={22}
              />

              {noLeidas > 0 && (
                <View style={s.bellBadge}>
                  <Text style={s.bellBadgeText}>
                    {noLeidas > 9 ? "9+" : noLeidas}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          <Text style={s.hello}>
            {nombre ? `Hola, ${nombre} 👋` : "¡Hola! 👋"}
          </Text>

          <Text style={s.title}>
            Descubre los meliponarios de Yucatán
          </Text>

          {/* BÚSQUEDA (DENTRO DEL MARCO VERDE) */}

          <View style={s.search}>
            <Ionicons name="search-outline" color={C.green} size={21} />

            <TextInput
              style={s.input}
              placeholder="Buscar por nombre, lugar o especie"
              placeholderTextColor={C.gray}
              value={search}
              onChangeText={setSearch}
              returnKeyType="search"
            />

            {!!search && (
              <TouchableOpacity
                onPress={() => setSearch("")}
                accessibilityLabel="Borrar búsqueda"
                hitSlop={8}
              >
                <Ionicons name="close-circle" size={20} color={C.gray} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* FILTROS */}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.pills}
          style={s.pillsScroll}
        >
          {filtros.map(({ key, ...filtro }) => (
            <FilterSelect key={key} variant="pill" {...filtro} />
          ))}

          {hayFiltros && (
            <TouchableOpacity
              onPress={limpiar}
              style={s.clearPill}
              accessibilityRole="button"
              accessibilityLabel="Limpiar filtros"
            >
              <Ionicons name="close" size={15} color={C.action} />
              <Text style={s.link}>Limpiar</Text>
            </TouchableOpacity>
          )}
        </ScrollView>

        {/* ACCESOS RÁPIDOS POR CATEGORÍA */}

        <View style={s.quick}>
          {ACCESOS.map((a) => {
            const activo = filtroOferta?.value === a.oferta;
            return (
              <TouchableOpacity
                key={a.oferta}
                style={s.quickItem}
                onPress={() =>
                  filtroOferta?.onChange(activo ? "todos" : a.oferta)
                }
                accessibilityRole="button"
                accessibilityState={{ selected: activo }}
              >
                <View
                  style={[
                    s.quickIcon,
                    { backgroundColor: `${a.color}1F` },
                    activo && { backgroundColor: a.color },
                  ]}
                >
                  <BeeIcon
                    name={a.icon}
                    size={30}
                    color={activo ? "white" : a.color}
                  />
                </View>
                <Text
                  style={[s.quickText, activo && s.quickTextActive]}
                  numberOfLines={1}
                >
                  {a.label}
                </Text>
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity
            style={s.quickItem}
            onPress={abrirMapa}
            accessibilityRole="button"
          >
            <View style={[s.quickIcon, { backgroundColor: "#06492E1F" }]}>
              <BeeIcon name="pin" size={30} color={C.green} />
            </View>
            <Text style={s.quickText} numberOfLines={1}>
              Mapa
            </Text>
          </TouchableOpacity>
        </View>

        {/* CIFRAS */}

        <View style={s.stats}>
          {[
            ["Meliponarios", resumen.total, "jobon"],
            ["Municipios", resumen.municipios, "panal"],
            ["Venden miel", resumen.conMiel, "frasco"],
          ].map(([texto, valor, icono]) => (
            <View key={texto} style={s.stat}>
              <BeeIcon name={icono} size={22} color={C.action} />
              <Text style={s.statValue}>{loading ? "–" : valor}</Text>
              <Text style={s.statLabel}>{texto}</Text>
            </View>
          ))}
        </View>

        {/* MAPA */}

        <View style={s.sectionRow}>
          <Text style={s.section}>Explora en el mapa</Text>
          <TouchableOpacity onPress={abrirMapa} style={s.seeAll}>
            <Text style={s.link}>Ver mapa</Text>
            <Ionicons name="arrow-forward" size={14} color={C.action} />
          </TouchableOpacity>
        </View>

        <View style={s.mapCard}>
          <KaabMapMap
            mode="explorar"
            markers={marcadores}
            onMarkerPress={verDetalle}
            controls={false}
            scrollZoom={false}
          />

          <TouchableOpacity
            style={s.mapButton}
            onPress={abrirMapa}
            accessibilityRole="button"
          >
            <Ionicons name="expand" size={16} color="white" />
            <Text style={s.mapButtonText}>Abrir mapa</Text>
          </TouchableOpacity>
        </View>

        {/* AVISOS */}

        {loading && (
          <ActivityIndicator
            size="large"
            color={C.green}
            style={{ marginTop: 24 }}
          />
        )}

        {!!error && (
          <View style={s.error}>
            <Ionicons name="alert-circle-outline" size={18} color="#A33232" />
            <Text style={s.errorText}>{error}</Text>
          </View>
        )}

        {!loading && !error && visibles.length === 0 && (
          <View style={s.empty}>
            <BeeIcon name="abeja" size={40} color={C.gray} />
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

        {/* DESTACADOS (CARRUSEL) */}

        {!loading && !hayFiltros && destacados.length > 0 && (
          <>
            <View style={s.sectionRow}>
              <Text style={s.section}>Destacados</Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.carousel}
              style={s.carouselScroll}
              snapToInterval={CARD_W + 12}
              decelerationRate="fast"
            >
              {destacados.map((item) => {
                const foto = portadas[String(item.id)];
                const cat = getMarkerCategory(item);
                return (
                  <TouchableOpacity
                    key={String(item.id)}
                    style={s.feature}
                    onPress={() => verDetalle(item)}
                    activeOpacity={0.9}
                  >
                    {foto ? (
                      <Image source={{ uri: foto }} style={s.featureImg} />
                    ) : (
                      <View style={[s.featureImg, s.placeholder]}>
                        <BeeIcon name="jobon" color={C.action} size={56} />
                      </View>
                    )}

                    <View style={s.featureShade} />

                    <View style={[s.chip, s.featureChip]}>
                      <HexDot color={MARKER_COLORS[cat]} />
                      <Text style={s.chipText}>{CATEGORIAS[cat]}</Text>
                    </View>

                    <View style={s.featureInfo}>
                      <Text style={s.featureTitle} numberOfLines={1}>
                        {item.nombre ?? "Meliponario"}
                      </Text>
                      <View style={s.metaRow}>
                        <Ionicons name="location" size={13} color="#FFFFFFCC" />
                        <Text style={s.featureMeta} numberOfLines={1}>
                          {lugar(item)}
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </>
        )}

        {/* LISTADO */}

        {!loading && visibles.length > 0 && (
          <>
            <View style={s.sectionRow}>
              <Text style={s.section}>
                {hayFiltros ? "Resultados" : "Todos los meliponarios"}
                <Text style={s.sectionCount}>  {visibles.length}</Text>
              </Text>

              <TouchableOpacity
                onPress={() => setRevision((v) => v + 1)}
                accessibilityLabel="Actualizar"
                hitSlop={8}
              >
                <Ionicons name="refresh" size={20} color={C.action} />
              </TouchableOpacity>
            </View>

            {visibles.map((item) => {
              const foto = portadas[String(item.id)];
              const cat = getMarkerCategory(item);
              return (
                <TouchableOpacity
                  key={String(item.id)}
                  style={s.card}
                  onPress={() => verDetalle(item)}
                  activeOpacity={0.85}
                >
                  {foto ? (
                    <Image source={{ uri: foto }} style={s.thumb} />
                  ) : (
                    <View style={[s.thumb, s.placeholder]}>
                      <BeeIcon name="jobon" color={C.action} size={36} />
                    </View>
                  )}

                  <View style={s.cardBody}>
                    <Text style={s.cardTitle} numberOfLines={1}>
                      {item.nombre ?? "Meliponario"}
                    </Text>

                    <View style={s.metaRow}>
                      <Ionicons name="location-outline" size={13} color={C.gray} />
                      <Text style={s.meta} numberOfLines={1}>
                        {lugar(item)}
                      </Text>
                    </View>

                    <View style={s.cardChips}>
                      <View
                        style={[
                          s.chip,
                          { backgroundColor: `${MARKER_COLORS[cat]}1F` },
                        ]}
                      >
                        <HexDot color={MARKER_COLORS[cat]} />
                        <Text style={s.chipText}>{CATEGORIAS[cat]}</Text>
                      </View>

                      {item.es_mio && (
                        <View style={[s.chip, { backgroundColor: "#E7F0E8" }]}>
                          <Text style={s.chipText}>Tuyo</Text>
                        </View>
                      )}
                    </View>
                  </View>

                  <View style={s.arrow}>
                    <Ionicons name="chevron-forward" size={18} color={C.action} />
                  </View>
                </TouchableOpacity>
              );
            })}
          </>
        )}
      </ScrollView>
    </View>
  );
}

/* =========================================
   ESTILOS
========================================= */

const SOMBRA = "0px 4px 14px rgba(6, 73, 46, 0.12)";

const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.cream,
  },

  content: {
    paddingBottom: 110,
  },

  /* Cabecera */
  hero: {
    backgroundColor: C.green,
    paddingHorizontal: 20,
    paddingBottom: 22,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  brandLogo: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "white",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  brandImg: {
    width: 30,
    height: 30,
  },
  brandText: {
    color: "white",
    fontSize: 18,
    fontWeight: "900",
  },
  bell: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#FFFFFF22",
    alignItems: "center",
    justifyContent: "center",
  },
  bellBadge: {
    position: "absolute",
    top: 3,
    right: 1,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: "#E5484D",
    borderWidth: 2,
    borderColor: C.green,
    alignItems: "center",
    justifyContent: "center",
  },
  bellBadgeText: {
    color: "white",
    fontSize: 10,
    fontWeight: "900",
  },
  hello: {
    color: "#D8E9DD",
    fontSize: 15,
    fontWeight: "700",
    marginTop: 22,
  },
  title: {
    color: "white",
    fontSize: 27,
    lineHeight: 33,
    fontWeight: "900",
    marginTop: 4,
  },

  /* Búsqueda */
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 18,
    height: 52,
    paddingHorizontal: 18,
    borderRadius: 26,
    backgroundColor: "white",
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    color: C.text,
  },

  /* Filtros */
  pillsScroll: {
    flexGrow: 0,
  },
  pills: {
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 6,
  },
  clearPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    backgroundColor: "#E7F0E8",
  },

  /* Accesos rápidos */
  quick: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    marginTop: 14,
  },
  quickItem: {
    alignItems: "center",
    gap: 6,
    width: "23%",
  },
  quickIcon: {
    width: 60,
    height: 60,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  quickText: {
    color: C.text,
    fontSize: 12,
    fontWeight: "700",
  },
  quickTextActive: {
    color: C.action,
    fontWeight: "900",
  },

  /* Cifras */
  stats: {
    flexDirection: "row",
    gap: 10,
    marginHorizontal: 20,
    marginTop: 20,
  },
  stat: {
    flex: 1,
    backgroundColor: "white",
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 2,
    boxShadow: SOMBRA,
  },
  statValue: {
    color: C.green,
    fontSize: 22,
    fontWeight: "900",
    marginTop: 4,
  },
  statLabel: {
    color: C.gray,
    fontSize: 11,
    fontWeight: "700",
  },

  /* Secciones */
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    marginTop: 26,
    marginBottom: 12,
  },
  section: {
    color: C.green,
    fontSize: 20,
    fontWeight: "900",
    flex: 1,
  },
  sectionCount: {
    color: C.gray,
    fontSize: 15,
    fontWeight: "800",
  },
  seeAll: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  link: {
    color: C.action,
    fontWeight: "800",
    fontSize: 13,
  },

  /* Mapa */
  mapCard: {
    height: 210,
    marginHorizontal: 20,
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: "#E7F0E8",
    boxShadow: SOMBRA,
  },
  mapButton: {
    position: "absolute",
    right: 12,
    top: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.green,
    boxShadow: SOMBRA,
  },
  mapButtonText: {
    color: "white",
    fontWeight: "800",
    fontSize: 13,
  },

  /* Avisos */
  error: {
    flexDirection: "row",
    gap: 8,
    margin: 20,
    padding: 14,
    borderRadius: 16,
    backgroundColor: "#FFF0F0",
  },
  errorText: {
    flex: 1,
    color: "#A33232",
    lineHeight: 19,
  },
  empty: {
    alignItems: "center",
    gap: 8,
    padding: 30,
  },
  emptyText: {
    color: C.gray,
    textAlign: "center",
  },

  /* Destacados */
  carouselScroll: {
    flexGrow: 0,
  },
  carousel: {
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 6,
  },
  feature: {
    width: CARD_W,
    height: 200,
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: "#E7F0E8",
    boxShadow: SOMBRA,
  },
  featureImg: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%",
  },
  featureShade: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 90,
    backgroundColor: "rgba(4, 40, 25, 0.55)",
  },
  featureChip: {
    position: "absolute",
    top: 12,
    left: 12,
    backgroundColor: "white",
  },
  featureInfo: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 14,
    gap: 3,
  },
  featureTitle: {
    color: "white",
    fontSize: 18,
    fontWeight: "900",
  },
  featureMeta: {
    flexShrink: 1,
    color: "#FFFFFFDD",
    fontSize: 12,
  },

  /* Lista */
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 20,
    marginBottom: 12,
    padding: 10,
    borderRadius: 22,
    backgroundColor: "white",
    boxShadow: SOMBRA,
  },
  thumb: {
    width: 78,
    height: 78,
    borderRadius: 16,
  },
  placeholder: {
    backgroundColor: "#E7F0E8",
    alignItems: "center",
    justifyContent: "center",
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  cardTitle: {
    color: C.text,
    fontSize: 16,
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
  cardChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 2,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  chipText: {
    color: C.text,
    fontSize: 11,
    fontWeight: "800",
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  arrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#E7F0E8",
    alignItems: "center",
    justifyContent: "center",
  },
});
