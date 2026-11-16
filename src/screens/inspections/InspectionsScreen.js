import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import {
  getBandejaSolicitudesTerritorialesRequest,
  getMisZonasActivasRequest,
} from "../../services/territorialApi";
import {
  formatearFechaHora,
  getMisVisitasAsignadasRequest,
} from "../../services/fichaTecnicaApi";
import { getBandejaCambiosRequest } from "../../services/edicionAprobadosApi";
import {
  COLORS,
  estadoInfo,
  formatearFecha,
  idCorto,
} from "./inspectionsShared";
import ModernHeader, { UI } from "../../components/ModernHeader";
import BeeIcon, { HexDot } from "../../components/BeeIcons";


function normalizar(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}


/* =========================================
   PIEZAS DE INTERFAZ
========================================= */

function Contador({ titulo, valor, color }) {
  return (
    <View style={styles.stat}>
      <View style={styles.statTop}>
        <HexDot color={color} size={11} />
        <Text style={styles.statValue}>{valor}</Text>
      </View>
      <Text style={styles.statLabel} numberOfLines={1}>
        {titulo}
      </Text>
    </View>
  );
}

function Etiqueta({ texto, bg, fg }) {
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <HexDot color={fg} size={8} />
      <Text style={[styles.badgeText, { color: fg }]} numberOfLines={1}>
        {texto}
      </Text>
    </View>
  );
}

function Vacio({ icono = "abeja", titulo, texto }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <BeeIcon name={icono} size={34} color={UI.action} />
      </View>
      <Text style={styles.emptyTitle}>{titulo}</Text>
      <Text style={styles.emptyText}>{texto}</Text>
    </View>
  );
}

function Aviso({ texto }) {
  return (
    <View style={styles.errorBox}>
      <Ionicons name="alert-circle-outline" size={20} color={COLORS.red} />
      <Text style={styles.errorText}>{texto}</Text>
    </View>
  );
}


/* =========================================
   TARJETA DE SOLICITUD DE REGISTRO
========================================= */

function TarjetaSolicitud({ solicitud, onLeer }) {
  const estado = estadoInfo(solicitud.estado);

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onLeer}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`Leer ficha de ${solicitud.nombre_meliponario || "meliponario"}`}
    >
      <View style={styles.cardRow}>
        <View style={styles.cardIcon}>
          <BeeIcon name="jobon" size={28} color={UI.action} />
        </View>

        <View style={styles.cardBody}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {solicitud.nombre_meliponario || "Meliponario sin nombre"}
          </Text>
          <View style={styles.metaRow}>
            <BeeIcon name="pin" size={13} color={UI.gray} />
            <Text style={styles.cardSubtitle} numberOfLines={1}>
              {solicitud.localidad_nombre || "Localidad no disponible"}
            </Text>
          </View>
          <Text style={styles.cardMeta}>
            #{idCorto(solicitud.solicitud_id)} · {formatearFecha(solicitud.fecha_envio)}
          </Text>
        </View>

        <View style={styles.arrow}>
          <Ionicons name="chevron-forward" size={18} color={UI.action} />
        </View>
      </View>

      <View style={styles.cardFooter}>
        <Etiqueta texto={estado.titulo} bg={estado.bg} fg={estado.fg} />
        <Text style={styles.cardLink}>Leer ficha</Text>
      </View>
    </TouchableOpacity>
  );
}


/* =========================================
   TARJETA DE SOLICITUD DE CAMBIOS
========================================= */

function TarjetaCambio({ cambio, onRevisar }) {
  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onRevisar}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`Revisar cambios de ${cambio.nombre_meliponario || "meliponario"}`}
    >
      <View style={styles.cardRow}>
        <View style={[styles.cardIcon, { backgroundColor: "#FFF3D6" }]}>
          <Ionicons name="git-compare-outline" size={24} color={UI.honey} />
        </View>

        <View style={styles.cardBody}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {cambio.nombre_meliponario || "Meliponario sin nombre"}
          </Text>
          <View style={styles.metaRow}>
            <BeeIcon name="pin" size={13} color={UI.gray} />
            <Text style={styles.cardSubtitle} numberOfLines={1}>
              {cambio.localidad_nombre || "Localidad no disponible"}
            </Text>
          </View>
          <Text style={styles.cardMeta} numberOfLines={1}>
            {cambio.solicitante_nombre ? `${cambio.solicitante_nombre} · ` : ""}
            {formatearFecha(cambio.fecha_envio)}
          </Text>
        </View>

        <View style={styles.arrow}>
          <Ionicons name="chevron-forward" size={18} color={UI.action} />
        </View>
      </View>

      <View style={styles.cardFooter}>
        <Etiqueta texto="Cambios por revisar" bg="#FFF0CE" fg="#926000" />
        <Text style={styles.cardLink}>Comparar</Text>
      </View>
    </TouchableOpacity>
  );
}


