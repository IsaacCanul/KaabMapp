import React, { useEffect } from "react";
import SyncProvider from "../context/SyncProvider";
import AvisoSinConexion from "../components/AvisoSinConexion";

import * as Linking
  from "expo-linking";

import {
  NavigationContainer,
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