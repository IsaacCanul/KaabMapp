import "react-native-url-polyfill/auto";

import AsyncStorage
  from "@react-native-async-storage/async-storage";

import {
  AppState,
  Platform,
} from "react-native";

import {
  createClient,
} from "@supabase/supabase-js";

import { fetchSinConexion } from "./redSinConexion";

const supabaseUrl =
  process.env.EXPO_PUBLIC_SUPABASE_URL;

const supabasePublishableKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl) {
  throw new Error(
    "Falta EXPO_PUBLIC_SUPABASE_URL en .env"
  );
}

if (!supabasePublishableKey) {
  throw new Error(
    "Falta EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY en .env"
  );
}

/*
 * Diagnóstico temporal.
 * No imprime la clave completa.
 */
console.log(
  "CONFIG SUPABASE:",
  {
    url: supabaseUrl,

    inicio:
      supabasePublishableKey.slice(
        0,
        15
      ),

    final:
      supabasePublishableKey.slice(
        -6
      ),

    longitud:
      supabasePublishableKey.length,
  }
);

export const supabase =
  createClient(
    supabaseUrl,
    supabasePublishableKey,
    {
      // Copias locales de las consultas y mensajes claros sin señal.
      global: {
        fetch: fetchSinConexion,
      },

      auth: {
        storage:
          AsyncStorage,

        autoRefreshToken:
          true,

        persistSession:
          true,

        detectSessionInUrl:
          false,
      },
    }
  );

if (
  Platform.OS !== "web"
) {
  AppState.addEventListener(
    "change",
    (state) => {
      if (
        state === "active"
      ) {
        supabase.auth
          .startAutoRefresh();
      } else {
        supabase.auth
          .stopAutoRefresh();
      }
    }
  );
}

/*
 * Sesión con respaldo para usar la app sin conexión.
 *
 * Si el token ya venció y no hay señal para renovarlo, Supabase
 * responde "sin sesión" aunque la sesión siga guardada en el teléfono
 * (se renueva sola al volver la señal). En ese caso se usa la copia
 * guardada para saber quién es el usuario: mostrar sus registros
 * guardados, sus datos en caché y llenar registros sin conexión.
 * Mismo formato que supabase.auth.getSession().
 */
export async function getSesionConRespaldo() {
  const resultado = await supabase.auth.getSession();
  if (resultado?.data?.session) return resultado;

  try {
    const texto = await AsyncStorage.getItem(supabase.auth.storageKey);
    const guardada = texto ? JSON.parse(texto) : null;
    if (guardada?.user?.id && guardada?.refresh_token) {
      return { data: { session: guardada }, error: null };
    }
  } catch {
    // Sin copia utilizable.
  }
  return resultado;
}
