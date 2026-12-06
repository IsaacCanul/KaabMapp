import React, { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Icono } from "./BeeIcons";
import useAltoTeclado from "../hooks/useAltoTeclado";

const C = {
  green: "#06492E",
  action: "#075A3D",
  soft: "#E7F0E8",
  border: "#E6E1D5",
  gray: "#747A76",
};

function normalizar(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/*
 * Filtro desplegable: un campo compacto que muestra la opción elegida
 * y, al tocarlo, abre una lista para escoger otra.
 * options: [{ value, label }]. Con muchas opciones aparece un buscador.
 */
export default function FilterSelect({
  label,
  value,
  options,
  onChange,
  icon,
  disabled = false,
  style,
  variant = "field",
  note,
  searchable,
}) {
  const insets = useSafeAreaInsets();
  // La lista sube sobre el teclado al escribir en el buscador.
  const altoTeclado = useAltoTeclado();
  const [abierto, setAbierto] = useState(false);
  const [buscar, setBuscar] = useState("");

  const elegida = options.find((o) => o.value === value) ?? options[0];
  const activo = Boolean(options[0]) && value !== options[0].value;
  const conBuscador = searchable ?? options.length > 8;

  const visibles = useMemo(() => {
    const q = normalizar(buscar);
    if (!q) return options;
    return options.filter((o) => normalizar(o.label).includes(q));
  }, [options, buscar]);

  const cerrar = () => {
    setAbierto(false);
    setBuscar("");
  };

  const elegir = (opcion) => {
    cerrar();
    if (opcion.value !== value) onChange(opcion.value);
  };

  const disparador = variant === "pill" ? (
    <TouchableOpacity
      style={[s.pill, activo && s.pillActive, disabled && s.fieldDisabled, style]}
      onPress={() => setAbierto(true)}
      disabled={disabled}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${elegida?.label ?? ""}`}
      accessibilityHint="Abre la lista de opciones"
    >
      {icon ? (
        <Icono name={icon} size={17} color={activo ? "white" : C.green} />
      ) : null}
      <Text style={[s.pillText, activo && s.pillTextActive]} numberOfLines={1}>
        {activo ? elegida?.label : label}
      </Text>
      <Ionicons name="chevron-down" size={14} color={activo ? "white" : C.green} />
    </TouchableOpacity>
  ) : null;

  return (
    <>
      {disparador ?? (
      <TouchableOpacity
        style={[s.field, activo && s.fieldActive, disabled && s.fieldDisabled, style]}
        onPress={() => setAbierto(true)}
        disabled={disabled}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${elegida?.label ?? ""}`}
        accessibilityHint="Abre la lista de opciones"
      >
        {icon ? (
          <Icono name={icon} size={18} color={activo ? C.action : C.gray} />
        ) : null}

        <View style={s.fieldText}>
          <Text style={s.caption} numberOfLines={1}>
            {label}
          </Text>
          <Text style={[s.value, activo && s.valueActive]} numberOfLines={1}>
            {elegida?.label ?? ""}
          </Text>
        </View>

        <Ionicons name="chevron-down" size={17} color={C.green} />
      </TouchableOpacity>
      )}

      <Modal visible={abierto} transparent animationType="fade" onRequestClose={cerrar}>
        <Pressable style={[s.backdrop, altoTeclado > 0 && { paddingBottom: altoTeclado }]} onPress={cerrar} accessibilityLabel="Cerrar lista">
          <Pressable
            style={[s.sheet, { paddingBottom: 12 + insets.bottom }]}
            onPress={() => {}}
          >
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>{label}</Text>
              <TouchableOpacity onPress={cerrar} accessibilityLabel="Cerrar" hitSlop={10}>
                <Ionicons name="close" size={24} color={C.green} />
              </TouchableOpacity>
            </View>

            {note ? (
              <View style={s.note}>
                <Ionicons name="information-circle-outline" size={17} color={C.gray} />
                <Text style={s.noteText}>{note}</Text>
              </View>
            ) : null}

            {conBuscador && (
              <View style={s.search}>
                <Ionicons name="search-outline" size={18} color={C.gray} />
                <TextInput
                  style={s.searchInput}
                  value={buscar}
                  onChangeText={setBuscar}
                  placeholder={`Buscar ${label.toLowerCase()}`}
                  placeholderTextColor={C.gray}
                />
              </View>
            )}

            <ScrollView keyboardShouldPersistTaps="handled" style={s.list}>
              {visibles.map((opcion) => {
                const sel = opcion.value === value;
                return (
                  <TouchableOpacity
                    key={String(opcion.value)}
                    style={[s.option, sel && s.optionActive]}
                    onPress={() => elegir(opcion)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: sel }}
                  >
                    <View style={s.optionBody}>
                      <Text style={[s.optionText, sel && s.optionTextActive]}>
                        {opcion.label}
                      </Text>
                      {opcion.sub ? (
                        <Text style={s.optionSub}>{opcion.sub}</Text>
                      ) : null}
                    </View>
                    {typeof opcion.count === "number" && (
                      <Text style={[s.count, opcion.count === 0 && s.countZero]}>
                        {opcion.count}
                      </Text>
                    )}
                    {sel && <Ionicons name="checkmark" size={20} color={C.action} />}
                  </TouchableOpacity>
                );
              })}

              {visibles.length === 0 && (
                <Text style={s.empty}>Sin coincidencias.</Text>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: "white",
  },
  fieldActive: {
    borderColor: C.action,
    backgroundColor: C.soft,
  },
  fieldDisabled: { opacity: 0.5 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    backgroundColor: "white",
    boxShadow: "0px 2px 8px rgba(6, 73, 46, 0.18)",
  },
  pillActive: { backgroundColor: C.action },
  pillText: { color: C.green, fontSize: 13, fontWeight: "700", maxWidth: 150 },
  pillTextActive: { color: "white", fontWeight: "800" },
  fieldText: { flex: 1, minWidth: 0 },
  caption: { color: C.gray, fontSize: 10, fontWeight: "700" },
  value: { color: C.green, fontSize: 13, fontWeight: "700", marginTop: 1 },
  valueActive: { color: C.action, fontWeight: "900" },

  backdrop: {
    flex: 1,
    backgroundColor: "#00000055",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "white",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 14,
    maxHeight: "75%",
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  sheetTitle: { color: C.green, fontSize: 18, fontWeight: "900" },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    paddingHorizontal: 10,
    minHeight: 44,
    marginBottom: 6,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 14, color: C.green },
  list: { flexGrow: 0 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  optionActive: { backgroundColor: C.soft },
  optionBody: { flex: 1, minWidth: 0, paddingVertical: 6 },
  optionText: { color: C.green, fontSize: 15 },
  optionSub: { color: C.gray, fontSize: 12, marginTop: 1 },
  count: {
    minWidth: 26,
    textAlign: "center",
    color: C.action,
    fontSize: 12,
    fontWeight: "800",
    backgroundColor: C.soft,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginHorizontal: 8,
  },
  countZero: { color: C.gray, backgroundColor: "#F3F1EA" },
  note: {
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
    backgroundColor: "#F6F4EC",
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  noteText: { flex: 1, color: C.gray, fontSize: 12, lineHeight: 17 },
  optionTextActive: { fontWeight: "900", color: C.action },
  empty: { color: C.gray, textAlign: "center", paddingVertical: 16 },
});
