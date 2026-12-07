import React, { useEffect } from "react";
import { StyleSheet, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";

/*
 * Botón para escuchar el zumbido de una especie (audio subido por el
 * administrador). Solo suena uno a la vez.
 */

let sonandoAhora = null;

export default function AudioEspecie({ uri, nombre, compacto = false, style }) {
  const player = useAudioPlayer(uri ? { uri } : null);
  const estado = useAudioPlayerStatus(player);

  // Al terminar, regresa al inicio para poder escucharlo otra vez.
  useEffect(() => {
    if (estado?.didJustFinish) {
      player.seekTo(0).catch(() => {});
      if (sonandoAhora === player) sonandoAhora = null;
    }
  }, [estado?.didJustFinish, player]);

  useEffect(
    () => () => {
      if (sonandoAhora === player) sonandoAhora = null;
    },
    [player]
  );

  if (!uri) return null;

  const sonando = Boolean(estado?.playing);
  const cargando = !estado?.isLoaded;

  const alternar = () => {
    try {
      if (sonando) {
        player.pause();
        return;
      }
      if (sonandoAhora && sonandoAhora !== player) {
        try {
          sonandoAhora.pause();
        } catch {}
      }
      sonandoAhora = player;
      player.play();
    } catch (e) {
      console.warn("AUDIO ESPECIE:", e?.message);
    }
  };

  return (
    <TouchableOpacity
      style={[styles.boton, compacto && styles.compacto, sonando && styles.activo, style]}
      onPress={alternar}
      disabled={cargando}
      accessibilityRole="button"
      accessibilityLabel={
        sonando ? `Detener zumbido de ${nombre ?? "la especie"}` : `Escuchar zumbido de ${nombre ?? "la especie"}`
      }
      activeOpacity={0.85}
    >
      <Ionicons
        name={sonando ? "pause" : "musical-notes-outline"}
        size={compacto ? 16 : 18}
        color={sonando ? "#FFFFFF" : "#0B5A3D"}
      />
      {!compacto ? (
        <Text style={[styles.texto, sonando && styles.textoActivo]}>
          {cargando ? "Cargando…" : sonando ? "Detener" : "Zumbido"}
        </Text>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  boton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#EAF4E9",
  },
  compacto: {
    width: 38,
    height: 38,
    paddingHorizontal: 0,
    paddingVertical: 0,
    justifyContent: "center",
    alignSelf: "auto",
  },
  activo: {
    backgroundColor: "#0B5A3D",
  },
  texto: {
    color: "#0B5A3D",
    fontSize: 13,
    fontWeight: "800",
  },
  textoActivo: {
    color: "#FFFFFF",
  },
});
