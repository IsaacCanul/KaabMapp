import React, { useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../theme/colors";

/*
 * Campo de texto con etiqueta, ícono opcional y botón a la derecha
 * (por ejemplo, el ojo para mostrar la contraseña).
 * Acepta onToggleSecure o rightIcon + onRightIconPress.
 */
export default function FormInput({
  label,
  icon,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  onToggleSecure,
  rightIcon,
  onRightIconPress,
  keyboardType = "default",
  autoCapitalize,
  multiline = false,
  required = false,
  error,
  ...rest
}) {
  const [enfocado, setEnfocado] = useState(false);

  const iconoDerecho =
    rightIcon ??
    (onToggleSecure ? (secureTextEntry ? "eye-off-outline" : "eye-outline") : null);
  const accionDerecha = onRightIconPress ?? onToggleSecure;

  return (
    <View style={styles.wrapper}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? <Text style={styles.required}> *</Text> : null}
        </Text>
      ) : null}

      <View
        style={[
          styles.inputWrap,
          multiline && styles.multilineWrap,
          enfocado && styles.focused,
          !!error && styles.withError,
        ]}
      >
        {icon ? (
          <Ionicons
            name={icon}
            size={20}
            color={enfocado ? COLORS.primary : COLORS.gray}
            style={styles.icon}
          />
        ) : null}

        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={COLORS.gray2}
          secureTextEntry={secureTextEntry}
          keyboardType={keyboardType}
          autoCapitalize={
            autoCapitalize ??
            (keyboardType === "email-address" ? "none" : "sentences")
          }
          style={[styles.input, multiline && styles.multiline]}
          multiline={multiline}
          onFocus={() => setEnfocado(true)}
          onBlur={() => setEnfocado(false)}
          {...rest}
        />

        {iconoDerecho && accionDerecha ? (
          <TouchableOpacity
            onPress={accionDerecha}
            style={styles.eye}
            accessibilityRole="button"
            accessibilityLabel={secureTextEntry ? "Mostrar contraseña" : "Ocultar contraseña"}
            hitSlop={8}
          >
            <Ionicons name={iconoDerecho} size={21} color={COLORS.gray} />
          </TouchableOpacity>
        ) : null}
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: 14 },
  label: { color: COLORS.text, fontSize: 13, fontWeight: "800", marginBottom: 7 },
  required: { color: COLORS.error },
  inputWrap: {
    minHeight: 54,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: "transparent",
    backgroundColor: "#F4F2EA",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
  },
  focused: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.white,
  },
  withError: {
    borderColor: COLORS.error,
  },
  multilineWrap: { alignItems: "flex-start", minHeight: 110, paddingTop: 12 },
  icon: { marginRight: 10, marginTop: 1 },
  input: { flex: 1, minWidth: 0, color: COLORS.text, fontSize: 15, paddingVertical: 12 },
  multiline: { minHeight: 88, textAlignVertical: "top" },
  eye: { padding: 5 },
  errorText: { color: COLORS.error, fontSize: 12, marginTop: 6 },
});
