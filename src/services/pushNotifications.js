import { Platform } from "react-native";

import Constants from "expo-constants";
import * as Device from "expo-device";

import { supabase } from "../lib/supabase";


/* =====================================================
   NOTIFICACIONES PUSH
   Registra el token de Expo de este teléfono para el usuario con
   sesión (registrar_dispositivo_push). El backend envía la push
   cuando pasa algo importante, por ejemplo cuando un trabajador de
   campo agenda la visita a un meliponario.

   Funciona solo en una build de desarrollo o de producción con
   projectId de EAS. En Expo Go (Android, desde SDK 53), en web o en
   un emulador sin servicios de Google se omite sin romper la app;
   en esos casos el aviso sigue llegando dentro de la app (campana).
===================================================== */

let Notifications = null;

// Se carga solo donde puede funcionar (no en web).
function modulo() {
  if (Platform.OS === "web") return null;
  if (!Notifications) {
    try {
      Notifications = require("expo-notifications");
    } catch {
      return null;
    }
  }
  return Notifications;
}

const enExpoGo = () => Constants.executionEnvironment === "storeClient";

const projectId = () =>
  Constants.easConfig?.projectId ??
  Constants.expoConfig?.extra?.eas?.projectId ??
  null;

let tokenActual = null;

// Cómo se muestra una push con la app abierta.
export function configurarNotificaciones() {
  const N = modulo();
  if (!N || enExpoGo()) return;

  N.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Pide permiso y registra el token del teléfono para el usuario.
 * Regresa el motivo cuando no se puede (para depurar), o null.
 */
export async function registrarPushRequest() {
  const N = modulo();

  if (!N) return "web";
  if (enExpoGo()) return "expo-go";
  if (!Device.isDevice) return "emulador";
  if (!projectId()) return "sin-project-id";

  try {
    // Android 13+: sin canal no aparece la pregunta de permiso.
    if (Platform.OS === "android") {
      await N.setNotificationChannelAsync("default", {
        name: "Avisos de KaabMap",
        importance: N.AndroidImportance.HIGH,
      });
    }

    const { status: actual } = await N.getPermissionsAsync();
    let status = actual;
    if (status !== "granted") {
      ({ status } = await N.requestPermissionsAsync());
    }
    if (status !== "granted") return "sin-permiso";

    const { data: token } = await N.getExpoPushTokenAsync({ projectId: projectId() });
    if (!token) return "sin-token";

    const { error } = await supabase.rpc("registrar_dispositivo_push", {
      p_token: token,
      p_plataforma: Platform.OS,
    });

    if (error) {
      // Backend sin instalar: no es un error para el usuario.
      console.warn("No se registró el token push:", error.message);
      return "backend";
    }

    tokenActual = token;
    return null;
  } catch (e) {
    console.warn("No se pudieron activar las notificaciones push:", e?.message);
    return "error";
  }
}

// Al cerrar sesión: este teléfono deja de recibir las push del usuario.
export async function quitarPushRequest() {
  if (!tokenActual) return;

  try {
    await supabase.rpc("eliminar_dispositivo_push", { p_token: tokenActual });
  } catch {
    // Sin conexión: el backend limpia los tokens que Expo marque inválidos.
  }

  tokenActual = null;
}

/**
 * Al tocar una push, avisa a dónde ir (data.tab / data.screen).
 * Regresa una función para dejar de escuchar.
 */
export function escucharToquesPush(onDestino) {
  const N = modulo();
  if (!N || enExpoGo()) return () => {};

  const sub = N.addNotificationResponseReceivedListener((respuesta) => {
    const datos = respuesta?.notification?.request?.content?.data ?? {};
    if (datos.tab) onDestino(datos);
  });

  return () => sub.remove();
}
