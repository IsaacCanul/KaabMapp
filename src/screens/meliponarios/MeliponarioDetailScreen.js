import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  ScrollView,
  Share,
  Text,
  TouchableOpacity,
  View,
  Platform,
} from "react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";
import PhotoViewer from "../../components/PhotoViewer";
import ContactarSheet from "../../components/ContactarSheet";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import BeeIcon from "../../components/BeeIcons";
import AudioEspecie from "../../components/AudioEspecie";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import { useAuth } from "../../context/AuthContext";
import {
  getMeliponarioByIdRequest,
} from "../../services/meliponariosApi";
import {
  DISPONIBILIDAD_PRODUCTO,
  getDetalleMeliponarioPublicoRequest,
  listarEspeciesPublicasRequest,
  listarProductosMeliponarioRequest,
} from "../../services/meliponariosPublicosApi";
import { infoEstadoOperativo } from "../../services/meliponarioClienteApi";
import {
  obtenerImagenesRemotas,
} from "../../services/meliponarioRemotePhotos";
import {
  styles,
} from "./MeliponarioDetailScreen.styles";

const GREEN = "#06492E";

function aviso(titulo, mensaje) {
  if (Platform.OS === "web") {
    globalThis.alert?.(`${titulo}\n\n${mensaje}`);
  } else {
    Alert.alert(titulo, mensaje);
  }
}

function getStatus(item) {
  const value =
    item?.solicitud_estado ??
    item?.solicitud?.estado ??
    (item?.estado_operativo === "desactivado"
      ? "desactivado"
      : item?.visibilidad === "publico"
        ? "publicada"
        : null);

  const statuses = {
    borrador: ["Borrador", "#655F50", "#F0EBDF"],
    enviada: ["Enviado", "#9B6500", "#FFF0CE"],
    en_revision: ["En revisión", "#26659A", "#E8F1FC"],
    correccion: ["Corrección solicitada", "#A56003", "#FFF1D8"],
    aprobada: ["Aprobado", "#FFFFFF", "#075A3D"],
    rechazada: ["Rechazado", "#A33232", "#FDEAEA"],
    desactivado: ["Desactivado", "#666666", "#EDEDED"],
    publicada: ["Publicado", "#FFFFFF", "#075A3D"],
  };

  const [label, color, background] =
    statuses[value] ??
    (value === null
      ? ["Borrador", "#655F50", "#F0EBDF"]
      : ["Sin verificar", "#9B6500", "#FFF0CE"]);

  return { label, color, background };
}

function getLocation(item) {
  const places = [
    item?.localidad,
    item?.municipio,
    "Yucatán",
  ]
    .filter(Boolean)
    .map((x) => String(x).trim());

  return places
    .filter(
      (value, index) =>
        places.findIndex(
          (other) =>
            other.toLowerCase() === value.toLowerCase()
        ) === index
    )
    .join(", ");
}

