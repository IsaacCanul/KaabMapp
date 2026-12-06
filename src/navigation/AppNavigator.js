import React, { useEffect } from "react";
import SyncProvider from "../context/SyncProvider";
import AvisoSinConexion from "../components/AvisoSinConexion";

import * as Linking
  from "expo-linking";

import {
  NavigationContainer,
  getStateFromPath,
} from "@react-navigation/native";

import {
  createNativeStackNavigator,
} from "@react-navigation/native-stack";

import MainTabs
  from "./MainTabs";

import AuthStack
  from "./AuthStack";

import {
  navigationRef,
} from "./navigationRef";

import {
  escucharToquesPush,
} from "../services/pushNotifications";

import BienvenidaLoginModal
  from "../components/BienvenidaLoginModal";


const Root =
  createNativeStackNavigator();


const linking = {
  // Supabase regresa los datos del enlace de recuperación en el
  // fragmento (#access_token=…). Se quita para encontrar la pantalla;
  // ResetPassword lee el enlace completo con expo-linking.
  getStateFromPath: (path, options) =>
    getStateFromPath(String(path).split("#")[0], options),

  prefixes: [
    Linking.createURL("/"),
    "kaabmap://",
  ],

  config: {
    screens: {
      MainApp: "",

      Auth: {
        screens: {
          Login:
            "login",

          Register:
            "register",

          ResetPassword:
            "reset-password",

          EmailVerificationPending:
            "email-verification-pending",

          EmailVerified:
            "email-confirmed",
        },
      },
    },
  },
};


export default function AppNavigator() {
  // Al tocar una notificación push, abrir la pestaña que indica.
  useEffect(
    () =>
      escucharToquesPush((datos) => {
        if (!navigationRef.isReady()) return;
        navigationRef.navigate("MainApp", {
          screen: datos.tab,
          params: datos.screen
            ? { screen: datos.screen, params: datos.params }
            : undefined,
        });
      }),
    []
  );

  return (
    <NavigationContainer
      ref={
        navigationRef
      }
      linking={
        linking
      }
    >
      <Root.Navigator
        initialRouteName="MainApp"
        screenOptions={{
          headerShown:
            false,
        }}
      >
        <Root.Screen
          name="MainApp"
          component={
            MainTabs
          }
        />

        <Root.Screen
          name="Auth"
          component={
            AuthStack
          }
        />
      </Root.Navigator>

      {/* Invitación a iniciar sesión (una sola vez, sin cuenta). */}
      <BienvenidaLoginModal />

      {/* Sube los registros guardados sin conexión al volver la señal. */}
      <SyncProvider />
      <AvisoSinConexion />
    </NavigationContainer>
  );
}