// Meliponario ficticio para revisar la encuesta en desarrollo.
export const VISITA_EJEMPLO = {
  asignacion_id: "vista-previa",
  meliponario_id: null,
  nombre_meliponario: "Meliponario de ejemplo",
  localidad_nombre: "Valladolid",
  fecha_asignacion: new Date().toISOString(),
  motivo_asignacion: "Vista previa: no se envía nada al servidor.",
  fecha_visita: null,
  ejemplo: true,
};


/* =========================================
   TARJETA DE MELIPONARIO ASIGNADO
   El coordinador de campo asigna el meliponario. El trabajador
   agenda el día de la visita y, ya asignado, puede iniciar la
   verificación de datos y el cuestionario técnico.
========================================= */

function TarjetaAsignado({ visita, onAgendar, onIniciar }) {
  const hecha = Boolean(visita.ficha_id);
  const agendada = Boolean(visita.fecha_visita);
  // Validación del coordinador de campo.
  const devuelta = visita.estado_ficha === "devuelta";
  const aprobada = visita.estado_ficha === "aprobada";

  const etiqueta = aprobada
    ? ["Ficha aprobada", "#E5F3DF", "#257849"]
    : devuelta
      ? ["Ficha devuelta para corregir", "#FCE9E7", "#B42318"]
      : hecha
        ? [`En validación · ${formatearFecha(visita.fecha_inspeccion)}`, "#E7F0FB", "#1F5FAD"]
        : agendada
          ? ["Visita agendada", "#E7F0FB", "#1F5FAD"]
          : ["Sin agendar", "#FFF0CE", "#926000"];

  const principal = !hecha || devuelta;

  return (
    <View style={[styles.card, devuelta && styles.cardAlert]}>
      <View style={styles.cardRow}>
        <View style={styles.cardIcon}>
          <BeeIcon name="caja" size={28} color={UI.action} />
        </View>

        <View style={styles.cardBody}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {visita.nombre_meliponario || "Meliponario sin nombre"}
          </Text>
          <View style={styles.metaRow}>
            <BeeIcon name="pin" size={13} color={UI.gray} />
            <Text style={styles.cardSubtitle} numberOfLines={1}>
              {visita.localidad_nombre || "Localidad no disponible"}
            </Text>
          </View>
          <Text style={styles.cardMeta}>
            Asignado el {formatearFecha(visita.fecha_asignacion)}
          </Text>
        </View>
      </View>

      <View style={{ marginTop: 12 }}>
        <Etiqueta texto={etiqueta[0]} bg={etiqueta[1]} fg={etiqueta[2]} />
      </View>

      {/* FECHA DE LA VISITA */}
      <View style={[styles.agendaRow, !agendada && styles.agendaPendiente]}>
        <View style={[styles.agendaIcon, !agendada && styles.agendaIconPendiente]}>
          <Ionicons
            name={agendada ? "calendar" : "calendar-outline"}
            size={18}
            color={agendada ? "white" : "#7A5200"}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.agendaLabel}>Visita</Text>
          <Text style={styles.agendaText}>
            {agendada
              ? formatearFechaHora(visita.fecha_visita)
              : "Aún no eliges el día"}
          </Text>
        </View>
        {!hecha && (
          <TouchableOpacity
            onPress={onAgendar}
            style={styles.agendaButton}
            accessibilityRole="button"
          >
            <Text style={styles.agendaButtonText}>
              {agendada ? "Cambiar" : "Agendar"}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {!!visita.motivo_asignacion && (
        <View style={styles.motivoBox}>
          <Text style={styles.motivoLabel}>Indicaciones del coordinador</Text>
          <Text style={styles.motivoText}>{visita.motivo_asignacion}</Text>
        </View>
      )}

      {devuelta && !!visita.comentario_coordinador && (
        <View style={[styles.motivoBox, { backgroundColor: "#FCE9E7" }]}>
          <Text style={[styles.motivoLabel, { color: "#B42318" }]}>
            Lo que pidió corregir el coordinador
          </Text>
          <Text style={styles.motivoText}>{visita.comentario_coordinador}</Text>
        </View>
      )}

      <TouchableOpacity
        style={[styles.button, principal ? styles.buttonFill : styles.buttonSoft]}
        onPress={onIniciar}
        accessibilityRole="button"
      >
        <BeeIcon
          name={aprobada || hecha ? "lupa" : "abeja"}
          size={18}
          color={principal ? "white" : UI.action}
        />
        <Text style={[styles.buttonText, principal && { color: "white" }]}>
          {aprobada
            ? "Ver ficha"
            : devuelta
              ? "Corregir y reenviar ficha"
              : hecha
                ? "Ver o corregir ficha"
                : "Iniciar verificación y cuestionario"}
        </Text>
      </TouchableOpacity>
    </View>
  );
}


/* =========================================
   PANTALLA REVISIONES (TRABAJADOR DE CAMPO)
   Dos apartados:
   1. Bandeja de solicitudes: aprobar registros básicos y
      solicitudes de cambios de clientes de su zona. Al aprobar un
      registro, el coordinador de campo lo ve en el panel web.
   2. Meliponarios asignados: los que el coordinador le asignó.
      Agenda la visita (se avisa al dueño) y en el lugar verifica
      los datos y llena el cuestionario técnico.
========================================= */

export default function InspectionsScreen({ navigation, route }) {
  const APARTADOS = ["bandeja", "asignados"];
  const [apartado, setApartado] = useState(
    APARTADOS.includes(route?.params?.apartado) ? route.params.apartado : "bandeja"
  );
  const [zonas, setZonas] = useState([]);
  const [solicitudes, setSolicitudes] = useState([]);
  const [cambios, setCambios] = useState([]);
  const [errorCambios, setErrorCambios] = useState("");
  const [visitas, setVisitas] = useState([]);
  const [errorVisitas, setErrorVisitas] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [filtro, setFiltro] = useState("");
  const [revision, setRevision] = useState(0);

  // Una notificación puede abrir directo un apartado.
  useEffect(() => {
    const pedido = route?.params?.apartado;
    // «visitas» era el nombre anterior de «asignados».
    if (pedido === "visitas") setApartado("asignados");
    else if (APARTADOS.includes(pedido)) setApartado(pedido);
  }, [route?.params?.apartado]);

  useFocusEffect(
    useCallback(() => {
      let activo = true;

      async function cargar() {
        setLoading(true);
        setError("");

        // Cada apartado se carga por separado: si uno falla,
        // el otro se sigue mostrando.
        const [zonasRes, bandejaRes, visitasRes, cambiosRes] =
          await Promise.allSettled([
            getMisZonasActivasRequest(),
            getBandejaSolicitudesTerritorialesRequest(),
            getMisVisitasAsignadasRequest(),
            getBandejaCambiosRequest(),
          ]);

        if (!activo) return;

        setCambios(cambiosRes.status === "fulfilled" ? cambiosRes.value : []);
        setErrorCambios(
          cambiosRes.status === "rejected"
            ? cambiosRes.reason?.message ??
                "No se pudieron consultar las solicitudes de cambios."
            : ""
        );

        setZonas(zonasRes.status === "fulfilled" ? zonasRes.value : []);
        setSolicitudes(
          bandejaRes.status === "fulfilled" && Array.isArray(bandejaRes.value)
            ? bandejaRes.value
            : []
        );
        setError(
          bandejaRes.status === "rejected"
            ? bandejaRes.reason?.message ??
                "No se pudo consultar la bandeja de solicitudes."
            : ""
        );

        setVisitas(
          visitasRes.status === "fulfilled" ? visitasRes.value.visitas : []
        );
        setErrorVisitas(
          visitasRes.status === "rejected"
            ? visitasRes.reason?.message ??
                "No se pudieron consultar tus meliponarios asignados."
            : ""
        );

        setLoading(false);
        setRefreshing(false);
      }

      cargar();

      return () => {
        activo = false;
      };
    }, [revision])
  );

  const actualizar = () => {
    setRefreshing(true);
    setRevision((n) => n + 1);
  };

  const conteo = useMemo(() => {
    const por = (estados) =>
      solicitudes.filter((s) => estados.includes(s.estado)).length;

    return {
      pendientes: por(["enviada", "en_revision"]),
      correccion: por(["correccion"]),
      aprobadas: por(["aprobada"]),
      rechazadas: por(["rechazada"]),
    };
  }, [solicitudes]);

  const visibles = useMemo(() => {
    const q = normalizar(filtro);

    if (!q) return solicitudes;

    return solicitudes.filter((s) =>
      [
        s.nombre_meliponario,
        s.localidad_nombre,
        s.solicitud_id,
        s.meliponario_id,
      ]
        .map(normalizar)
        .some((v) => v.includes(q))
    );
  }, [solicitudes, filtro]);

  // Pendientes: sin ficha o con ficha devuelta por el coordinador.
  const visitasPendientes = visitas.filter(
    (v) => !v.ficha_id || v.estado_ficha === "devuelta"
  ).length;

  const orden = (v) =>
    v.estado_ficha === "devuelta"
      ? 0
      : v.ficha_id
      ? 4e15
      : v.fecha_visita
        ? new Date(v.fecha_visita).getTime()
        : 3e15;

  const textoZonas = zonas.length
    ? zonas.map((z) => z.nombre).join(", ")
    : loading
      ? "Cargando zonas…"
      : "Sin zonas activas";

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={actualizar}
            colors={[COLORS.green]}
            tintColor={COLORS.green}
          />
        }
      >
        {/* ENCABEZADO */}

        <ModernHeader
          eyebrow="TRABAJO DE CAMPO"
          title="Revisiones"
          actions={[
            { icon: "refresh", label: "Actualizar", onPress: actualizar },
          ]}
          overlap
        >
          <View style={styles.zonaChip}>
            <BeeIcon name="panal" size={16} color="white" />
            <Text style={styles.zonaText} numberOfLines={2}>
              {textoZonas}
            </Text>
          </View>
        </ModernHeader>

        {/* APARTADOS (FLOTANTES) */}

        <View style={styles.tabs} accessibilityRole="tablist">
          {[
            ["bandeja", "Solicitudes", conteo.pendientes + cambios.length],
            ["asignados", "Asignados", visitasPendientes],
          ].map(([id, titulo, cantidad]) => {
            const activo = apartado === id;
            return (
              <TouchableOpacity
                key={id}
                style={[styles.tab, activo && styles.tabActive]}
                onPress={() => setApartado(id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: activo }}
              >
                <BeeIcon
                  name={id === "bandeja" ? "panal" : "caja"}
                  size={18}
                  color={activo ? "white" : UI.action}
                />
                <Text style={[styles.tabText, activo && styles.tabTextActive]}>
                  {titulo}
                </Text>
                {cantidad > 0 && (
                  <View style={[styles.tabCount, activo && styles.tabCountActive]}>
                    <Text
                      style={[styles.tabCountText, activo && styles.tabCountTextActive]}
                    >
                      {cantidad}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {!zonas.length && !loading && (
          <View style={styles.inner}>
            <Aviso texto="No tienes zonas activas asignadas. El administrador general te asigna una zona." />
          </View>
        )}

        {loading && !refreshing ? (
          <ActivityIndicator
            size="large"
            color={COLORS.green}
            style={{ marginVertical: 40 }}
          />
        ) : apartado === "bandeja" ? (
          <View style={styles.inner}>
            {/* ===== BANDEJA DE SOLICITUDES ===== */}

            <Text style={styles.intro}>
              Revisa y aprueba los registros básicos de tu zona. Después,
              el coordinador de campo los asigna para la visita.
            </Text>

            <View style={styles.stats}>
              <Contador titulo="Pendientes" valor={conteo.pendientes} color="#E4A916" />
              <Contador titulo="Corrección" valor={conteo.correccion} color="#2878D9" />
              <Contador titulo="Aprobadas" valor={conteo.aprobadas} color="#159447" />
              <Contador titulo="Rechazadas" valor={conteo.rechazadas} color="#B42318" />
            </View>

            <View style={styles.search}>
              <Ionicons name="search-outline" size={20} color={UI.green} />
              <TextInput
                style={styles.input}
                value={filtro}
                onChangeText={setFiltro}
                placeholder="Buscar nombre o identificador"
                placeholderTextColor={UI.gray}
                returnKeyType="search"
              />
              {!!filtro && (
                <TouchableOpacity
                  onPress={() => setFiltro("")}
                  accessibilityLabel="Borrar búsqueda"
                  hitSlop={8}
                >
                  <Ionicons name="close-circle" size={20} color={UI.gray} />
                </TouchableOpacity>
              )}
            </View>

            {!!error && <Aviso texto={error} />}

            <View style={styles.sectionRow}>
              <Text style={styles.section}>Registros</Text>
              <Text style={styles.sectionCount}>{visibles.length}</Text>
            </View>

            {visibles.map((s) => (
              <TarjetaSolicitud
                key={String(s.solicitud_id)}
                solicitud={s}
                onLeer={() => navigation.navigate("SolicitudFicha", { solicitud: s })}
              />
            ))}

            {!error && visibles.length === 0 && (
              <Vacio
                icono="jobon"
                titulo={filtro ? "Sin resultados" : "Todo al día"}
                texto={
                  filtro
                    ? "Ninguna solicitud coincide con la búsqueda."
                    : "No hay solicitudes por revisar en tus zonas."
                }
              />
            )}

            {/* ===== SOLICITUDES DE CAMBIOS ===== */}

            <View style={styles.sectionRow}>
              <Text style={styles.section}>Solicitudes de cambios</Text>
              <Text style={styles.sectionCount}>{cambios.length}</Text>
            </View>
            <Text style={styles.intro}>
              Clientes de tu zona que piden cambiar un meliponario ya aprobado.
              Los cambios solo se aplican si los apruebas.
            </Text>

            {!!errorCambios && <Aviso texto={errorCambios} />}

            {cambios.map((c) => (
              <TarjetaCambio
                key={String(c.solicitud_cambio_id)}
                cambio={c}
                onRevisar={() =>
                  navigation.navigate("SolicitudCambio", {
                    solicitudCambioId: c.solicitud_cambio_id,
                  })
                }
              />
            ))}

            {!errorCambios && cambios.length === 0 && (
              <Vacio
                icono="panal"
                titulo="Sin cambios pendientes"
                texto="No hay solicitudes de cambios en tus zonas."
              />
            )}
          </View>
        ) : (
          <View style={styles.inner}>
            {/* ===== MELIPONARIOS ASIGNADOS ===== */}

            <Text style={styles.intro}>
              Meliponarios que el coordinador de campo te asignó. Agenda la
              visita (se le avisa al dueño) y, en el lugar, verifica sus datos
              y llena el cuestionario técnico.
            </Text>

            {!!errorVisitas && <Aviso texto={errorVisitas} />}

            {[...visitas]
              .sort((x, y) => orden(x) - orden(y))
              .map((v, i) => (
                <TarjetaAsignado
                  key={String(v.asignacion_id ?? `visita-${i}`)}
                  visita={v}
                  onAgendar={() =>
                    navigation.navigate("AgendarVisita", { visita: v, desdeFicha: false })
                  }
                  onIniciar={() => navigation.navigate("FichaTecnica", { visita: v })}
                />
              ))}

            {!errorVisitas && visitas.length === 0 && (
              <Vacio
                icono="caja"
                titulo="Sin meliponarios asignados"
                texto="Cuando el coordinador de campo te asigne uno, aparecerá aquí."
              />
            )}

            {/* Solo en desarrollo: ver la encuesta sin una asignación real. */}
            {__DEV__ && (
              <TouchableOpacity
                style={styles.devButton}
                onPress={() =>
                  navigation.navigate("FichaTecnica", { visita: VISITA_EJEMPLO })
                }
                accessibilityRole="button"
              >
                <Ionicons name="flask-outline" size={18} color={UI.action} />
                <Text style={styles.devButtonText}>
                  Ver encuesta de ejemplo (solo desarrollo)
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}


/* =========================================
   ESTILOS
========================================= */

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.cream },
  content: { paddingBottom: 110 },
  inner: { paddingHorizontal: 20 },

  /* Cabecera */
  zonaChip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 8,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: "#FFFFFF22",
    maxWidth: "100%",
  },
  zonaText: { flexShrink: 1, color: "white", fontSize: 13, fontWeight: "800" },

  /* Pestañas flotantes */
  tabs: {
    flexDirection: "row",
    gap: 6,
    marginHorizontal: 20,
    marginTop: -28,
    padding: 5,
    borderRadius: 28,
    backgroundColor: "white",
    boxShadow: UI.shadowStrong,
  },
  tab: {
    flex: 1,
    height: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: 23,
  },
  tabActive: { backgroundColor: UI.action },
  tabText: { color: UI.action, fontSize: 14, fontWeight: "900" },
  tabTextActive: { color: "white" },
  tabCount: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  tabCountActive: { backgroundColor: UI.honey },
  tabCountText: { color: UI.action, fontSize: 12, fontWeight: "900" },
  tabCountTextActive: { color: "white" },

  intro: { fontSize: 13, color: UI.gray, lineHeight: 19, marginTop: 18 },

  /* Contadores */
  stats: { flexDirection: "row", gap: 8, marginTop: 14 },
  stat: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 18,
    backgroundColor: "white",
    boxShadow: UI.shadow,
  },
  statTop: { flexDirection: "row", alignItems: "center", gap: 6 },
  statValue: { fontSize: 22, fontWeight: "900", color: UI.green },
  statLabel: { fontSize: 11, fontWeight: "700", color: UI.gray, marginTop: 2 },

  /* Búsqueda */
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 14,
    height: 50,
    paddingHorizontal: 16,
    borderRadius: 25,
    backgroundColor: "white",
    boxShadow: UI.shadow,
  },
  input: { flex: 1, minWidth: 0, fontSize: 15, color: UI.text },

  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 24,
    marginBottom: 10,
  },
  section: { fontSize: 19, fontWeight: "900", color: UI.green },
  sectionCount: {
    color: UI.action,
    fontSize: 12,
    fontWeight: "900",
    backgroundColor: UI.soft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: "hidden",
  },

  /* Tarjetas */
  card: {
    backgroundColor: "white",
    borderRadius: 22,
    padding: 14,
    marginBottom: 12,
    boxShadow: UI.shadow,
  },
  cardAlert: { borderWidth: 2, borderColor: "#F6C9C3" },
  cardRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  cardIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  cardBody: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: { fontSize: 16, fontWeight: "900", color: UI.text },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  cardSubtitle: { flexShrink: 1, fontSize: 12, color: UI.gray },
  cardMeta: { fontSize: 11, color: "#9AA09B" },
  arrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F1EEE6",
  },
  cardLink: { color: UI.action, fontSize: 13, fontWeight: "900" },

  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    flexShrink: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  badgeText: { fontSize: 12, fontWeight: "800", flexShrink: 1 },

  /* Agenda */
  agendaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 12,
    padding: 10,
    borderRadius: 16,
    backgroundColor: UI.soft,
  },
  agendaPendiente: { backgroundColor: "#FFF6E0" },
  agendaIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: UI.action,
    alignItems: "center",
    justifyContent: "center",
  },
  agendaIconPendiente: { backgroundColor: "#F6DC9C" },
  agendaLabel: { fontSize: 11, fontWeight: "800", color: UI.gray },
  agendaText: { fontSize: 14, fontWeight: "800", color: UI.green },
  agendaButton: {
    paddingHorizontal: 14,
    height: 34,
    borderRadius: 17,
    backgroundColor: "white",
    alignItems: "center",
    justifyContent: "center",
  },
  agendaButtonText: { color: UI.action, fontSize: 13, fontWeight: "900" },

  motivoBox: { marginTop: 10, backgroundColor: "#F6F4EC", padding: 12, borderRadius: 14 },
  motivoLabel: { fontSize: 11, color: UI.gray, fontWeight: "800", marginBottom: 4 },
  motivoText: { fontSize: 14, color: "#253C30", lineHeight: 20 },

  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 24,
  },
  buttonFill: { backgroundColor: UI.action },
  buttonSoft: { backgroundColor: UI.soft },
  buttonText: { fontSize: 14, fontWeight: "900", color: UI.action, textAlign: "center" },

  devButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 16,
    minHeight: 46,
    borderRadius: 23,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#B9CDBF",
  },
  devButtonText: { color: UI.action, fontSize: 13, fontWeight: "800" },

  /* Vacío y avisos */
  empty: { alignItems: "center", gap: 6, paddingVertical: 22, paddingHorizontal: 20 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: { color: UI.green, fontSize: 16, fontWeight: "900" },
  emptyText: { color: UI.gray, fontSize: 13, textAlign: "center", lineHeight: 19 },

  errorBox: {
    backgroundColor: "#FFF0F0",
    borderRadius: 16,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 14,
  },
  errorText: { flex: 1, color: COLORS.red, fontSize: 13, lineHeight: 19 },
});
