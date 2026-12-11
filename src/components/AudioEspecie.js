import React, { useEffect } from "react";
import { ActivityIndicator, Alert, Platform, StyleSheet, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import Svg, { Path } from "react-native-svg";

/*
 * Botón del audio descriptivo de una especie (lo sube el administrador).
 * Va al costado del recuadro de la especie. Solo suena uno a la vez.
 */

const VERDE = "#0B5A3D";
const FONDO = "#EAF4E9";

// El reproductor de iPhone no abre audios OGG/Opus (Android sí).
const esOgg = (uri) => /\.(ogg|oga|opus)(\?|#|$)/i.test(uri ?? "");

let sonandoAhora = null;

// Libro abierto con una bocina: «audio descriptivo».
function IconoAudioDescriptivo({ size = 26, color = VERDE }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      {/* libro */}
      <Path
        d="M4 9.5c5.5-1.6 11-1.2 17 2v24c-6-3.2-11.5-3.6-17-2v-24Z M41 9.5c-5.5-1.6-11-1.2-17 2v12"
        stroke={color}
        strokeWidth={2.6}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <Path
        d="M8.5 15.5h8 M8.5 20.5h8 M8.5 25.5h8 M28 15.5h8.5 M28 20.5h4"
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      {/* bocina */}
      <Path
        d="M25 31h4l6-5v17l-6-5h-4v-7Z"
        stroke={color}
        strokeWidth={2.6}
        strokeLinejoin="round"
      />
      <Path
        d="M39 30.5c1.6 1.8 1.6 5.2 0 7 M42.5 27.5c3.3 3.6 3.3 9.4 0 13"
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export default function AudioEspecie({ uri, nombre, style }) {
  const noDisponible = Platform.OS === "ios" && esOgg(uri);
  const player = useAudioPlayer(uri && !noDisponible ? { uri } : null);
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

  const especie = nombre ?? "la especie";
  const sonando = Boolean(estado?.playing);
  const cargando = !noDisponible && !estado?.isLoaded;

  const alternar = () => {
    if (noDisponible) {
      Alert.alert(
        "Audio no disponible",
        `El audio descriptivo de ${especie} todavía no se puede escuchar en iPhone.`
      );
      return;
    }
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
      style={[styles.boton, sonando && styles.activo, noDisponible && styles.apagado, style]}
      onPress={alternar}
      disabled={cargando}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={
        sonando ? `Detener audio descriptivo de ${especie}` : `Escuchar audio descriptivo de ${especie}`
      }
      accessibilityState={{ disabled: cargando || noDisponible, busy: cargando }}
      activeOpacity={0.85}
    >
      <IconoAudioDescriptivo color={sonando ? "#FFFFFF" : VERDE} />
      {cargando ? (
        <View style={styles.insignia}>
          <ActivityIndicator size="small" color={VERDE} style={styles.girando} />
        </View>
      ) : sonando ? (
        <View style={[styles.insignia, styles.insigniaActiva]}>
          <Ionicons name="pause" size={10} color={VERDE} />
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  boton: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: FONDO,
    alignItems: "center",
    justifyContent: "center",
  },
  activo: {
    backgroundColor: VERDE,
  },
  apagado: {
    opacity: 0.45,
  },
  insignia: {
    position: "absolute",
    right: -4,
    top: -4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 1px 3px rgba(0, 0, 0, 0.2)",
  },
  insigniaActiva: {
    backgroundColor: "#FFFFFF",
  },
  girando: {
    transform: [{ scale: 0.6 }],
  },
});
