import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import ModernHeader, { UI } from "../../components/ModernHeader";
import BeeIcon from "../../components/BeeIcons";
import FilterSelect from "../../components/FilterSelect";
import { listarMeliponariosParaProductosRequest } from "../../services/productosApi";
import {
  guardarProductoMeliponarioRequest,
  listarCatalogoProductosRequest,
} from "../../services/meliponarioClienteApi";
import {
  DISPONIBILIDAD_PRODUCTO,
  listarProductosMeliponarioRequest,
} from "../../services/meliponariosPublicosApi";

const ESTADOS = ["disponible", "bajo_pedido", "no_disponible"];

/*
 * Productos que ofrece cada meliponario. El administrador mantiene el
 * catálogo (nombre, descripción y foto); aquí el productor elige cuáles
 * ofrece y su disponibilidad. KaabMap no maneja precios ni pagos.
 */
export default function ProductsScreen({ navigation, route }) {
  const [meliponarios, setMeliponarios] = useState([]);
  const [seleccionado, setSeleccionado] = useState(route.params?.meliponarioId ?? null);
  const [catalogo, setCatalogo] = useState([]);
  const [ofrecidos, setOfrecidos] = useState({}); // producto_id -> estado
  const [cargando, setCargando] = useState(true);
  const [cargandoProductos, setCargandoProductos] = useState(false);
  const [guardando, setGuardando] = useState(null);
  const [error, setError] = useState("");

  // Meliponarios del usuario y catálogo general.
  useFocusEffect(
    useCallback(() => {
      let activo = true;
      (async () => {
        setCargando(true);
        setError("");
        try {
          const [mis, cat] = await Promise.all([
            listarMeliponariosParaProductosRequest(),
            listarCatalogoProductosRequest(),
          ]);
          if (!activo) return;
          setMeliponarios(mis);
          setCatalogo(cat);
          setSeleccionado((s) => s ?? mis[0]?.id ?? null);
        } catch (e) {
          if (activo) setError(e?.message ?? "No se pudieron consultar los productos.");
        } finally {
          if (activo) setCargando(false);
        }
      })();
      return () => {
        activo = false;
      };
    }, [])
  );

  // Productos ya configurados del meliponario elegido.
  useFocusEffect(
    useCallback(() => {
      if (!seleccionado) return undefined;
      let activo = true;
      setCargandoProductos(true);
      listarProductosMeliponarioRequest(seleccionado)
        .then((lista) => {
          if (!activo) return;
          setOfrecidos(Object.fromEntries(lista.map((p) => [p.producto_id, p.estado])));
        })
        .catch((e) => activo && setError(e?.message ?? "No se pudieron cargar sus productos."))
        .finally(() => activo && setCargandoProductos(false));
      return () => {
        activo = false;
      };
    }, [seleccionado])
  );

  const cambiar = async (productoId, estado) => {
    if (!seleccionado || ofrecidos[productoId] === estado) return;
    setGuardando(productoId);
    setError("");
    try {
      await guardarProductoMeliponarioRequest(seleccionado, productoId, estado);
      setOfrecidos((o) => ({ ...o, [productoId]: estado }));
    } catch (e) {
      setError(e?.message ?? "No se pudo guardar.");
    } finally {
      setGuardando(null);
    }
  };

  const resumen = useMemo(() => {
    const valores = Object.values(ofrecidos);
    return {
      ofrecidos: valores.length,
      disponibles: valores.filter((v) => v === "disponible").length,
    };
  }, [ofrecidos]);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <ModernHeader
          eyebrow="MIS PRODUCTOS"
          title="Productos"
          subtitle="Elige qué ofrece cada meliponario y su disponibilidad. KaabMap no maneja precios ni pagos."
          onBack={() => navigation.goBack()}
          overlap
        />

        <View style={styles.summary}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{resumen.ofrecidos}</Text>
            <Text style={styles.summaryLabel}>Ofrecidos</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryValue, { color: "#257849" }]}>{resumen.disponibles}</Text>
            <Text style={styles.summaryLabel}>Disponibles</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{catalogo.length}</Text>
            <Text style={styles.summaryLabel}>En catálogo</Text>
          </View>
        </View>

        <View style={styles.inner}>
          {meliponarios.length > 0 && (
            <View style={styles.selector}>
              <Text style={styles.selectorLabel}>¿A qué meliponario le agregas productos?</Text>
              <FilterSelect
                label="Meliponario"
                icon="bee:jobon"
                value={seleccionado}
                options={meliponarios.map((m) => ({ value: m.id, label: m.nombre }))}
                onChange={setSeleccionado}
                searchable={meliponarios.length > 3}
                disabled={meliponarios.length < 2}
              />
            </View>
          )}

          {!!error && (
            <View style={styles.error}>
              <Ionicons name="alert-circle-outline" size={18} color="#B42318" />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {(cargando || cargandoProductos) && (
            <ActivityIndicator color={UI.green} style={{ marginVertical: 24 }} />
          )}

          {!cargando && meliponarios.length === 0 && (
            <Vacio
              titulo="Primero registra un meliponario"
              texto="Los productos se asocian a uno de tus meliponarios."
            />
          )}

          {!cargando && meliponarios.length > 0 && catalogo.length === 0 && (
            <Vacio
              titulo="El catálogo está vacío"
              texto="El administrador de KaabMap todavía no da de alta productos. Cuando lo haga, aquí podrás elegir los que ofreces."
            />
          )}

          {!cargando && !cargandoProductos && meliponarios.length > 0 &&
            catalogo.map((p) => {
              const estado = ofrecidos[p.id];
              return (
                <View key={p.id} style={styles.card}>
                  <View style={styles.cardRow}>
                    {p.foto ? (
                      <Image source={{ uri: p.foto }} style={styles.photo} />
                    ) : (
                      <View style={styles.icon}>
                        <BeeIcon name="frasco" size={30} color={UI.honey} />
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.name}>{p.nombre}</Text>
                      {!!p.descripcion && (
                        <Text style={styles.meta} numberOfLines={2}>{p.descripcion}</Text>
                      )}
                      {!estado && <Text style={styles.metaMuted}>No lo ofreces todavía</Text>}
                    </View>
                    {guardando === p.id && <ActivityIndicator color={UI.green} />}
                  </View>

                  <View style={styles.estados}>
                    {ESTADOS.map((e) => {
                      const info = DISPONIBILIDAD_PRODUCTO[e];
                      const activo = estado === e;
                      return (
                        <TouchableOpacity
                          key={e}
                          style={[styles.estado, activo && { backgroundColor: info.fondo, borderColor: info.color }]}
                          onPress={() => cambiar(p.id, e)}
                          disabled={guardando !== null}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: activo }}
                        >
                          <Text style={[styles.estadoText, activo && { color: info.color }]}>
                            {info.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              );
            })}

          {!cargando && catalogo.length > 0 && (
            <Text style={styles.hint}>
              Para dejar de ofrecer un producto márcalo como «No disponible».
            </Text>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function Vacio({ titulo, texto }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <BeeIcon name="frasco" size={40} color={UI.honey} />
      </View>
      <Text style={styles.emptyTitle}>{titulo}</Text>
      <Text style={styles.emptyText}>{texto}</Text>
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

  selector: { marginTop: 14 },
  selectorLabel: { color: UI.green, fontSize: 14, fontWeight: "900", marginBottom: 8 },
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
    marginTop: 12,
    padding: 12,
    borderRadius: 22,
    backgroundColor: "white",
    boxShadow: UI.shadow,
  },
  cardRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  photo: { width: 64, height: 64, borderRadius: 16 },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: "#FFF6DF",
    alignItems: "center",
    justifyContent: "center",
  },
  name: { color: UI.text, fontWeight: "900", fontSize: 16 },
  meta: { color: UI.gray, fontSize: 12, marginTop: 2 },
  metaMuted: { color: "#A0A39E", fontSize: 12, fontStyle: "italic", marginTop: 4 },
  estados: { flexDirection: "row", gap: 6, marginTop: 12 },
  estado: {
    flex: 1,
    minHeight: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    borderColor: "transparent",
    backgroundColor: "#F4F2EA",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  estadoText: { fontSize: 12, fontWeight: "800", color: UI.gray, textAlign: "center" },
  hint: { color: UI.gray, fontSize: 12, textAlign: "center", marginTop: 16 },

  empty: { alignItems: "center", paddingVertical: 30, paddingHorizontal: 20, gap: 6 },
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
    backgroundColor: "#FDECEC",
    marginTop: 12,
  },
  errorText: { flex: 1, color: "#B42318", lineHeight: 19 },
});
