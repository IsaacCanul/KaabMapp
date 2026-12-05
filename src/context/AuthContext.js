import AsyncStorage from "@react-native-async-storage/async-storage";
import { limpiarCopiasSinConexion } from "../lib/redSinConexion";
import { subirFotoRegistroPendiente } from "../services/fotoPerfilRegistro";

// Copia del perfil para abrir la app sin señal. Usa el prefijo de las
// copias sin conexión: se borra al cerrar sesión.
const clavePerfil = (id) => `kaabmap:cache:v1:perfil:${id}`;

function guardarPerfilLocal(id, perfil) {
  if (!id || !perfil) return;
  AsyncStorage.setItem(clavePerfil(id), JSON.stringify(perfil)).catch(() => {});
}

async function leerPerfilLocal(id) {
  try {
    const t = await AsyncStorage.getItem(clavePerfil(id));
    return t ? JSON.parse(t) : null;
  } catch {
    return null;
  }
}
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";

import {
  getSesionConRespaldo,
  supabase,
} from "../lib/supabase";

import {
  getProfileRequest,
  loginRequest,
  logoutRequest,
} from "../services/authApi";

import {
  configurarNotificaciones,
  quitarPushRequest,
  registrarPushRequest,
} from "../services/pushNotifications";

configurarNotificaciones();


const AuthContext =
  createContext(null);


export function AuthProvider({
  children,
}) {
  const [
    session,
    setSession,
  ] = useState(null);

  const [
    user,
    setUser,
  ] = useState(null);

  const [
    perfil,
    setPerfil,
  ] = useState(null);

  const [
    loading,
    setLoading,
  ] = useState(true);


  /*
   * Restaurar sesión cuando
   * abre KaabMap.
   */
  useEffect(() => {
    let mounted = true;


    async function restoreSession() {
      try {
        const {
          data,
          error,
        } =
          // Con respaldo: sin señal y con el token vencido se usa la
          // sesión guardada (se renueva sola al volver la conexión).
          await getSesionConRespaldo();

        if (error) {
          throw error;
        }

        const currentSession =
          data?.session ??
          null;

        if (!mounted) {
          return;
        }

        setSession(
          currentSession
        );

        setUser(
          currentSession?.user ??
          null
        );

        if (
          currentSession?.user
        ) {
          try {
            const profile =
              await getProfileRequest(
                currentSession
                  .user.id
              );

            guardarPerfilLocal(currentSession.user.id, profile);

            if (mounted) {
              setPerfil(
                profile
              );
            }
          } catch (error) {
            // Sin señal: se usa el último perfil guardado en el teléfono
            // (nombre y rol), para mostrar las pestañas que corresponden.
            const guardado = await leerPerfilLocal(currentSession.user.id);

            if (!guardado) {
              console.error(
                "Error restaurando perfil:",
                error
              );
            }

            if (mounted) {
              setPerfil(guardado);
            }
          }
        }
      } catch (error) {
        console.error(
          "Error restaurando sesión:",
          error
        );
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }


    restoreSession();


    /*
     * Escuchar cambios en Auth.
     */
    const {
      data: {
        subscription,
      },
    } =
      supabase.auth
        .onAuthStateChange(
          (
            _event,
            newSession
          ) => {
            if (!mounted) {
              return;
            }

            // Sin señal Supabase puede avisar "sin sesión" solo porque
            // no pudo renovar el token; la sesión sigue guardada. Solo
            // un cierre de sesión real la quita de la pantalla.
            if (
              !newSession &&
              _event !== "SIGNED_OUT"
            ) {
              return;
            }

            setSession(
              newSession
            );

            setUser(
              newSession
                ?.user ??
              null
            );

            if (!newSession) {
              setPerfil(null);
            }
          }
        );


    return () => {
      mounted = false;

      subscription
        .unsubscribe();
    };
  }, []);


  /*
   * Notificaciones push: registrar este teléfono cuando hay sesión.
   * Si no se puede (Expo Go, web, sin permiso), se sigue sin push.
   */
  useEffect(() => {
    if (!user?.id) return;
    registrarPushRequest();
    // Foto elegida al crear la cuenta que no se pudo subir en ese momento.
    subirFotoRegistroPendiente(user);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);


  /*
   * Login desde LoginScreen.
   */
  const login =
    async (
      email,
      password
    ) => {
      const result =
        await loginRequest({
          email,
          password,
        });

      setSession(
        result.session
      );

      setUser(
        result.user
      );

      setPerfil(
        result.perfil
      );

      guardarPerfilLocal(result.user?.id, result.perfil);

      return result;
    };


  /*
   * Cerrar sesión.
   */
  const logout =
    async () => {
      await quitarPushRequest();
      await logoutRequest();
      // Las copias sin conexión son de esta cuenta: se borran al salir.
      await limpiarCopiasSinConexion();

      setSession(null);
      setUser(null);
      setPerfil(null);
    };


  /*
   * Recargar perfil manualmente.
   */
  const refreshProfile =
    async () => {
      if (!user?.id) {
        return null;
      }

      const profile =
        await getProfileRequest(
          user.id
        );

      setPerfil(
        profile
      );

      guardarPerfilLocal(user.id, profile);

      return profile;
    };


  const isAuthenticated =
    Boolean(
      session &&
      user &&
      perfil
    );


  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        perfil,

        loading,

        isAuthenticated,

        login,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}


export function useAuth() {
  const context =
    useContext(
      AuthContext
    );

  if (!context) {
    throw new Error(
      "useAuth debe utilizarse dentro de AuthProvider"
    );
  }

  return context;
}