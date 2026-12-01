import React, {
  useEffect,
} from "react";

import NetInfo
  from "@react-native-community/netinfo";

import {
  useAuth,
} from "./AuthContext";

import {
  syncPendingRegistrations,
} from "../services/registrationSync";

import {
  precargarCatalogoUbicaciones,
} from "../services/ubicacionesApi";

import {
  getEspeciesRequest,
} from "../services/especiesApi";

import {
  listarCatalogoProductosRequest,
} from "../services/meliponarioClienteApi";

// Catálogos que usa el registro; al consultarlos con señal quedan
// guardados en el teléfono para registrar sin conexión.
function precargarCatalogos() {
  return Promise.allSettled([
    precargarCatalogoUbicaciones(),
    getEspeciesRequest(),
    listarCatalogoProductosRequest(),
  ]).then((r) =>
    r
      .filter((x) => x.status === "rejected")
      .forEach((x) => console.warn("ERROR CATÁLOGO SIN CONEXIÓN:", x.reason?.message))
  );
}


export default function SyncProvider({
  children,
}) {
  const { user } = useAuth();

  useEffect(() => {
    if (!user?.id) {
      return;
    }

    let active = true;

    const synchronizeIfOnline = (state) => {
      if (!active) {
        return;
      }

      if (
        state.isConnected === true &&
        state.isInternetReachable !== false
      ) {
        // Municipios, localidades, especies y productos para
        // registrar sin conexión.
        precargarCatalogos();

        syncPendingRegistrations().catch(
          (error) => {
            console.warn(
              "ERROR SINCRONIZACIÓN:",
              error?.message
            );
          }
        );
      }
    };

    NetInfo.fetch()
      .then(synchronizeIfOnline)
      .catch(console.warn);

    const unsubscribe =
      NetInfo.addEventListener(
        synchronizeIfOnline
      );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [user?.id]);

  return <>{children}</>;
}