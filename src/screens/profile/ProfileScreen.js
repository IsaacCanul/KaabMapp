
import React, {
  useCallback,
  useMemo,
  useState,
} from "react";

import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import {
  useFocusEffect,
} from "@react-navigation/native";

import * as ImagePicker
  from "expo-image-picker";

import * as ImageManipulator
  from "expo-image-manipulator";

import {
  Ionicons,
} from "@expo/vector-icons";

import {
  useAuth,
} from "../../context/AuthContext";

import {
  getMyProfileRequest,
  updateMyProfileRequest,
} from "../../services/profileApi";

import {
  obtenerFotoPerfil,
  subirFotoPerfil,
} from "../../services/profilePhotoStorage";

import {
  styles,
} from "./ProfileScreen.styles";

import {
  COLORS,
} from "../../theme/colors";

import BeeIcon from "../../components/BeeIcons";
import { UI } from "../../components/ModernHeader";


/* =========================================
   CONFIGURACIÓN DE ROLES
========================================= */

const ROL_TRABAJADOR_CAMPO = 4;


/* =========================================
   PERFIL VACÍO
========================================= */

const EMPTY_PROFILE = {
  nombre: "",
  apellidos: "",
  correo: "",
  telefono: "",
  ubicacion: "",
  foto: null,
};


/* =========================================
   MOSTRAR AVISOS
========================================= */

function aviso(titulo, mensaje) {
  if (Platform.OS === "web") {
    globalThis.alert?.(
      `${titulo}\n\n${mensaje}`
    );
  } else {
    Alert.alert(titulo, mensaje);
  }
}


/* =========================================
   MOSTRAR CONFIRMACIÓN
========================================= */

function confirmar(titulo, mensaje) {
  if (Platform.OS === "web") {
    return Promise.resolve(
      Boolean(
        globalThis.confirm?.(
          `${titulo}\n\n${mensaje}`
        )
      )
    );
  }

  return new Promise((resolve) => {
    Alert.alert(
      titulo,
      mensaje,
      [
        {
          text: "Cancelar",
          style: "cancel",
          onPress: () => resolve(false),
        },
        {
          text: "Cerrar sesión",
          style: "destructive",
          onPress: () => resolve(true),
        },
      ],
      {
        cancelable: true,
        onDismiss: () => resolve(false),
      }
    );
  });
}


/* =========================================
   IDENTIFICAR TRABAJADOR
========================================= */

function esRolTrabajador(rolId, rolNombre) {
  if (Number(rolId) === ROL_TRABAJADOR_CAMPO) {
    return true;
  }

  const nombre = String(
    rolNombre ?? ""
  )
    .toLowerCase()
    .trim()
    .replace(/_/g, " ");

  return [
    "trabajador",
    "trabajador de campo",
    "field worker",
  ].includes(nombre);
}


/* =========================================
   PANTALLA PERFIL
========================================= */

