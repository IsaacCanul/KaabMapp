import React, { useCallback, useState } from "react";
import {
  ActivityIndicator, Alert, FlatList, Image, Platform, ScrollView,
  StyleSheet, Text, TouchableOpacity, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import PrimaryButton from "../../components/PrimaryButton";
import {
  eliminarProductoRequest,
  listarMeliponariosParaProductosRequest,
  listarProductosRequest,
  obtenerFotosProductosRequest,
} from "../../services/productosApi";
import { COLORS } from "../../theme/colors";
import ModernHeader, { UI } from "../../components/ModernHeader";
import BeeIcon from "../../components/BeeIcons";

function confirmarBorrado(nombre) {
  if (Platform.OS === "web") {
    return Promise.resolve(Boolean(globalThis.confirm?.(`¿Eliminar ${nombre}?`)));
  }
  return new Promise((resolve) => {
    Alert.alert("Eliminar producto", `¿Quieres eliminar «${nombre}»?`, [
      { text: "Cancelar", style: "cancel", onPress: () => resolve(false) },
      { text: "Eliminar", style: "destructive", onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}

export default function ProductsScreen({ navigation, route }) {
  const [productos, setProductos] = useState([]);
  const [meliponarios, setMeliponarios] = useState([]);
  const [fotos, setFotos] = useState({});
  const [cargando, setCargando] = useState(true);
  const [borrando, setBorrando] = useState(null);
  const [error, setError] = useState("");
  const meliponarioInicial = route.params?.meliponarioId ?? null;
  const [filtro, setFiltro] = useState(meliponarioInicial);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      const [misMeliponarios, listado] = await Promise.all([
        listarMeliponariosParaProductosRequest(),
        listarProductosRequest(),
      ]);
      setMeliponarios(misMeliponarios);
      setProductos(listado);
      setFotos(await obtenerFotosProductosRequest(listado));
    } catch (err) {
      setError(err?.message ?? "No se pudieron consultar los productos.");
      setProductos([]);
    } finally {
      setCargando(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { cargar(); }, [cargar]));

  const nombres = Object.fromEntries(meliponarios.map((m) => [String(m.id), m.nombre]));
  const visibles = filtro ? productos.filter((p) => String(p.meliponario_id) === String(filtro)) : productos;

  const borrar = async (producto) => {
    if (!await confirmarBorrado(producto.nombre)) return;
    setBorrando(producto.id);
    setError("");
    try {
      await eliminarProductoRequest(producto);
      await cargar();
    } catch (err) {
      setError(err?.message ?? "No se pudo eliminar el producto.");
    } finally {
      setBorrando(null);
    }
  };

  const disponibles = productos.filter((p) => p.disponibilidad === "Disponible").length;

  return (
    <View style={styles.screen}>
      <FlatList
        data={visibles}
        keyExtractor={(item) => String(item.id)}
        refreshing={cargando && productos.length > 0}
        onRefresh={cargar}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            <ModernHeader
              eyebrow="MIS PRODUCTOS"
              title="Productos"
              subtitle="Muestra qué ofreces y dónde. KaabMap no procesa compras ni pagos."
              onBack={() => navigation.goBack()}
              overlap
            />

            {/* RESUMEN FLOTANTE */}
            <View style={styles.summary}>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryValue}>{productos.length}</Text>
                <Text style={styles.summaryLabel}>Productos</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryItem}>
                <Text style={[styles.summaryValue, { color: "#257849" }]}>{disponibles}</Text>
                <Text style={styles.summaryLabel}>Disponibles</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryItem}>
                <Text style={styles.summaryValue}>{meliponarios.length}</Text>
                <Text style={styles.summaryLabel}>Meliponarios</Text>
              </View>
            </View>

            <View style={styles.inner}>
              {meliponarios.length > 1 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chips}
                  style={styles.chipsScroll}
                >
                  {[{ id: null, nombre: "Todos" }, ...meliponarios].map((m) => {
                    const activo = (filtro ?? null) === m.id;
                    return (
                      <TouchableOpacity
                        key={String(m.id)}
                        style={[styles.chip, activo && styles.chipActive]}
                        onPress={() => setFiltro(m.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: activo }}
                      >
                        {m.id ? (
                          <BeeIcon
                            name="jobon"
                            size={15}
                            color={activo ? "white" : UI.action}
                          />
                        ) : null}
                        <Text
                          style={[styles.chipText, activo && styles.chipTextActive]}
                          numberOfLines={1}
                        >
                          {m.nombre}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              {!!error && (
                <View style={styles.error}>
                  <Ionicons name="alert-circle-outline" size={18} color={COLORS.error} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}

              {cargando && productos.length === 0 && (
                <ActivityIndicator style={styles.loader} color={COLORS.primary} />
              )}
            </View>
          </>
        }
        renderItem={({ item }) => {
          const disponible = item.disponibilidad === "Disponible";
          return (
            <View style={styles.card}>
              {fotos[String(item.id)] ? (
                <Image style={styles.photo} source={{ uri: fotos[String(item.id)] }} />
              ) : (
                <View style={styles.icon}>
                  <BeeIcon
                    name={/miel/i.test(item.nombre ?? "") ? "gota" : "frasco"}
                    size={32}
                    color={UI.honey}
                  />
                </View>
              )}

              <View style={styles.info}>
                <Text style={styles.name} numberOfLines={1}>{item.nombre}</Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {[item.presentacion, item.cantidad].filter(Boolean).join(" · ")}
                </Text>

                <View style={styles.metaRow}>
                  <BeeIcon name="jobon" size={13} color={UI.gray} />
                  <Text style={styles.meta} numberOfLines={1}>
                    {nombres[String(item.meliponario_id)] ?? "Meliponario"}
                  </Text>
                </View>

                <View style={styles.metaRow}>
                  <BeeIcon name="pin" size={13} color={UI.gray} />
                  <Text style={styles.meta} numberOfLines={2}>
                    {item.punto_venta_tipo === "Punto de venta externo"
                      ? item.punto_venta_nombre
                      : "En el meliponario"}
                    {item.punto_venta_direccion ? ` · ${item.punto_venta_direccion}` : ""}
                  </Text>
                </View>

                <View style={[styles.status, !disponible && styles.statusOff]}>
                  <View style={[styles.statusDot, !disponible && styles.statusDotOff]} />
                  <Text style={[styles.statusText, !disponible && styles.statusTextOff]}>
                    {item.disponibilidad}
                  </Text>
                </View>
              </View>

              <View style={styles.actions}>
                <TouchableOpacity
                  accessibilityLabel={`Editar ${item.nombre}`}
                  onPress={() => navigation.navigate("ProductForm", { product: item })}
                  style={styles.action}
                >
                  <Ionicons name="create-outline" size={19} color={COLORS.primary} />
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityLabel={`Eliminar ${item.nombre}`}
                  disabled={borrando === item.id}
                  onPress={() => borrar(item)}
                  style={[styles.action, styles.actionDanger]}
                >
                  {borrando === item.id ? (
                    <ActivityIndicator color={COLORS.error} />
                  ) : (
                    <Ionicons name="trash-outline" size={18} color={COLORS.error} />
                  )}
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          !cargando && !error ? (
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <BeeIcon name="frasco" size={40} color={UI.honey} />
              </View>
              <Text style={styles.emptyTitle}>
                {meliponarios.length === 0 ? "Primero registra un meliponario" : "Aún no hay productos"}
              </Text>
              <Text style={styles.emptyText}>
                {meliponarios.length === 0
                  ? "Los productos se asocian a uno de tus meliponarios."
                  : "Agrega tu miel, propóleo u otros productos."}
              </Text>
            </View>
          ) : null
        }
        ListFooterComponent={
          <View style={styles.footer}>
            <PrimaryButton
              title="Agregar producto"
              icon="add"
              disabled={cargando || meliponarios.length === 0}
              onPress={() => navigation.navigate("ProductForm", { meliponarioId: filtro })}
            />
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.cream },
  scroll: { paddingBottom: 40 },
  inner: { paddingHorizontal: 20, paddingTop: 6 },

  summary: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 20,
    marginTop: -30,
    paddingVertical: 12,
    borderRadius: 24,
    backgroundColor: "white",
    boxShadow: UI.shadowStrong,
  },
  summaryItem: { flex: 1, alignItems: "center" },
  summaryValue: { color: UI.green, fontSize: 22, fontWeight: "900" },
  summaryLabel: { color: UI.gray, fontSize: 11, fontWeight: "800", marginTop: 1 },
  summaryDivider: { width: 1, height: 30, backgroundColor: UI.border },

  chipsScroll: { flexGrow: 0, marginHorizontal: -20, marginTop: 12 },
  chips: { gap: 8, paddingHorizontal: 20, paddingVertical: 4 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    backgroundColor: "white",
    boxShadow: UI.shadow,
    maxWidth: 220,
  },
  chipActive: { backgroundColor: UI.action },
  chipText: { color: UI.green, fontWeight: "800", fontSize: 13, flexShrink: 1 },
  chipTextActive: { color: "white" },

  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 20,
    marginTop: 12,
    padding: 10,
    borderRadius: 22,
    backgroundColor: "white",
    boxShadow: UI.shadow,
  },
  photo: { width: 76, height: 84, borderRadius: 16 },
  icon: {
    width: 76,
    height: 84,
    borderRadius: 16,
    backgroundColor: "#FFF6DF",
    alignItems: "center",
    justifyContent: "center",
  },
  info: { flex: 1, minWidth: 0, gap: 2 },
  name: { color: UI.text, fontWeight: "900", fontSize: 16 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  meta: { flexShrink: 1, color: UI.gray, fontSize: 12 },
  status: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: "#E5F3DF",
    marginTop: 4,
  },
  statusOff: { backgroundColor: "#FDECEC" },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#257849" },
  statusDotOff: { backgroundColor: COLORS.error },
  statusText: { color: "#257849", fontSize: 11, fontWeight: "900" },
  statusTextOff: { color: COLORS.error },
  actions: { gap: 8 },
  action: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  actionDanger: { backgroundColor: "#FDECEC" },

  footer: { marginHorizontal: 20, marginTop: 20 },
  empty: { alignItems: "center", paddingVertical: 30, paddingHorizontal: 30, gap: 6 },
  emptyIcon: {
    width: 76,
    height: 76,
    borderRadius: 26,
    backgroundColor: "#FFF6DF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  emptyTitle: { color: UI.green, fontSize: 17, fontWeight: "900", textAlign: "center" },
  emptyText: { color: UI.gray, textAlign: "center", lineHeight: 19 },
  error: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: COLORS.errorSoft,
    marginTop: 12,
  },
  errorText: { flex: 1, color: COLORS.error, lineHeight: 19 },
  loader: { marginVertical: 20 },
});
