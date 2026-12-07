import React, {
  useCallback,
  useState,
} from "react";

import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import {
  SafeAreaView,
} from "react-native-safe-area-context";

import {
  useFocusEffect,
} from "@react-navigation/native";

import {
  Ionicons,
} from "@expo/vector-icons";

import {
  COLORS,
} from "../../theme/colors";

import ModernHeader, { UI } from "../../components/ModernHeader";
import BeeIcon from "../../components/BeeIcons";

import {
  getNotificacionesRequest,
  marcarLeidasRequest,
  tiempoRelativo,
} from "../../services/notificacionesApi";


function getIcon(tipo) {
  switch (tipo) {
    case "aprobada":
      return "checkmark-circle-outline";

    case "publico":
      return "globe-outline";

    case "enviada":
      return "paper-plane-outline";

    case "revision":
      return "time-outline";

    case "correccion":
      return "create-outline";

    case "rechazada":
      return "close-circle-outline";

    case "borrador":
      return "document-text-outline";

    case "nueva":
      return "mail-unread-outline";

    case "inspeccion":
      return "clipboard-outline";

    case "visita":
      return "calendar-outline";

    default:
      return "notifications-outline";
  }
}


export default function NotificationsScreen({
  navigation,
}) {
  const [lista, setLista] = useState([]);
  const [autenticado, setAutenticado] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let activo = true;

      (async () => {
        setError("");

        try {
          const data = await getNotificacionesRequest();
          if (!activo) return;
          setAutenticado(data.autenticado);
          setLista(data.notificaciones);
        } catch (e) {
          if (activo) {
            setError(e?.message ?? "No se pudieron cargar las notificaciones.");
          }
        } finally {
          if (activo) {
            setLoading(false);
            setRefreshing(false);
          }
        }
      })();

      return () => {
        activo = false;
      };
    }, [revision])
  );

  const actualizar = () => {
    setRefreshing(true);
    setRevision((n) => n + 1);
  };

  const noLeidas = lista.filter((n) => !n.leida);

  const marcarTodas = async () => {
    await marcarLeidasRequest(noLeidas.map((n) => n.id));
    setLista((l) => l.map((n) => ({ ...n, leida: true })));
  };

  const abrir = async (n) => {
    if (!n.leida) {
      await marcarLeidasRequest([n.id]);
      setLista((l) => l.map((x) => (x.id === n.id ? { ...x, leida: true } : x)));
    }

    if (n.destino?.tab) {
      // La pestaña destino vive en el navegador de pestañas (padre).
      const tabs = navigation.getParent?.() ?? navigation;
      tabs.navigate(n.destino.tab, { screen: n.destino.screen, params: n.destino.params });
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={actualizar}
            colors={[COLORS.primary]}
            tintColor={COLORS.primary}
          />
        }
      >
        <ModernHeader
          eyebrow="NOVEDADES"
          title="Notificaciones"
          subtitle={
            loading
              ? "Cargando…"
              : noLeidas.length
                ? `Tienes ${noLeidas.length} sin leer.`
                : "Estás al día."
          }
          onBack={() => navigation.goBack()}
          overlap={noLeidas.length > 0}
        />

        {noLeidas.length > 0 && (
          <View style={styles.toolbar}>
            <View style={styles.toolbarCount}>
              <Text style={styles.toolbarCountText}>{noLeidas.length}</Text>
            </View>
            <Text style={styles.toolbarText}>sin leer</Text>

            <TouchableOpacity
              onPress={marcarTodas}
              style={styles.toolbarButton}
              accessibilityRole="button"
            >
              <Ionicons name="checkmark-done" size={16} color={UI.action} />
              <Text style={styles.toolbarAction}>Marcar todas</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.content}>
          {loading ? (
            <ActivityIndicator
              size="large"
              color={COLORS.primary}
              style={{ marginTop: 40 }}
            />
          ) : !autenticado ? (
            <Vacio
              icono="person-circle-outline"
              titulo="Inicia sesión"
              texto="Las notificaciones son sobre tus registros. Inicia sesión desde Cuenta para verlas."
            />
          ) : error ? (
            <Vacio
              icono="alert-circle-outline"
              titulo="No se pudieron cargar"
              texto={error}
            />
          ) : lista.length === 0 ? (
            <Vacio
              abeja
              titulo="Sin notificaciones"
              texto="Aquí aparecerán las novedades relacionadas con tus registros."
            />
          ) : (
            lista.map((n) => {
              const color = colorDe(n.tipo);
              return (
                <TouchableOpacity
                  key={n.id}
                  activeOpacity={0.85}
                  onPress={() => abrir(n)}
                  style={[
                    styles.notification,
                    !n.leida && styles.unreadNotification,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`${n.leida ? "" : "No leída. "}${n.titulo}. ${n.mensaje}`}
                >
                  {!n.leida && <View style={styles.unreadBar} />}

                  <View
                    style={[styles.iconContainer, { backgroundColor: `${color}1F` }]}
                  >
                    <Ionicons name={getIcon(n.tipo)} size={22} color={color} />
                  </View>

                  <View style={styles.notificationContent}>
                    <View style={styles.titleRow}>
                      <Text style={styles.notificationTitle}>{n.titulo}</Text>
                      {!!tiempoRelativo(n.fecha) && (
                        <Text style={styles.notificationTime}>
                          {tiempoRelativo(n.fecha)}
                        </Text>
                      )}
                    </View>

                    <Text style={styles.notificationMessage}>{n.mensaje}</Text>

                    {n.destino?.tab ? (
                      <Text style={styles.notificationLink}>Ver más</Text>
                    ) : null}
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
}


// Color del ícono según el tipo de aviso.
function colorDe(tipo) {
  switch (tipo) {
    case "aprobada":
    case "publico":
      return "#257849";
    case "rechazada":
      return "#B42318";
    case "correccion":
    case "revision":
      return "#B07A00";
    case "inspeccion":
    case "visita":
      return "#2878D9";
    default:
      return UI.action;
  }
}


function Vacio({ icono, abeja, titulo, texto }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        {abeja ? (
          <BeeIcon name="abeja" size={46} color={UI.action} />
        ) : (
          <Ionicons name={icono} size={40} color={UI.action} />
        )}
      </View>
      <Text style={styles.emptyTitle}>{titulo}</Text>
      <Text style={styles.emptyText}>{texto}</Text>
    </View>
  );
}


const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.cream },
  scroll: { paddingBottom: 40 },
  content: { paddingHorizontal: 20, paddingTop: 16 },

  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 20,
    marginTop: -28,
    height: 56,
    paddingLeft: 10,
    paddingRight: 8,
    borderRadius: 28,
    backgroundColor: "white",
    boxShadow: UI.shadowStrong,
  },
  toolbarCount: {
    minWidth: 32,
    height: 32,
    paddingHorizontal: 8,
    borderRadius: 16,
    backgroundColor: UI.honey,
    alignItems: "center",
    justifyContent: "center",
  },
  toolbarCountText: { color: "white", fontWeight: "900" },
  toolbarText: { flex: 1, color: UI.green, fontSize: 14, fontWeight: "800" },
  toolbarButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: UI.soft,
  },
  toolbarAction: { color: UI.action, fontSize: 13, fontWeight: "900" },

  notification: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: "white",
    borderRadius: 20,
    padding: 14,
    marginBottom: 10,
    overflow: "hidden",
    boxShadow: UI.shadow,
  },
  unreadNotification: { backgroundColor: "#FBFDF8" },
  unreadBar: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: UI.honey,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  notificationContent: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  notificationTitle: { flex: 1, color: UI.text, fontSize: 14, fontWeight: "900" },
  notificationTime: { color: "#9AA09B", fontSize: 11, fontWeight: "700", marginTop: 1 },
  notificationMessage: { color: UI.gray, fontSize: 13, lineHeight: 19, marginTop: 3 },
  notificationLink: { color: UI.action, fontSize: 12, fontWeight: "900", marginTop: 6 },

  empty: { alignItems: "center", paddingTop: 70, paddingHorizontal: 30 },
  emptyIcon: {
    width: 84,
    height: 84,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: UI.soft,
  },
  emptyTitle: { color: UI.green, fontSize: 19, fontWeight: "900", marginTop: 16 },
  emptyText: { color: UI.gray, fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 6 },
});