function SpeciesCard({ item }) {
  return (
    <View style={styles.speciesCard}>
      <View style={[styles.speciesIcon, { overflow: "hidden" }]}>
        {item.imagen ? (
          <Image
            source={{ uri: item.imagen }}
            style={{ width: "100%", height: "100%" }}
            resizeMode="cover"
            accessibilityLabel={`Fotografía de ${item.nombre ?? "la especie"}`}
          />
        ) : (
          <BeeIcon
            name="abeja"
            size={32}
            color={GREEN}
          />
        )}
      </View>

      <View style={styles.speciesMain}>
       <View style={styles.speciesHeader}>
        <View style={styles.speciesTitle}>
        <Text
          style={styles.speciesName}
          numberOfLines={2}
        >
          {item.nombre ??
            item.nombre_comun ??
            "Especie"}
        </Text>

        {!!(
          item.nombreCientifico ??
          item.nombre_cientifico
        ) && (
          <Text style={styles.scientific}>
            {item.nombreCientifico ??
              item.nombre_cientifico}
          </Text>
        )}
        </View>

        {/* Audio descriptivo de la especie, si el administrador lo subió. */}
        <AudioEspecie
          uri={item.audio}
          nombre={item.nombre ?? item.nombre_comun}
        />
       </View>

        <View style={styles.countsRow}>
          <View style={styles.countBox}>
            <BeeIcon
              name="caja"
              size={20}
              color={GREEN}
            />

            <View style={styles.countTextWrap}>
              <Text style={styles.countLabel}>
                Cajas tecnificadas
              </Text>

              <Text style={styles.countValue}>
                {Number(
                  item.cajasTecnificadas ??
                  item.cantidad_cajas ??
                  0
                )}
              </Text>
            </View>
          </View>

          <View style={styles.countBox}>
            <BeeIcon
              name="jobon"
              size={20}
              color="#AC7910"
            />

            <View style={styles.countTextWrap}>
              <Text style={styles.countLabel}>
                Hobones
              </Text>

              <Text style={styles.countValue}>
                {Number(
                  item.jobones ??
                  item.cantidad_jobones ??
                  0
                )}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

export default function MeliponarioDetailScreen({
  route,
  navigation,
}) {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  const initial = route?.params?.meliponario ?? null;

  const id =
    route?.params?.id ??
    route?.params?.meliponarioId ??
    initial?.id ??
    null;

  // No renderizar detalles de una ruta anterior como visitante:
  // la ficha pública debe venir de la consulta autorizada del servidor.
  const [record, setRecord] = useState(user?.id ? initial : null);
  const [photos, setPhotos] = useState([]);
  const [photoCaptions, setPhotoCaptions] = useState([]);
  const [productos, setProductos] = useState([]);
  const [especiesPublicas, setEspeciesPublicas] = useState([]);
  const [errorProductos, setErrorProductos] = useState("");
  const [loading, setLoading] = useState(!initial || !user?.id);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [favorite, setFavorite] = useState(false);
  const [index, setIndex] = useState(0);
  const [galleryWidth, setGalleryWidth] = useState(0);

  // Carrusel: avanza solo; se pausa mientras se desliza a mano,
  // con la foto ampliada o si el usuario pidió reducir movimiento.
  const [viewerOpen, setViewerOpen] = useState(false);
  const [contactoAbierto, setContactoAbierto] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  const galleryRef = useRef(null);

  const favoriteKey =
    user?.id && id
      ? `@kaabmap:favorite:${user.id}:${id}`
      : null;

  useEffect(() => {
    setRecord(user?.id ? initial : null);
    setPhotos([]);
    setPhotoCaptions([]);
    setProductos([]);
    setEspeciesPublicas([]);
    setErrorProductos("");
    setIndex(0);
    setError("");
    setLoading(!initial || !user?.id);
  }, [id, user?.id]);

  const regresar = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }

    const names =
      navigation.getState?.()?.routeNames ?? [];

    if (names.includes("MyMeliponarios")) {
      navigation.navigate("MyMeliponarios");
    }
  };

  useFocusEffect(
    useCallback(() => {
      let active = true;

      async function load() {
        if (!id) {
          setLoading(false);
          setError("No se recibió el ID del meliponario.");
          return;
        }

        setRefreshing(true);
        setError("");

        // Visitantes: detalle público, nunca una consulta de titular.
        // Usuarios con sesión: priorizar su detalle privado y, si no
        // tienen acceso, consultar la versión pública autorizada.
        const cargarDetalle = async () => {
          if (user?.id) {
            try {
              const propio = await getMeliponarioByIdRequest(id);
              if (propio) return propio;
            } catch (e) {
              console.warn("DETALLE PRIVADO:", e?.message);
            }
          }
          // Todo lo que entrega la lista pública ya está publicado.
          const publico = await getDetalleMeliponarioPublicoRequest(id);
          return publico ? { visibilidad: "publico", ...publico } : publico;
        };

        const results = await Promise.allSettled([
          cargarDetalle(),
          // Fotos: listar_imagenes_meliponario también responde a
          // visitantes para los meliponarios publicados.
          // Productos: se administran por cuenta.
          obtenerImagenesRemotas(id),
          // Productos del catálogo (dueño o meliponario publicado).
          listarProductosMeliponarioRequest(id),
          favoriteKey
            ? AsyncStorage.getItem(favoriteKey)
            : Promise.resolve(null),
          // Especies de la ficha técnica aprobada (solo publicados).
          listarEspeciesPublicasRequest(id),
        ]);

        if (!active) return;

        if (results[0].status === "fulfilled") {
          const data = results[0].value;

          if (data) {
            setRecord((previous) => {
              const datosPreviosPropios = Boolean(user?.id && (
                previous?.responsable_principal_id === user.id ||
                initial?.responsable_principal_id === user.id
              ));
              const respaldo = datosPreviosPropios ? (previous ?? initial ?? {}) : {};
              return {
                ...respaldo,
                ...data,
                latitude: data.latitude ?? data.latitud ?? respaldo.latitude ?? null,
                longitude: data.longitude ?? data.longitud ?? respaldo.longitude ?? null,
                localidad: data.localidad || respaldo.localidad || "",
                municipio: data.municipio || respaldo.municipio || "",
              };
            });
          } else if (!initial || !user?.id) {
            setRecord(null);
            setError(
              "El meliponario no existe o no tienes permiso para consultarlo."
            );
          }
        } else {
          setError(
            results[0].reason?.message ??
            "No se pudo cargar la información."
          );
        }

        if (results[1].status === "fulfilled") {
          const items = Array.isArray(
            results[1].value
          )
            ? results[1].value
            : [];

          const conUri = items.filter((foto) => foto?.uri);

          setPhotos(conUri.map((foto) => foto.uri));

          // Descripción opcional de cada foto (misma posición).
          setPhotoCaptions(
            conUri.map((foto) => String(foto.descripcion ?? "").trim())
          );

          setIndex(0);

          galleryRef.current?.scrollTo({
            x: 0,
            animated: false,
          });
        } else {
          console.warn(
            "ERROR FOTOS REMOTAS:",
            results[1].reason
          );

          setPhotos([]);
          setPhotoCaptions([]);
        }

        if (results[2].status === "fulfilled") {
          const lista = Array.isArray(results[2].value) ? results[2].value : [];
          setProductos(lista);
          setErrorProductos("");
        } else {
          setProductos([]);
          setErrorProductos(results[2].reason?.message ?? "No se pudieron cargar los productos.");
        }

        if (!active) return;
        if (results[3].status === "fulfilled") {
          setFavorite(results[3].value === "1");
        }

        if (results[4].status === "fulfilled") {
          setEspeciesPublicas(results[4].value ?? []);
        }

        setLoading(false);
        setRefreshing(false);
      }

      load();

      return () => {
        active = false;
      };
    }, [id, favoriteKey, user?.id])
  );

  const onGalleryScroll = (event) => {
    if (galleryWidth <= 0 || photos.length === 0) {
      return;
    }

    const offset = Number(
      event?.nativeEvent?.contentOffset?.x ?? 0
    );

    if (!Number.isFinite(offset)) return;

    setIndex(
      Math.max(
        0,
        Math.min(
          photos.length - 1,
          Math.round(offset / galleryWidth)
        )
      )
    );
  };

  const goToPhoto = (photoIndex) => {
    if (
      photoIndex < 0 ||
      photoIndex >= photos.length
    ) {
      return;
    }

    setIndex(photoIndex);

    if (galleryWidth > 0) {
      galleryRef.current?.scrollTo({
        x: photoIndex * galleryWidth,
        animated: true,
      });
    }
  };

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => setReduceMotion(Boolean(v)))
      .catch(() => {});
  }, []);

  // Avance automático cada 4 s. Se reinicia en cada cambio de foto,
  // así un deslizamiento manual también reinicia la cuenta.
  useEffect(() => {
    if (
      photos.length < 2 ||
      galleryWidth <= 0 ||
      viewerOpen ||
      dragging ||
      reduceMotion
    ) {
      return;
    }

    const t = setTimeout(() => {
      goToPhoto((index + 1) % photos.length);
    }, 4000);

    return () => clearTimeout(t);
  }, [index, photos.length, galleryWidth, viewerOpen, dragging, reduceMotion]);

  const status = useMemo(
    () => getStatus(record),
    [record]
  );

  const especies =
    Array.isArray(record?.especies) && record.especies.length
      ? record.especies
      : especiesPublicas;

  const location = getLocation(record);

  const responsable =
    [record?.responsable?.nombre, record?.responsable?.apellidos]
      .filter(Boolean)
      .join(" ") || record?.nombre_contacto || "";

  // Solo el teléfono de contacto público (10 dígitos) que el dueño
  // registró para el mapa; nunca el teléfono privado de su perfil.
  const phone = String(
    record?.telefono_contacto ?? record?.telefono_contacto_publico ?? ""
  ).replace(/[^\d+]/g, "");

  const estadoOperativo = record?.estado_operativo
    ? infoEstadoOperativo(record.estado_operativo)
    : null;

  const isOwner = Boolean(
    user?.id &&
    user.id === record?.responsable_principal_id
  );

  const latitude = Number(
    record?.latitude ?? record?.latitud
  );

  const longitude = Number(
    record?.longitude ?? record?.longitud
  );

  const hasCoords =
    (
      record?.latitude ??
      record?.latitud
    ) != null &&
    (
      record?.longitude ??
      record?.longitud
    ) != null &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  // Los meliponarios publicados exponen su ubicación en el mapa público.
  const mayShowExact = isOwner || record?.visibilidad === "publico";

  const onShare = async () => {
    try {
      await Share.share({
        message:
          `${record?.nombre || "Meliponario"} — ${location}`,
      });
    } catch (err) {
      console.warn("ERROR COMPARTIR:", err?.message);
    }
  };

  const onFavorite = async () => {
    if (!favoriteKey) {
      aviso(
        "Inicia sesión",
        "Debes iniciar sesión para guardar favoritos."
      );
      return;
    }

    const next = !favorite;

    try {
      await AsyncStorage.setItem(
        favoriteKey,
        next ? "1" : "0"
      );

      setFavorite(next);
    } catch {
      aviso(
        "Error",
        "No se pudo guardar el favorito."
      );
    }
  };

  const onDirections = async () => {
    if (!hasCoords || !mayShowExact) {
      aviso(
        "Ubicación no disponible",
        "La ubicación exacta no está disponible para esta cuenta."
      );
      return;
    }

    try {
      await Linking.openURL(
        `https://www.google.com/maps/dir/?api=1&destination=${latitude}%2C${longitude}`
      );
    } catch {
      aviso(
        "Error",
        "No se pudieron abrir las indicaciones."
      );
    }
  };

  const onContact = async () => {
    if (!phone) {
      aviso(
        "Contacto no disponible",
        "No existe un teléfono de contacto registrado."
      );
      return;
    }

    // La persona elige: llamada o WhatsApp.
    setContactoAbierto(true);
  };

  if (loading && !record) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator
          color={GREEN}
          size="large"
        />

        <Text style={styles.muted}>
          Cargando meliponario...
        </Text>
      </SafeAreaView>
    );
  }

  if (!record) {
    return (
      <SafeAreaView style={styles.center}>
        <Ionicons
          name="alert-circle-outline"
          size={58}
          color="#747A76"
        />

        <Text style={styles.errorTitle}>
          Meliponario no encontrado
        </Text>

        <Text style={styles.muted}>
          {error}
        </Text>

        <TouchableOpacity
          style={styles.backAction}
          onPress={regresar}
        >
          <Text style={styles.backActionText}>
            Regresar
          </Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={styles.screen}
      edges={[]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View
          style={styles.gallery}
          onLayout={(event) => {
            setGalleryWidth(
              event.nativeEvent.layout.width
            );
          }}
        >
          {photos.length > 0 ? (
            <ScrollView
              ref={galleryRef}
              style={styles.galleryScroll}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={16}
              onScroll={onGalleryScroll}
              onScrollBeginDrag={() => setDragging(true)}
              onScrollEndDrag={() => setDragging(false)}
              onMomentumScrollEnd={onGalleryScroll}
            >
              {photos.map((uri, photoIndex) => (
                <TouchableOpacity
                  key={`${photoIndex}-${uri}`}
                  activeOpacity={0.9}
                  onPress={() => {
                    setIndex(photoIndex);
                    setViewerOpen(true);
                  }}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={`Ampliar fotografía ${photoIndex + 1} de ${photos.length}`}
                >
                  <Image
                    source={{ uri }}
                    style={[
                      styles.galleryImage,
                      { width: galleryWidth || 1 },
                    ]}
                    resizeMode="cover"
                  />
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : (
            <View style={styles.noPhoto}>
              <BeeIcon
                name="jobon"
                size={80}
                color={GREEN}
              />

              <Text style={styles.noPhotoBrand}>
                KaabMap
              </Text>

              <Text style={styles.noPhotoCaption}>
                Sin fotografías registradas
              </Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.roundIcon, styles.backIcon, { top: insets.top + 10 }]}
            onPress={regresar}
            accessibilityLabel="Regresar"
          >
            <Ionicons
              name="arrow-back"
              size={22}
              color={GREEN}
            />
          </TouchableOpacity>

          {!!photoCaptions[index] && (
            <View style={styles.photoCaption} pointerEvents="none">
              <Text style={styles.photoCaptionText} numberOfLines={2}>
                {photoCaptions[index]}
              </Text>
            </View>
          )}

          {photos.length > 1 && (
            <View style={styles.dots}>
              <View style={styles.dotsPill}>
              {photos.map((_, i) => (
                <TouchableOpacity
                  key={i}
                  style={styles.dotTouch}
                  onPress={() => goToPhoto(i)}
                >
                  <View
                    style={[
                      styles.dot,
                      index === i && styles.dotActive,
                    ]}
                  />
                </TouchableOpacity>
              ))}
              </View>
            </View>
          )}
        </View>

        <View style={styles.body}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>
              {record.nombre}
            </Text>

            {refreshing && (
              <ActivityIndicator
                size="small"
                color={GREEN}
              />
            )}
          </View>

          <View style={styles.locationRow}>
            <Ionicons
              name="location-outline"
              size={17}
              color="#727D75"
            />

            <Text style={styles.location}>
              {location}
            </Text>
          </View>

          <View style={styles.badges}>
            <View
              style={[
                styles.statusBadge,
                {
                  backgroundColor:
                    status.background,
                },
              ]}
            >
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor:
                      status.color,
                  },
                ]}
              />

              <Text
                style={[
                  styles.badgeText,
                  { color: status.color },
                ]}
              >
                {status.label}
              </Text>
            </View>

            {!!estadoOperativo && (
              <View style={[styles.softBadge, { backgroundColor: `${estadoOperativo.color}1F` }]}>
                <View style={[styles.statusDot, { backgroundColor: estadoOperativo.color }]} />
                <Text style={[styles.softBadgeText, { color: estadoOperativo.color }]}>
                  {estadoOperativo.label}
                </Text>
              </View>
            )}

            {especies.length > 0 && (
              <View style={styles.softBadge}>
                <BeeIcon
                  name="abeja"
                  size={15}
                  color={GREEN}
                />

                <Text style={styles.softBadgeText}>
                  {especies[0].nombre ??
                    especies[0].nombre_comun ??
                    "Especie"}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.ownerCard}>
            <View style={styles.ownerAvatar}>
              <Ionicons
                name="person-outline"
                size={26}
                color={GREEN}
              />
            </View>

            <View style={styles.ownerContent}>
              <Text style={styles.ownerName}>
                Responsable:{" "}
                {responsable || "No disponible"}
              </Text>

              <Text style={styles.ownerSub}>
                Responsable registrado del meliponario
              </Text>
            </View>
          </View>

          <Text style={styles.sectionTitle}>
            Sobre este meliponario
          </Text>

          <Text style={styles.description}>
            {record.descripcion ||
              "Sin descripción registrada."}
          </Text>

          {isOwner && !!record.referencia_ubicacion && (
            <View style={styles.reference}>
              <Ionicons
                name="navigate-outline"
                size={17}
                color={GREEN}
              />

              <Text style={styles.referenceText}>
                {record.referencia_ubicacion}
              </Text>
            </View>
          )}

          <View style={styles.divider} />

          <Text style={styles.sectionTitle}>
            Especies registradas
          </Text>

          {especies.length > 0 ? (
            especies.map((item, i) => (
              <SpeciesCard
                key={`${item.id ?? i}-${i}`}
                item={item}
              />
            ))
          ) : (
            <Text style={styles.muted}>
              No hay especies registradas.
            </Text>
          )}

          <Text style={styles.sectionTitle}>
            Servicios
          </Text>

          <View style={styles.services}>
            <View
              style={[
                styles.service,
                record.ofrece_venta_miel &&
                  styles.serviceActive,
              ]}
            >
              <BeeIcon
                name="gota"
                size={22}
                color={GREEN}
              />

              <Text style={styles.serviceText}>
                Miel:{" "}
                {record.ofrece_venta_miel ? "Sí" : "No"}
              </Text>
            </View>

            <View
              style={[
                styles.service,
                record.ofrece_visitas &&
                  styles.serviceActive,
              ]}
            >
              <BeeIcon
                name="visita"
                size={22}
                color={GREEN}
              />

              <Text style={styles.serviceText}>
                Visitas:{" "}
                {record.ofrece_visitas ? "Sí" : "No"}
              </Text>
            </View>
          </View>

          <Text style={styles.sectionTitle}>
            Productos disponibles
          </Text>

          {errorProductos ? (
            <Text style={styles.muted}>
              No fue posible cargar los productos: {errorProductos}
            </Text>
          ) : productos.length === 0 ? (
            <View style={styles.emptyBlock}>
              <BeeIcon name="frasco" size={30} color="#B07A00" />
              <Text style={styles.emptyBlockText}>
                Este meliponario todavía no indica qué productos ofrece.
              </Text>
            </View>
          ) : productos.map((producto) => {
            const disp = DISPONIBILIDAD_PRODUCTO[producto.estado] ?? DISPONIBILIDAD_PRODUCTO.disponible;
            return (
              <View
                key={producto.relacion_id}
                style={{ flexDirection: "row", padding: 10, borderRadius: 20,
                  backgroundColor: "#FFFFFF", marginBottom: 10, alignItems: "center", gap: 12,
                  boxShadow: "0px 4px 14px rgba(6, 73, 46, 0.10)" }}
              >
                {producto.foto ? (
                  <Image
                    source={{ uri: producto.foto }}
                    style={{ width: 58, height: 58, borderRadius: 14 }}
                  />
                ) : (
                  <View style={{ width: 58, height: 58, borderRadius: 14, backgroundColor: "#FFF6DF", alignItems: "center", justifyContent: "center" }}>
                    <BeeIcon name="frasco" size={28} color="#B07A00" />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={{ color: GREEN, fontWeight: "800", fontSize: 15 }}>
                    {producto.nombre}
                  </Text>
                  {!!producto.descripcion && (
                    <Text style={[styles.muted, { textAlign: "left", marginTop: 2 }]} numberOfLines={2}>
                      {producto.descripcion}
                    </Text>
                  )}
                  <View style={{ alignSelf: "flex-start", marginTop: 6, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 10, backgroundColor: disp.fondo }}>
                    <Text style={{ color: disp.color, fontSize: 11, fontWeight: "900" }}>{disp.label}</Text>
                  </View>
                </View>
              </View>
            );
          })}

          {record?.responsable_principal_id === user?.id && (
            <TouchableOpacity
              onPress={() => navigation.getParent()?.navigate("Cuenta", {
                screen: "Products", params: { meliponarioId: id },
              })}
              style={{ alignSelf: "flex-start", paddingVertical: 10 }}
            >
              <Text style={{ color: GREEN, fontWeight: "800" }}>
                Administrar productos de este meliponario
              </Text>
            </TouchableOpacity>
          )}

          {!!error && (
            <View style={styles.warning}>
              <Ionicons
                name="information-circle-outline"
                size={18}
                color="#A66B00"
              />

              <Text style={styles.warningText}>
                {error}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      <View style={[styles.actions, { bottom: insets.bottom + 12 }]}>
        <TouchableOpacity
          style={[
            styles.actionOutline,
            (!hasCoords || !mayShowExact) &&
              styles.disabledAction,
          ]}
          onPress={onDirections}
        >
          <Ionicons
            name="navigate-outline"
            size={20}
            color={GREEN}
          />

          <Text style={styles.outlineText}>
            Cómo llegar
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.actionSolid,
            !phone && styles.disabledAction,
          ]}
          onPress={onContact}
        >
          <Ionicons
            name="call-outline"
            size={19}
            color="#FFFFFF"
          />

          <Text style={styles.solidText}>
            Contactar productor
          </Text>
        </TouchableOpacity>
      </View>

      {/* LLAMAR O WHATSAPP */}
      <ContactarSheet
        visible={contactoAbierto}
        onClose={() => setContactoAbierto(false)}
        telefono={phone}
        nombre={record?.nombre}
      />

      {/* FOTO AMPLIADA */}
      <PhotoViewer
        visible={viewerOpen}
        photos={photos}
        captions={photoCaptions}
        initialIndex={index}
        onClose={(ultima) => {
          setViewerOpen(false);
          goToPhoto(ultima);
        }}
      />
    </SafeAreaView>
  );
}