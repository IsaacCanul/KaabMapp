import React, { useCallback, useEffect, useMemo, useState } from "react";

import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import ModernHeader, { UI } from "../../components/ModernHeader";
import MeliponarioListCard from "../../components/MeliponarioListCard";
import BeeIcon from "../../components/BeeIcons";
import { getMarkerCategory } from "../../components/kaabMarkerStyle";

import {
  getMeliponariosPublicosRequest,
} from "../../services/meliponariosPublicosApi";
import {
  obtenerImagenesRemotas,
} from "../../services/meliponarioRemotePhotos";

function normalizar(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

const ORDENES = [
  { id: "nombre", label: "A–Z" },
  { id: "municipio", label: "Municipio" },
];

const CATEGORIAS = [
  { id: "todas", label: "Todos" },
  { id: "miel", label: "Miel" },
  { id: "visitas", label: "Visitas" },
  { id: "ambos", label: "Ambos" },
];

export default function ExploreScreen({ navigation }) {
  const [busqueda, setBusqueda] = useState("");
  const [categoria, setCategoria] = useState("todas");
  const [orden, setOrden] = useState("nombre");
  const [meliponarios, setMeliponarios] = useState([]);
  const [portadas, setPortadas] = useState({});
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let activo = true;

      async function cargarMeliponarios() {
        setCargando(true);
        setError("");

        try {
          const data = await getMeliponariosPublicosRequest();
          if (activo) setMeliponarios(Array.isArray(data) ? data : []);
        } catch (e) {
          if (activo) {
            setMeliponarios([]);
            setError(e?.message ?? "No se pudieron cargar los meliponarios.");
          }
        } finally {
          if (activo) setCargando(false);
        }
      }

      cargarMeliponarios();

      return () => {
        activo = false;
      };
    }, [revision])
  );

  // Portadas: se piden en segundo plano y aparecen al llegar.
  useEffect(() => {
    let activo = true;

    for (const item of meliponarios) {
      const id = String(item.id ?? item.meliponario_id);
      if (portadas[id] !== undefined) continue;

      obtenerImagenesRemotas(id)
        .then((fotos) => {
          if (activo) {
            setPortadas((p) => ({ ...p, [id]: fotos?.[0]?.uri ?? null }));
          }
        })
        .catch(() => {
          if (activo) setPortadas((p) => ({ ...p, [id]: null }));
        });
    }

    return () => {
      activo = false;
    };
  }, [meliponarios]);

  const resultados = useMemo(() => {
    const termino = normalizar(busqueda);

    const lista = meliponarios.filter((item) => {
      const especies = Array.isArray(item.especies)
        ? item.especies
            .map((e) =>
              typeof e === "string" ? e : e?.nombre ?? e?.nombre_comun ?? ""
            )
            .join(" ")
        : "";

      const contenido = normalizar(
        [item.nombre, item.municipio, item.localidad, especies].join(" ")
      );

      if (termino && !contenido.includes(termino)) return false;
      if (categoria !== "todas" && getMarkerCategory(item) !== categoria) {
        return false;
      }
      return true;
    });

    const clave = (i) =>
      orden === "municipio"
        ? `${i.municipio ?? ""} ${i.nombre ?? ""}`
        : String(i.nombre ?? "");

    return lista.sort((a, b) => clave(a).localeCompare(clave(b), "es"));
  }, [meliponarios, busqueda, categoria, orden]);

  const abrirDetalle = (item) => {
    navigation.navigate("MeliponarioDetail", {
      id: item.id ?? item.meliponario_id,
      meliponario: item,
    });
  };

  return (
    <View style={styles.screen}>
      <FlatList
        data={cargando ? [] : resultados}
        keyExtractor={(item) => String(item.id ?? item.meliponario_id)}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={cargando && revision > 0}
            onRefresh={() => setRevision((actual) => actual + 1)}
          />
        }
        renderItem={({ item }) => (
          <View style={styles.cardWrap}>
            <MeliponarioListCard
              item={item}
              foto={portadas[String(item.id ?? item.meliponario_id)]}
              onPress={() => abrirDetalle(item)}
              chips={
                item.informacion_tecnica_verificada
                  ? [{ text: "Verificado", color: UI.action }]
                  : []
              }
            />
          </View>
        )}
        ListHeaderComponent={
          <>
            <ModernHeader
              eyebrow="DESCUBRE"
              title="Explorar meliponarios"
              subtitle="Meliponarios de Yucatán que autorizaron su publicación."
              overlap
            />

            <View style={styles.search}>
              <Ionicons name="search-outline" size={21} color={UI.green} />

              <TextInput
                value={busqueda}
                onChangeText={setBusqueda}
                placeholder="Nombre, localidad, municipio o especie"
                placeholderTextColor={UI.gray}
                style={styles.input}
                returnKeyType="search"
              />

              {busqueda ? (
                <TouchableOpacity
                  onPress={() => setBusqueda("")}
                  accessibilityLabel="Borrar búsqueda"
                  hitSlop={8}
                >
                  <Ionicons name="close-circle" size={20} color={UI.gray} />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={() => setRevision((actual) => actual + 1)}
                  accessibilityLabel="Actualizar"
                  hitSlop={8}
                >
                  <Ionicons name="refresh" size={20} color={UI.green} />
                </TouchableOpacity>
              )}
            </View>

            {/* CATEGORÍAS */}
            <View style={styles.segment}>
              {CATEGORIAS.map((c) => {
                const activo = categoria === c.id;
                return (
                  <TouchableOpacity
                    key={c.id}
                    style={[styles.segmentItem, activo && styles.segmentActive]}
                    onPress={() => setCategoria(c.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: activo }}
                  >
                    <Text
                      style={[styles.segmentText, activo && styles.segmentTextActive]}
                      numberOfLines={1}
                    >
                      {c.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.listHead}>
              <Text style={styles.section}>
                {cargando ? "Cargando…" : `${resultados.length} meliponarios`}
              </Text>

              <View style={styles.sort}>
                <Ionicons name="swap-vertical" size={15} color={UI.gray} />
                {ORDENES.map((o) => (
                  <TouchableOpacity
                    key={o.id}
                    onPress={() => setOrden(o.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: orden === o.id }}
                  >
                    <Text
                      style={[styles.sortText, orden === o.id && styles.sortActive]}
                    >
                      {o.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {cargando && (
              <ActivityIndicator color={UI.green} style={{ marginVertical: 24 }} />
            )}

            {!!error && (
              <View style={styles.error}>
                <Ionicons name="alert-circle-outline" size={18} color="#A33232" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}
          </>
        }
        ListEmptyComponent={
          !cargando && !error ? (
            <View style={styles.empty}>
              <BeeIcon name="abeja" size={44} color={UI.gray} />
              <Text style={styles.emptyTitle}>Sin resultados</Text>
              <Text style={styles.emptyText}>
                No encontramos meliponarios públicos con esta búsqueda.
              </Text>
            </View>
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: UI.cream,
  },
  content: {
    paddingBottom: 110,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 20,
    marginTop: -27,
    height: 54,
    paddingHorizontal: 18,
    borderRadius: 27,
    backgroundColor: "white",
    boxShadow: UI.shadowStrong,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    color: UI.text,
  },
  segment: {
    flexDirection: "row",
    gap: 4,
    marginHorizontal: 20,
    marginTop: 16,
    padding: 4,
    borderRadius: 18,
    backgroundColor: "#EFECE2",
  },
  segmentItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    height: 36,
    paddingHorizontal: 4,
    borderRadius: 14,
  },
  segmentActive: {
    backgroundColor: "white",
    boxShadow: UI.shadow,
  },
  segmentText: {
    color: UI.gray,
    fontSize: 12,
    fontWeight: "800",
  },
  segmentTextActive: {
    color: UI.green,
  },
  listHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginHorizontal: 20,
    marginTop: 22,
    marginBottom: 12,
  },
  section: {
    color: UI.green,
    fontSize: 20,
    fontWeight: "900",
  },
  sort: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  sortText: {
    color: UI.gray,
    fontSize: 13,
    fontWeight: "700",
  },
  sortActive: {
    color: UI.action,
    fontWeight: "900",
    textDecorationLine: "underline",
  },
  cardWrap: {
    marginHorizontal: 20,
  },
  error: {
    flexDirection: "row",
    gap: 8,
    marginHorizontal: 20,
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
    gap: 6,
    padding: 32,
  },
  emptyTitle: {
    color: UI.green,
    fontSize: 17,
    fontWeight: "900",
  },
  emptyText: {
    color: UI.gray,
    textAlign: "center",
  },
});
