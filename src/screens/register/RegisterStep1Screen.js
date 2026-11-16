import React, { useMemo, useState } from "react";
import {
  Alert,
  Image,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { Icono } from "../../components/BeeIcons";

import RegisterLayout from "../../components/RegisterLayout";
import PrimaryButton from "../../components/PrimaryButton";
import InfoBox from "../../components/InfoBox";
import { useMeliponarioDraft } from "../../context/MeliponarioDraftContext";
import { useAuth } from "../../context/AuthContext";
import { COLORS } from "../../theme/colors";
import { styles } from "./RegisterStep1Screen.styles";
import { MAX_FOTOS, MIN_FOTOS } from "../../config/fotos";
import { eliminarImagenRemota } from "../../services/meliponarioRemotePhotos";

// Teléfono de contacto público: 7 a 30 caracteres (regla del backend).
const TELEFONO_VALIDO = /^[0-9+()\-\s]{7,30}$/;

const MAX_IMAGES = MAX_FOTOS;

// Lo que ofrece el meliponario. Define el color del marcador
// y permite mostrarlo en el mapa público una vez aprobado.
const OFERTAS = [
  {
    value: "visitas",
    label: "Visitas",
    help: "Recibe visitantes o recorridos.",
    icon: "bee:visita",
  },
  {
    value: "miel",
    label: "Venta de miel",
    help: "Vende miel u otros productos.",
    icon: "bee:gota",
  },
  {
    value: "ambos",
    label: "Ambas",
    help: "Recibe visitas y vende miel.",
    icon: "bee:panal",
  },
];

function ofertaDesdeDraft(draft) {
  const miel = Boolean(draft?.ofreceVentaMiel);
  const visitas = Boolean(draft?.ofreceVisitas);

  if (miel && visitas) return "ambos";
  if (miel) return "miel";
  if (visitas) return "visitas";

  return null;
}

function aviso(titulo, mensaje) {
  if (Platform.OS === "web") {
    globalThis.alert?.(`${titulo}\n\n${mensaje}`);
  } else {
    Alert.alert(titulo, mensaje);
  }
}

function normalizarFoto(foto) {
  if (typeof foto === "string") {
    const nombre = foto.toLowerCase();

    return {
      uri: foto,
      mimeType:
        nombre.includes("image/png") ||
        nombre.endsWith(".png")
          ? "image/png"
          : nombre.includes("image/webp") ||
              nombre.endsWith(".webp")
            ? "image/webp"
            : "image/jpeg",
    };
  }

  return foto;
}

export default function RegisterStep1Screen({ navigation }) {
  const { draft, updateDraft } = useMeliponarioDraft();
  const { profile, perfil, user } = useAuth();

  const authProfile = profile || perfil || null;

  const responsableNombre = useMemo(() => {
    // Al editar un aprobado, el responsable es el dueño del meliponario
    // (puede editarlo el trabajador de campo que lo aprobó).
    if (draft?.modoEdicion && draft?.responsableNombre) {
      return draft.responsableNombre;
    }

    const nombre =
      authProfile?.nombre?.trim?.() || "";

    const apellidos =
      authProfile?.apellidos?.trim?.() || "";

    const nombreCompleto = `${nombre} ${apellidos}`.trim();

    if (nombreCompleto) return nombreCompleto;

    const metaNombre =
      user?.user_metadata?.nombre || "";

    const metaApellidos =
      user?.user_metadata?.apellidos || "";

    return (
      `${metaNombre} ${metaApellidos}`.trim() ||
      "Usuario"
    );
  }, [authProfile, user, draft?.modoEdicion, draft?.responsableNombre]);

  const [nombre, setNombre] = useState(
    draft?.nombre || ""
  );

  const [descripcion, setDescripcion] = useState(
    draft?.descripcion || ""
  );

  const [imagenes, setImagenes] = useState(
    (
      Array.isArray(draft?.imagenes)
        ? draft.imagenes
        : []
    ).map(normalizarFoto)
  );

  const [oferta, setOferta] = useState(
    ofertaDesdeDraft(draft)
  );

  // Contacto que se mostrará en el mapa público. El teléfono es
  // obligatorio para publicar; el nombre es opcional. Puede ser del
  // responsable, una cooperativa o quien atienda.
  const [telefonoContacto, setTelefonoContacto] = useState(
    draft?.telefonoContacto ??
      (draft?.modoEdicion ? "" : String(authProfile?.telefono ?? ""))
  );

  const [nombreContacto, setNombreContacto] = useState(
    draft?.nombreContacto ?? ""
  );

  // El trabajador de campo no cambia el contacto del dueño.
  const pideContacto = draft?.modoEdicion !== "verificacion";
  const [borrando, setBorrando] = useState(null);

  const suggestedName =
    `Meliponario de ${responsableNombre}`;

  const pickImage = async () => {
    if (imagenes.length >= MAX_IMAGES) {
      aviso(
        "Límite alcanzado",
        `Puedes agregar hasta ${MAX_IMAGES} fotografías.`
      );
      return;
    }

    try {
      const permiso =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permiso.granted) {
        aviso(
          "Permiso requerido",
          "Se requiere acceso a tus fotografías."
        );
        return;
      }

      const resultado =
        await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          allowsEditing: true,
          quality: 0.8,
          aspect: [4, 3],
        });

      if (resultado.canceled) return;

      const asset = resultado.assets?.[0];

      if (!asset?.uri) return;

      const nueva = {
        uri: asset.uri,
        mimeType: asset.mimeType || "image/jpeg",
        fileName: asset.fileName || null,
        descripcion: null,
      };

      setImagenes((anteriores) =>
        [...anteriores, nueva].slice(0, MAX_IMAGES)
      );
    } catch (error) {
      aviso(
        "Fotografía",
        error?.message ||
          "No se pudo seleccionar la imagen."
      );
    }
  };

  const removeImage = async (index) => {
    const foto = imagenes[index];

    // Borrador: una foto ya subida se borra del servidor
    // (eliminar_imagen_meliponario). En una solicitud de cambios o en la
    // verificación solo se marca para retirarla cuando se apruebe.
    if ((foto?.remoteId || foto?.ruta_storage) && !draft?.modoEdicion) {
      if (borrando !== null) return;
      setBorrando(index);

      try {
        await eliminarImagenRemota(foto);
      } catch (error) {
        aviso(
          "No se pudo borrar la fotografía",
          error?.message ?? "Intenta de nuevo."
        );
        return;
      } finally {
        setBorrando(null);
      }
    }

    setImagenes((anteriores) =>
      anteriores.filter((_, i) => i !== index)
    );
  };

  // Descripción breve y opcional de cada foto nueva.
  const describirFoto = (index, texto) => {
    setImagenes((anteriores) =>
      anteriores.map((foto, i) =>
        i === index ? { ...foto, descripcion: texto } : foto
      )
    );
  };

  const handleNext = () => {
    if (!oferta) {
      aviso(
        "Falta un dato",
        "Elige si el meliponario es para visitas, venta de miel o ambas."
      );
      return;
    }

    // En la verificación, si no se pudieron ver todas las fotos del
    // servidor, cuentan también las que no se muestran.
    const totalFotos = draft?.fotosIncompletas
      ? Number(draft?.totalFotosServidor ?? 0) +
        imagenes.filter((f) => !f?.remoteId).length
      : imagenes.length;

    if (totalFotos < MIN_FOTOS) {
      aviso(
        "Faltan fotografías",
        `Agrega al menos ${MIN_FOTOS} fotografías del meliponario ` +
        `(llevas ${imagenes.length}).`
      );
      return;
    }

    const telefono = telefonoContacto.trim();
    const contacto = nombreContacto.trim();

    if (pideContacto && !TELEFONO_VALIDO.test(telefono)) {
      aviso(
        "Teléfono de contacto",
        "Escribe un teléfono de contacto de 7 a 30 caracteres " +
        "(solo números, espacios, +, - y paréntesis). Es obligatorio " +
        "para que tu meliponario aparezca en el mapa."
      );
      return;
    }

    if (pideContacto && contacto && (contacto.length < 3 || contacto.length > 180)) {
      aviso(
        "Nombre de contacto",
        "El nombre de contacto debe tener de 3 a 180 caracteres, o déjalo vacío."
      );
      return;
    }

    updateDraft({
      ...(pideContacto
        ? { telefonoContacto: telefono, nombreContacto: contacto }
        : {}),
      nombre: nombre.trim(),
      descripcion: descripcion.trim(),
      imagenes,
      responsableNombre,
      ofreceVentaMiel:
        oferta === "miel" || oferta === "ambos",
      ofreceVisitas:
        oferta === "visitas" || oferta === "ambos",
    });

    navigation.navigate("RegisterStep2");
  };

  return (
    <RegisterLayout
      navigation={navigation}
      step={1}
      title={
        draft?.modoEdicion === "verificacion"
          ? "Verificar datos"
          : draft?.modoEdicion === "aprobado"
            ? "Solicitar cambios"
            : "Registrar meliponario"
      }
      subtitle="Información general"
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <Text style={styles.description}>
          Comienza con los datos básicos del meliponario.
        </Text>

        <Text style={styles.label}>
          Nombre del meliponario
        </Text>

        <TextInput
          value={nombre}
          onChangeText={setNombre}
          placeholder="Ej. Meliponario Xunán Kab"
          placeholderTextColor={COLORS.gray}
          style={styles.input}
        />

        <InfoBox>
          <Text style={styles.infoText}>
            Si lo dejas vacío, KaabMap utilizará:
          </Text>

          <Text style={styles.infoStrong}>
            “{suggestedName}”
          </Text>
        </InfoBox>

        <View style={styles.responsableCard}>
          <Text style={styles.responsableLabel}>
            Responsable
          </Text>

          <Text style={styles.responsableName}>
            {responsableNombre}
          </Text>

          <Text style={styles.responsableHelp}>
            Se obtiene de la cuenta del usuario.
          </Text>
        </View>

        {pideContacto && (
          <>
            <Text style={styles.label}>
              Teléfono de contacto
            </Text>

            <TextInput
              value={telefonoContacto}
              onChangeText={setTelefonoContacto}
              placeholder="Ej. 985 123 4567"
              placeholderTextColor={COLORS.gray}
              keyboardType="phone-pad"
              maxLength={30}
              style={styles.input}
              accessibilityLabel="Teléfono de contacto"
            />

            <Text style={styles.label}>
              Nombre del contacto (opcional)
            </Text>

            <TextInput
              value={nombreContacto}
              onChangeText={setNombreContacto}
              placeholder={responsableNombre}
              placeholderTextColor={COLORS.gray}
              maxLength={180}
              style={styles.input}
              accessibilityLabel="Nombre del contacto"
            />

            <Text style={styles.helpText}>
              Se mostrarán en el mapa público cuando tu meliponario esté
              aprobado. Pueden ser tuyos, de una cooperativa o de quien
              atiende. Si no escribes un nombre, se usará el del responsable.
            </Text>
          </>
        )}

        <Text style={styles.label}>
          Descripción corta
        </Text>

        <TextInput
          value={descripcion}
          onChangeText={setDescripcion}
          placeholder="Cuéntanos sobre el meliponario..."
          placeholderTextColor={COLORS.gray}
          multiline
          textAlignVertical="top"
          style={styles.textArea}
        />

        <Text style={styles.label}>
          ¿Para qué es tu meliponario?
        </Text>

        <Text style={styles.helpText}>
          Al ser aprobado, aparecerá en el mapa público
          con esta categoría.
        </Text>

        <View
          style={styles.ofertaList}
          accessibilityRole="radiogroup"
        >
          {OFERTAS.map((opcion) => {
            const activa = oferta === opcion.value;

            return (
              <TouchableOpacity
                key={opcion.value}
                style={[
                  styles.ofertaCard,
                  activa && styles.ofertaCardActive,
                ]}
                onPress={() => setOferta(opcion.value)}
                accessibilityRole="radio"
                accessibilityState={{ checked: activa }}
                accessibilityLabel={opcion.label}
              >
                <Icono
                  name={opcion.icon}
                  size={26}
                  color={
                    activa
                      ? COLORS.white
                      : COLORS.primaryDark
                  }
                />

                <View style={styles.ofertaTextBox}>
                  <Text
                    style={[
                      styles.ofertaTitle,
                      activa && styles.ofertaTextActive,
                    ]}
                  >
                    {opcion.label}
                  </Text>

                  <Text
                    style={[
                      styles.ofertaHelp,
                      activa && styles.ofertaTextActive,
                    ]}
                  >
                    {opcion.help}
                  </Text>
                </View>

                <Ionicons
                  name={
                    activa
                      ? "radio-button-on"
                      : "radio-button-off"
                  }
                  size={20}
                  color={
                    activa
                      ? COLORS.white
                      : COLORS.gray
                  }
                />
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>
          Fotos del meliponario
        </Text>

        <Text style={styles.helpText}>
          Agrega de {MIN_FOTOS} a {MAX_IMAGES} fotografías. A cada una le
          puedes poner una descripción breve (opcional). Se subirán al
          guardar.
        </Text>

        <Text
          style={[
            styles.photoCounter,
            imagenes.length >= MIN_FOTOS && styles.photoCounterOk,
          ]}
        >
          {imagenes.length} de {MAX_IMAGES} fotos
          {imagenes.length < MIN_FOTOS
            ? MIN_FOTOS - imagenes.length === 1
              ? " · falta 1 obligatoria"
              : ` · faltan ${MIN_FOTOS - imagenes.length} obligatorias`
            : " · listo"}
        </Text>

        {/* Una fila por foto: miniatura + descripción opcional. */}
        <View style={styles.photoList}>
          {imagenes.map((foto, index) => {
            // En una solicitud de cambios también se puede cambiar la
            // descripción de una foto ya publicada.
            const remota =
              Boolean(foto?.remoteId || foto?.ruta_storage) &&
              !draft?.modoEdicion;

            return (
              <View key={`${index}-${foto?.uri}`} style={styles.photoRow}>
                <Image
                  source={{ uri: foto?.uri }}
                  style={styles.photoThumb}
                  accessibilityLabel={`Fotografía ${index + 1}`}
                />

                <View style={styles.photoInfo}>
                  <Text style={styles.photoLabel}>
                    Foto {index + 1}
                    {index < MIN_FOTOS ? " · obligatoria" : ""}
                  </Text>

                  {remota ? (
                    <Text style={styles.photoSaved}>
                      {foto?.descripcion
                        ? foto.descripcion
                        : "Ya guardada, sin descripción."}
                    </Text>
                  ) : (
                    <TextInput
                      value={foto?.descripcion ?? ""}
                      onChangeText={(texto) => describirFoto(index, texto)}
                      placeholder="Descripción breve (opcional)"
                      placeholderTextColor={COLORS.gray}
                      maxLength={120}
                      style={styles.photoInput}
                      accessibilityLabel={`Descripción de la foto ${index + 1}`}
                    />
                  )}
                </View>

                <TouchableOpacity
                  style={[styles.photoRemove, borrando === index && { opacity: 0.4 }]}
                  accessibilityLabel={`Quitar fotografía ${index + 1}`}
                  onPress={() => removeImage(index)}
                  disabled={borrando !== null}
                  hitSlop={8}
                >
                  <Ionicons name="trash-outline" size={20} color="#B42318" />
                </TouchableOpacity>
              </View>
            );
          })}

          {imagenes.length < MAX_IMAGES && (
            <TouchableOpacity
              style={styles.uploadRow}
              onPress={pickImage}
              accessibilityRole="button"
            >
              <Ionicons
                name="add-circle-outline"
                size={26}
                color={COLORS.primaryDark}
              />

              <View>
                <Text style={styles.uploadTitle}>
                  Agregar foto
                </Text>

                <Text style={styles.uploadSubtitle}>
                  {imagenes.length < MIN_FOTOS
                    ? "Obligatoria"
                    : `Opcional · puedes agregar ${MAX_IMAGES - imagenes.length} más`}
                </Text>
              </View>
            </TouchableOpacity>
          )}
        </View>

        <PrimaryButton
          title="Continuar"
          onPress={handleNext}
        />
      </ScrollView>
    </RegisterLayout>
  );
}