export default function ProfileScreen({
  navigation,
}) {
  const insets = useSafeAreaInsets();

  const {
    user,
    perfil,
    profile: perfilContexto,
    logout,
    refreshProfile,
  } = useAuth();

  const [profile, setProfile] = useState(
    EMPTY_PROFILE
  );

  const [
    originalProfile,
    setOriginalProfile,
  ] = useState(
    EMPTY_PROFILE
  );

  const [
    rolServidor,
    setRolServidor,
  ] = useState(null);

  const [
    nombreRolServidor,
    setNombreRolServidor,
  ] = useState("");

  const [loading, setLoading] =
    useState(true);

  const [isEditing, setIsEditing] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  const [
    uploadingPhoto,
    setUploadingPhoto,
  ] = useState(false);

  const [
    loggingOut,
    setLoggingOut,
  ] = useState(false);

  const [error, setError] =
    useState("");


  /* =========================================
     DETECTAR ROL REAL
  ========================================= */

  const rolId =
    perfil?.rol_id ??
    perfilContexto?.rol_id ??
    rolServidor ??
    user?.app_metadata?.rol_id ??
    null;

  const rolNombre =
    perfil?.rol?.nombre ??
    perfil?.rol_nombre ??
    perfilContexto?.rol?.nombre ??
    perfilContexto?.rol_nombre ??
    nombreRolServidor ??
    "";

  const isFieldWorker = esRolTrabajador(
    rolId,
    rolNombre
  );

  // Coordinador de campo (rol 3): su trabajo está en la pestaña Coordinación.
  const isCoordinator = Number(rolId) === 3;


  /* =========================================
     CARGAR PERFIL
  ========================================= */

  const loadProfile = useCallback(
    async () => {
      if (!user?.id) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");

        const serverProfile =
          await getMyProfileRequest();

        // Foto guardada en el backend (o la copia del teléfono sin conexión).
        const storedPhoto =
          await obtenerFotoPerfil(
            user.id,
            serverProfile?.fotoPerfilStorage
          );

        const loaded = {
          nombre:
            serverProfile?.nombre ?? "",

          apellidos:
            serverProfile?.apellidos ?? "",

          correo:
            serverProfile?.correo ??
            user?.email ??
            "",

          telefono:
            serverProfile?.telefono ?? "",

          ubicacion:
            serverProfile?.ubicacion ?? "",

          foto:
            storedPhoto ?? null,
        };

        setProfile(loaded);
        setOriginalProfile(loaded);

        // Respaldo del rol cuando todavía
        // no se encuentra en AuthContext.
        setRolServidor(
          serverProfile?.rol_id ??
          serverProfile?.role_id ??
          serverProfile?.rol?.id ??
          null
        );

        setNombreRolServidor(
          serverProfile?.rol?.nombre ??
          serverProfile?.rol_nombre ??
          ""
        );

      } catch (err) {
        console.error(
          "ERROR CARGANDO PERFIL:",
          err
        );

        setError(
          err?.message ??
          "No se pudo cargar tu perfil."
        );
      } finally {
        setLoading(false);
      }
    },
    [user?.id, user?.email]
  );


  useFocusEffect(
    useCallback(() => {
      loadProfile();
    }, [loadProfile])
  );


  /* =========================================
     NOMBRE COMPLETO
  ========================================= */

  const fullName = useMemo(
    () =>
      [
        profile.nombre,
        profile.apellidos,
      ]
        .filter(Boolean)
        .join(" "),
    [
      profile.nombre,
      profile.apellidos,
    ]
  );


  /* =========================================
     CAMBIAR DATOS
  ========================================= */

  const handleChange = (key, value) => {
    setProfile((current) => ({
      ...current,
      [key]: value,
    }));
  };


  /* =========================================
     FOTO DE PERFIL
  ========================================= */

  const handlePickImage = async () => {
    if (
      !user?.id ||
      uploadingPhoto
    ) {
      return;
    }

    try {
      setUploadingPhoto(true);

      if (Platform.OS !== "web") {
        const permission =
          await ImagePicker
            .requestMediaLibraryPermissionsAsync();

        if (!permission.granted) {
          aviso(
            "Permiso requerido",
            "Necesitamos permiso para acceder a tus fotografías."
          );

          return;
        }
      }

      const result =
        await ImagePicker
          .launchImageLibraryAsync({
            mediaTypes: ["images"],
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.75,
          });

      if (
        result.canceled ||
        !result.assets?.length
      ) {
        return;
      }

      const asset = result.assets[0];

      const processed =
        await ImageManipulator.manipulateAsync(
          asset.uri,
          [
            {
              resize: {
                width: 512,
                height: 512,
              },
            },
          ],
          {
            compress: 0.7,
            format:
              ImageManipulator.SaveFormat.JPEG,
            base64: Platform.OS === "web",
          }
        );

      const persistentPhoto =
        await subirFotoPerfil(
          user.id,
          {
            uri: processed.uri,
            base64:
              processed.base64 ?? null,
            mimeType: "image/jpeg",
          }
        );

      setProfile((current) => ({
        ...current,
        foto: persistentPhoto,
      }));

      setOriginalProfile((current) => ({
        ...current,
        foto: persistentPhoto,
      }));

      aviso(
        "Foto actualizada",
        "Tu foto de perfil quedó guardada."
      );
    } catch (err) {
      console.error(
        "ERROR FOTO PERFIL:",
        err
      );

      aviso(
        "Error",
        err?.message ??
        "No se pudo guardar la fotografía."
      );
    } finally {
      setUploadingPhoto(false);
    }
  };


  /* =========================================
     ACTIVAR EDICIÓN
  ========================================= */

  const handleToggleEdit = () => {
    setError("");
    setIsEditing(true);
  };


  /* =========================================
     CANCELAR EDICIÓN
  ========================================= */

  const handleCancel = () => {
    setProfile(originalProfile);
    setError("");
    setIsEditing(false);
  };


  /* =========================================
     GUARDAR PERFIL
  ========================================= */

  const handleSave = async () => {
    if (saving) {
      return;
    }

    try {
      setSaving(true);
      setError("");

      const result =
        await updateMyProfileRequest({
          nombre:
            profile.nombre,

          apellidos:
            profile.apellidos,

          correo:
            profile.correo,

          telefono:
            profile.telefono,

          ubicacion:
            profile.ubicacion,
        });

      const updated = {
        ...profile,

        nombre:
          result.nombre ??
          profile.nombre,

        apellidos:
          result.apellidos ??
          profile.apellidos,

        telefono:
          result.telefono ??
          profile.telefono,

        correo:
          result.correo ??
          profile.correo,

        ubicacion:
          result.ubicacion ??
          profile.ubicacion,
      };

      setProfile(updated);
      setOriginalProfile(updated);

      if (
        typeof refreshProfile === "function"
      ) {
        await refreshProfile();
      }

      setIsEditing(false);

      aviso(
        "Perfil actualizado",
        result.emailChanged
          ? "Tus datos se guardaron. Revisa tu correo para confirmar el cambio."
          : "Tus datos se guardaron correctamente."
      );
    } catch (err) {
      console.error(
        "ERROR GUARDANDO PERFIL:",
        err
      );

      setError(
        err?.message ??
        "No se pudieron guardar los cambios."
      );
    } finally {
      setSaving(false);
    }
  };


  /* =========================================
     IR A MIS INSPECCIONES
  ========================================= */

  const irAMisInspecciones = () => {
    const tabs = navigation.getParent();

    const rutas =
      tabs?.getState?.()?.routeNames ?? [];

    if (
      rutas.includes("Mis inspecciones")
    ) {
      tabs.navigate("Mis inspecciones");
    } else {
      aviso(
        "Navegación",
        "No se encontró la pestaña Mis inspecciones."
      );
    }
  };


  /* =========================================
     IR A MIS MELIPONARIOS
  ========================================= */

  const irAMisMeliponarios = () => {
    if (isFieldWorker) {
      return;
    }

    navigation.getParent()?.navigate(
      "Mis registros",
      {
        screen: "MyMeliponarios",
      }
    );
  };


  /* =========================================
     CERRAR SESIÓN
  ========================================= */

  const handleLogout = async () => {
    if (loggingOut) {
      return;
    }

    const ok = await confirmar(
      "Cerrar sesión",
      "¿Deseas cerrar tu sesión?"
    );

    if (!ok) {
      return;
    }

    try {
      setLoggingOut(true);
      await logout();
    } catch (err) {
      console.error(
        "ERROR CERRANDO SESIÓN:",
        err
      );

      aviso(
        "Error",
        "No se pudo cerrar la sesión."
      );
    } finally {
      setLoggingOut(false);
    }
  };


  /* =========================================
     RENDERIZAR CAMPOS
  ========================================= */

  const renderField = ({
    label,
    value,
    keyName,
    icon,
    keyboardType = "default",
    autoCapitalize = "sentences",
    editable = true,
    last = false,
  }) => (
    <View style={[styles.fieldRow, last && styles.fieldRowLast]}>
      <View style={styles.fieldIcon}>
        <Ionicons name={icon} size={18} color={UI.action} />
      </View>

      <View style={styles.fieldBody}>
        <Text style={styles.fieldLabel}>{label}</Text>

        {isEditing && editable ? (
          <TextInput
            style={styles.input}
            value={value}
            onChangeText={(text) => handleChange(keyName, text)}
            keyboardType={keyboardType}
            autoCapitalize={autoCapitalize}
            placeholder={`Ingresa ${label.toLowerCase()}`}
            placeholderTextColor={COLORS.gray2}
          />
        ) : (
          <Text style={[styles.fieldValue, !value && styles.fieldEmpty]}>
            {value || "Sin agregar"}
          </Text>
        )}
      </View>
    </View>
  );

  const herramienta = ({ icon, color, title, subtitle, onPress }) => (
    <TouchableOpacity
      key={title}
      style={styles.tool}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
    >
      <View style={[styles.toolIcon, { backgroundColor: `${color}1F` }]}>
        <BeeIcon name={icon} size={30} color={color} />
      </View>
      <Text style={styles.toolTitle}>{title}</Text>
      <Text style={styles.toolSubtitle}>{subtitle}</Text>
      <View style={styles.toolArrow}>
        <Ionicons name="arrow-forward" size={15} color={UI.action} />
      </View>
    </TouchableOpacity>
  );


  /* =========================================
     CARGANDO
  ========================================= */

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingScreen} edges={["top"]}>
        <ActivityIndicator size="large" color={UI.green} />
        <Text style={styles.loadingText}>Cargando perfil...</Text>
      </SafeAreaView>
    );
  }

  const iniciales =
    `${profile.nombre?.[0] ?? ""}${profile.apellidos?.[0] ?? ""}`.toUpperCase();


  /* =========================================
     PANTALLA
  ========================================= */

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ===================================
            CABECERA VERDE CON FOTO
        =================================== */}

        <View style={[styles.hero, { paddingTop: insets.top + 14 }]}>
          <Text style={styles.heroLabel}>Mi cuenta</Text>

          <TouchableOpacity
            style={styles.avatarWrap}
            onPress={handlePickImage}
            disabled={uploadingPhoto}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Cambiar foto de perfil"
          >
            {profile.foto ? (
              <Image source={{ uri: profile.foto }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]}>
                {iniciales ? (
                  <Text style={styles.initials}>{iniciales}</Text>
                ) : (
                  <BeeIcon name="abeja" size={46} color={UI.action} />
                )}
              </View>
            )}

            <View style={styles.avatarEditBadge}>
              {uploadingPhoto ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <Ionicons name="camera" size={15} color="white" />
              )}
            </View>
          </TouchableOpacity>

          <Text style={styles.nameText}>{fullName || "Sin nombre"}</Text>

          <View style={styles.heroChips}>
            <View style={styles.heroChip}>
              <BeeIcon
                name={isFieldWorker ? "lupa" : "jobon"}
                size={15}
                color="white"
              />
              <Text style={styles.heroChipText}>
                {isCoordinator ? "Coordinador de campo" : isFieldWorker ? "Trabajador de campo" : "Productor"}
              </Text>
            </View>

            <View style={styles.heroChip}>
              <BeeIcon name="pin" size={15} color="white" />
              <Text style={styles.heroChipText} numberOfLines={1}>
                {profile.ubicacion || "Yucatán"}
              </Text>
            </View>
          </View>
        </View>

        {/* ===================================
            ACCIONES FLOTANTES
        =================================== */}

        <View style={styles.actionsCard}>
          <TouchableOpacity
            style={[styles.actionItem, uploadingPhoto && styles.buttonDisabled]}
            onPress={handlePickImage}
            disabled={uploadingPhoto}
            accessibilityRole="button"
          >
            <Ionicons name="image-outline" size={20} color={UI.action} />
            <Text style={styles.actionText}>
              {uploadingPhoto
                ? "Guardando..."
                : profile.foto
                  ? "Cambiar foto"
                  : "Subir foto"}
            </Text>
          </TouchableOpacity>

          <View style={styles.actionDivider} />

          <TouchableOpacity
            style={styles.actionItem}
            onPress={isEditing ? handleCancel : handleToggleEdit}
            disabled={saving}
            accessibilityRole="button"
          >
            <Ionicons
              name={isEditing ? "close-outline" : "create-outline"}
              size={20}
              color={UI.action}
            />
            <Text style={styles.actionText}>
              {isEditing ? "Cancelar" : "Editar perfil"}
            </Text>
          </TouchableOpacity>
        </View>

        {/* ===================================
            ERRORES
        =================================== */}

        {!!error && (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={20} color="#B42318" />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {/* ===================================
            DATOS PERSONALES
        =================================== */}

        <Text style={styles.sectionTitle}>Datos personales</Text>

        <View style={[styles.infoCard, isEditing && styles.infoCardEditing]}>
          {renderField({
            label: "Nombre",
            value: profile.nombre,
            keyName: "nombre",
            icon: "person-outline",
          })}

          {renderField({
            label: "Apellidos",
            value: profile.apellidos,
            keyName: "apellidos",
            icon: "people-outline",
          })}

          {renderField({
            label: "Correo",
            value: profile.correo,
            keyName: "correo",
            icon: "mail-outline",
            keyboardType: "email-address",
            autoCapitalize: "none",
          })}

          {renderField({
            label: "Teléfono",
            value: profile.telefono,
            keyName: "telefono",
            icon: "call-outline",
            keyboardType: "phone-pad",
          })}

          {renderField({
            label: "Ubicación",
            value: profile.ubicacion,
            keyName: "ubicacion",
            icon: "location-outline",
            last: true,
          })}
        </View>

        {isEditing && (
          <View style={styles.editActionsRow}>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={handleCancel}
              disabled={saving}
            >
              <Text style={styles.cancelButtonText}>Cancelar</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.saveButton, saving && styles.buttonDisabled]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={styles.saveButtonText}>Guardar cambios</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* ===================================
            HERRAMIENTAS SEGÚN EL ROL
        =================================== */}

        <Text style={styles.sectionTitle}>
          {isFieldWorker || isCoordinator ? "Trabajo de campo" : "Mis herramientas"}
        </Text>

        <View style={styles.toolsGrid}>
          {isCoordinator
            ? [
                herramienta({
                  icon: "panal",
                  color: UI.action,
                  title: "Coordinación",
                  subtitle: "Visitas, revisiones técnicas y grupos",
                  onPress: () => navigation.getParent()?.navigate("Coordinación"),
                }),
                herramienta({
                  icon: "visita",
                  color: UI.honey,
                  title: "Reportes",
                  subtitle: "Dashboard y PDF de coordinación",
                  onPress: () => navigation.navigate("Dashboard", { rol: "coordinador" }),
                }),
              ]
            : isFieldWorker
            ? [
                herramienta({
                  icon: "lupa",
                  color: UI.action,
                  title: "Mis inspecciones",
                  subtitle: "Meliponarios asignados y visitas técnicas",
                  onPress: irAMisInspecciones,
                }),
                herramienta({
                  icon: "visita",
                  color: UI.honey,
                  title: "Reportes",
                  subtitle: "Dashboard y PDF de tu actividad",
                  onPress: () => navigation.navigate("Dashboard", { rol: "trabajador" }),
                }),
              ]
            : [
                herramienta({
                  icon: "jobon",
                  color: UI.action,
                  title: "Mis meliponarios",
                  subtitle: "Ver y administrar registros",
                  onPress: irAMisMeliponarios,
                }),
                herramienta({
                  icon: "frasco",
                  color: UI.honey,
                  title: "Mis productos",
                  subtitle: "Miel, propóleo y más",
                  onPress: () => navigation.navigate("Products"),
                }),
                herramienta({
                  icon: "panal",
                  color: UI.action,
                  title: "Reportes",
                  subtitle: "Dashboard y PDF de tus meliponarios",
                  onPress: () => navigation.navigate("Dashboard", { rol: "cliente" }),
                }),
              ]}
        </View>

        {/* ===================================
            AYUDA Y SOPORTE
        =================================== */}

        <TouchableOpacity
          style={styles.helpButton}
          onPress={() => navigation.navigate("Help")}
          accessibilityRole="button"
        >
          <View style={styles.helpIcon}>
            <Ionicons name="help-buoy-outline" size={22} color={UI.action} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.helpTitle}>Ayuda y soporte</Text>
            <Text style={styles.helpText}>Cómo funciona la app y cómo contactarnos</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={UI.gray} />
        </TouchableOpacity>

        {/* ===================================
            CERRAR SESIÓN
        =================================== */}

        <TouchableOpacity
          style={[styles.logoutButton, loggingOut && styles.buttonDisabled]}
          onPress={handleLogout}
          disabled={loggingOut}
        >
          {loggingOut ? (
            <ActivityIndicator color="#C83A2A" />
          ) : (
            <>
              <Ionicons name="log-out-outline" size={20} color="#C83A2A" />
              <Text style={styles.logoutText}>Cerrar sesión</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}
