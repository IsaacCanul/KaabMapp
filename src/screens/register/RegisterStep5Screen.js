import React, {
  useEffect,
  useState,
} from "react";

import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import {
  Ionicons,
} from "@expo/vector-icons";

import RegisterLayout
  from "../../components/RegisterLayout";

import {
  useMeliponarioDraft,
} from "../../context/MeliponarioDraftContext";

import {
  guardarBorradorRemoto,
} from "../../services/guardarBorradorRemoto";

import NetInfo from "@react-native-community/netinfo";

import { discardRegistrationJob, enqueueMeliponarioRegistration } from "../../services/registrationSync";

import { MENSAJE_SIN_CONEXION } from "../../lib/redSinConexion";

import { enviarBorradorARevisionRequest } from "../../services/borradoresMeliponarioApi";

import {
  MAX_FOTOS,
  MIN_FOTOS,
} from "../../config/fotos";

import {
  enviarSolicitudCambioRequest,
  hayCambios,
} from "../../services/edicionAprobadosApi";

import {
  guardarVerificacionLocal,
} from "../../services/fichaTecnicaApi";

import ProductosRegistro
  from "../../components/ProductosRegistro";

import {
  guardarProductoMeliponarioRequest,
  listarCatalogoProductosRequest,
} from "../../services/meliponarioClienteApi";

import {
  listarProductosMeliponarioRequest,
} from "../../services/meliponariosPublicosApi";


const C = {
  dark: "#06492E",
  green: "#075A3D",
  gray: "#747A76",
  white: "#FFFFFF",
  border: "#E6E1D5",
  red: "#B42318",
};


function aviso(title, message) {
  if (Platform.OS === "web") {
    globalThis.alert?.(
      `${title}\n\n${message}`
    );
  } else {
    Alert.alert(title, message);
  }
}


function Dato({
  label,
  value,
}) {
  return (
    <View style={styles.dataRow}>
      <Text style={styles.dataLabel}>
        {label}
      </Text>

      <Text style={styles.dataValue}>
        {String(value ?? "—") || "—"}
      </Text>
    </View>
  );
}


export default function RegisterStep5Screen({
  navigation,
}) {
  const {
    draft,
    resetDraft,
    updateDraft,
  } = useMeliponarioDraft();

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState("");

  const [uploadedCount, setUploadedCount] =
    useState(0);

  const nombreFinal = String(
    draft.nombre ||
    (
      draft.responsableNombre
        ? `Meliponario de ${draft.responsableNombre}`
        : ""
    )
  ).trim();

  const especies =
    Array.isArray(draft.especies)
      ? draft.especies
      : [];

  const fotos =
    Array.isArray(draft.imagenes)
      ? draft.imagenes
      : [];

  const hasCoordinates =
    draft.latitude != null &&
    draft.longitude != null;

  // Cambios a un meliponario ya aprobado: van como solicitud de cambios.
  const editandoAprobado =
    draft.modoEdicion === "aprobado";

  // Verificación del trabajador en la visita: no se guarda aquí;
  // regresa a la ficha técnica y se aplica al enviarla.
  const verificando =
    draft.modoEdicion === "verificacion";

  const corrigio =
    verificando && hayCambios({ ...draft, nombre: nombreFinal });

  // Productos del catálogo (solo en el registro del propio cliente).
  const conProductos = !editandoAprobado && !verificando;
  const [catalogo, setCatalogo] = useState([]);
  const [guardados, setGuardados] = useState({});
  const [cargandoCatalogo, setCargandoCatalogo] = useState(conProductos);
  const [errorCatalogo, setErrorCatalogo] = useState("");
  const productos = draft.productos ?? {};

  useEffect(() => {
    if (!conProductos) return undefined;
    let activo = true;

    Promise.all([
      listarCatalogoProductosRequest(),
      draft.meliponarioId
        ? listarProductosMeliponarioRequest(draft.meliponarioId).catch(() => [])
        : Promise.resolve([]),
    ])
      .then(([cat, previos]) => {
        if (!activo) return;
        setCatalogo(cat);
        const yaGuardados = Object.fromEntries(
          previos.map((p) => [p.producto_id, p.estado])
        );
        setGuardados(yaGuardados);
        if (!draft.productos && previos.length) {
          updateDraft({ productos: yaGuardados });
        }
      })
      .catch(() => activo && setErrorCatalogo("No se pudo cargar el catálogo de productos."))
      .finally(() => activo && setCargandoCatalogo(false));

    return () => {
      activo = false;
    };
    // Solo al abrir la pantalla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  /* =========================================
     GUARDAR BORRADOR Y FOTOGRAFÍAS
  ========================================= */

  // Corrección pedida por el trabajador de campo: se guarda y se reenvía
  // en un solo paso (antes había que guardar y luego reenviar desde Mis
  // registros, y si se reenviaba sin guardar se mandaban los datos viejos).
  const enCorreccion = Boolean(draft.enCorreccion) && !editandoAprobado && !verificando;

  const handleGuardarBorrador = async (opciones) => {
    const reenviar = enCorreccion && opciones?.reenviar === true;

    if (loading) {
      return;
    }

    if (fotos.length < MIN_FOTOS) {
      setError(
        `Agrega al menos ${MIN_FOTOS} fotografías en el paso 1 ` +
        `(llevas ${fotos.length}).`
      );
      return;
    }

    if (verificando) {
      try {
        await guardarVerificacionLocal(draft.asignacionId, {
          estado: corrigio ? "con_correcciones" : "sin_cambios",
          draft: { ...draft, nombre: nombreFinal },
          fecha: new Date().toISOString(),
        });
      } catch (err) {
        setError(err?.message ?? "No se pudo guardar la verificación.");
        return;
      }
      const visita = draft.visita;
      resetDraft();
      navigation.popTo("FichaTecnica", { visita });
      return;
    }

    if (!verificando && !String(draft.telefonoContacto ?? "").trim()) {
      setError(
        "Falta el teléfono de contacto (paso 1). Es obligatorio para " +
        "que tu meliponario aparezca en el mapa."
      );
      return;
    }

    setLoading(true);
    setError("");
    setUploadedCount(0);

    const formulario = {
      ...draft,
      nombre: nombreFinal,
    };

    // Sin señal: el registro y sus fotos se guardan en el teléfono y se
    // suben solos cuando vuelva la conexión (SyncProvider).
    const guardarEnTelefono = async () => {
      await enqueueMeliponarioRegistration(formulario);
      aviso(
        "Guardado en este teléfono",
        "No hay conexión a internet. Tu registro y sus fotografías quedaron " +
        "guardados en el teléfono y se subirán automáticamente cuando vuelva la señal. " +
        "Lo verás en «Mis registros» como pendiente de subir." +
        (Object.keys(productos).length
          ? "\n\nLos productos que elegiste también se agregarán al subirse."
          : "")
      );
      resetDraft();
      navigation.navigate("MyMeliponarios");
    };

    try {

      if (editandoAprobado) {
        await enviarSolicitudCambioRequest(formulario, {
          onPhotosProgress: (subidas) => setUploadedCount(subidas),
        });

        const destino = draft.volverA || "MyMeliponarios";

        // volverA «InspectionsMain» = la pidió un trabajador de campo.
        aviso(
          "Solicitud de cambios enviada",
          (destino === "InspectionsMain"
            ? "El coordinador de campo revisará los cambios."
            : "Un trabajador de campo de tu zona revisará los cambios.") +
          " Mientras tanto, el meliponario se sigue mostrando como estaba."
        );

        resetDraft();
        navigation.navigate(destino);
        return;
      }

      const red = await NetInfo.fetch();
      if (red.isConnected === false || red.isInternetReachable === false) {
        await guardarEnTelefono();
        return;
      }

      const guardado = await guardarBorradorRemoto(
        formulario,
        {
          onSavedId: (id) => {
            updateDraft({
              meliponarioId: id,
            });
          },

          onPhotosProgress: (imagenes) => {
            updateDraft({
              imagenes,
            });

            setUploadedCount(
              imagenes.filter(
                (foto) =>
                  Boolean(foto?.remoteId)
              ).length
            );
          },
        }
      );

      // Si venía de un registro guardado en el teléfono, ya se subió:
      // se borra la copia local para que no se suba dos veces.
      if (draft.localJobId) {
        await discardRegistrationJob(draft.localJobId).catch((e) =>
          console.warn("DESCARTAR COPIA LOCAL", e?.message)
        );
      }

      // Productos: el meliponario ya existe. Si alguno falla, el
      // borrador sigue guardado y se avisa (se corrige en «Mis productos»).
      const idGuardado = guardado?.id ?? draft.meliponarioId;
      const pendientes = Object.entries(productos).filter(
        ([id, estado]) => guardados[id] !== estado
      );
      let fallidos = 0;
      for (const [productoId, estado] of pendientes) {
        try {
          await guardarProductoMeliponarioRequest(idGuardado, productoId, estado);
        } catch (e) {
          fallidos += 1;
          console.warn("PRODUCTO REGISTRO", e?.message);
        }
      }

      const notaProductos = fallidos
        ? `${fallidos} producto(s) no se pudieron guardar; agrégalos desde «Mis productos».

`
        : pendientes.length
          ? `Productos guardados: ${pendientes.length}.

`
          : "";

      if (reenviar) {
        try {
          await enviarBorradorARevisionRequest(idGuardado);
          aviso(
            "Corrección reenviada",
            "Tus cambios quedaron guardados y el registro volvió a revisión. " +
            "Un trabajador de campo de tu zona lo revisará." +
            (notaProductos.trim() ? `\n\n${notaProductos.trim()}` : "")
          );
        } catch (e) {
          aviso(
            "Cambios guardados, falta reenviar",
            "Tus cambios quedaron guardados, pero no se pudo reenviar a revisión: " +
            (e?.message ?? "error desconocido") +
            "\n\nPuedes reenviarlo desde Mis registros con «Reenviar corrección»."
          );
        }
        resetDraft();
        navigation.navigate("MyMeliponarios");
        return;
      }

      aviso(
        "Borrador guardado",
        "El meliponario quedó guardado en tu cuenta, " +
        "junto con las fotografías seleccionadas.\n\n" +
        notaProductos +
        (enCorreccion
          ? "Todavía NO se ha reenviado: usa «Reenviar corrección» en Mis registros."
          : "Todavía NO se ha enviado a revisión.")
      );

      resetDraft();

      navigation.navigate(
        "MyMeliponarios"
      );
    } catch (err) {
      // Se perdió la señal a la mitad: se guarda en el teléfono.
      const mensaje = String(err?.message ?? "");
      if (!editandoAprobado && (mensaje.includes(MENSAJE_SIN_CONEXION) || mensaje.includes("Conéctate a Internet"))) {
        try {
          await guardarEnTelefono();
          return;
        } catch (e) {
          setError(e?.message ?? "No se pudo guardar en el teléfono.");
          return;
        }
      }
      /*
       * NO limpiar el formulario.
       *
       * Si el backend ya devolvió el ID,
       * queda guardado en el contexto para
       * que se pueda reintentar sin crear
       * un segundo meliponario.
       */
      setError(
        err?.message ??
        "No se pudo guardar el borrador o subir las fotografías."
      );
    } finally {
      setLoading(false);
    }
  };


  return (
    <RegisterLayout
      navigation={navigation}
      step={4}
      title={
        verificando
          ? "Verificar datos"
          : editandoAprobado
            ? "Solicitar cambios"
            : "Registrar meliponario"
      }
      subtitle={
        verificando
          ? "Confirmar verificación"
          : editandoAprobado
            ? "Confirmar cambios"
            : "Confirmar borrador"
      }
    >
      <Text style={styles.intro}>
        {verificando
          ? corrigio
            ? "Hiciste correcciones. Se aplicarán al meliponario cuando " +
              "envíes la ficha técnica."
            : "No hiciste cambios: los datos quedarán como verificados " +
              "y correctos."
          : editandoAprobado
          ? "Revisa los cambios. Como el meliponario ya está aprobado, " +
            "se enviarán como solicitud de cambios y se aplicarán " +
            "cuando la aprueben."
          : "Revisa tus datos. Puedes guardarlos como borrador y " +
            "modificarlos antes de enviarlos a revisión."}
      </Text>

      {/* INFORMACIÓN GENERAL */}

      <View style={styles.card}>
        <Text style={styles.section}>
          Información general
        </Text>

        <Dato
          label="Nombre"
          value={nombreFinal}
        />

        <Dato
          label="Responsable"
          value={draft.responsableNombre}
        />

        {!verificando && (
          <Dato
            label="Teléfono de contacto"
            value={draft.telefonoContacto || "Sin teléfono"}
          />
        )}

        <Dato
          label="Descripción"
          value={draft.descripcion}
        />

        <Dato
          label="Ofrece"
          value={
            draft.ofreceVentaMiel && draft.ofreceVisitas
              ? "Visitas y venta de miel"
              : draft.ofreceVentaMiel
                ? "Venta de miel"
                : draft.ofreceVisitas
                  ? "Visitas"
                  : "Sin elegir"
          }
        />

        <Dato
          label="Fotografías"
          value={`${fotos.length} de ${MAX_FOTOS}`}
        />
      </View>

      {/* UBICACIÓN */}

      <View style={styles.card}>
        <Text style={styles.section}>
          Ubicación
        </Text>

        <Dato
          label="Municipio"
          value={draft.municipio}
        />

        <Dato
          label="Localidad"
          value={draft.localidad}
        />

        <Dato
          label="Coordenadas"
          value={
            hasCoordinates
              ? `${Number(
                  draft.latitude
                ).toFixed(6)}, ${Number(
                  draft.longitude
                ).toFixed(6)}`
              : "Sin seleccionar"
          }
        />
      </View>

      {/* ESPECIES */}

      <View style={styles.card}>
        <Text style={styles.section}>
          Especies y alojamientos
        </Text>

        {especies.length === 0 ? (
          <Text style={styles.muted}>
            No hay especies declaradas.
          </Text>
        ) : (
          especies.map((item, i) => (
            <View
              key={String(
                item.especieId ??
                item.id ??
                i
              )}
              style={styles.species}
            >
              <Text style={styles.speciesName}>
                {item.nombre ??
                  item.cientifico ??
                  "Especie"}
              </Text>

              <Text style={styles.muted}>
                Cajas tecnificadas:{" "}
                {Number(
                  item.cajasTecnificadas ??
                  item.cantidad_cajas ??
                  0
                )}

                {" · "}

                Hobones:{" "}
                {Number(
                  item.jobones ??
                  item.cantidad_jobones ??
                  0
                )}
              </Text>
            </View>
          ))
        )}
      </View>

      {/* PRODUCTOS (OPCIONAL) */}

      {conProductos && (
        <ProductosRegistro
          catalogo={catalogo}
          value={productos}
          guardados={guardados}
          onChange={(siguiente) => updateDraft({ productos: siguiente })}
          cargando={cargandoCatalogo}
          error={errorCatalogo}
        />
      )}

      {/* INFORMACIÓN DE SUBIDA */}

      <View style={styles.info}>
        <Ionicons
          name="cloud-upload-outline"
          size={23}
          color={C.green}
        />

        <Text style={styles.infoText}>
          {verificando
            ? "Las fotografías nuevas se suben al enviar la ficha técnica."
            : editandoAprobado
            ? "Las fotografías nuevas se guardan con la solicitud y " +
              "solo se publican si aprueban los cambios."
            : "Las fotografías se suben junto con el borrador."}

          {"\n\n"}

          {verificando
            ? "La verificación se guarda en este teléfono hasta que " +
              "envíes la ficha."
            : editandoAprobado
            ? "Necesitas conexión a Internet. Al enviar, la solicitud " +
              "pasa directo a revisión."
            : "Si no tienes señal, el borrador y sus fotos se guardan en " +
              "este teléfono y se suben solos al volver la conexión. " +
              "No se envía automáticamente a revisión."}
        </Text>
      </View>

      {/* PUBLICACIÓN: ya no hay autorización aparte. Se informa qué se
          mostrará y cuándo (lo decide el backend con sus requisitos). */}

      {!editandoAprobado && !verificando && (
        <View style={styles.consent}>
          <Ionicons name="globe-outline" size={24} color={C.green} />

          <View style={styles.consentTextBox}>
            <Text style={styles.consentTitle}>
              Cuándo aparece en el mapa público
            </Text>

            <Text style={styles.consentText}>
              Primero un trabajador de campo revisa tu registro. Después,
              el coordinador asigna una visita técnica y el trabajador de
              campo programa el día; cuando se aprueba la ficha técnica, tu meliponario se publica con su
              ubicación, su teléfono de contacto y el nombre del
              responsable, como indican los términos que aceptaste.
            </Text>
          </View>
        </View>
      )}

      {editandoAprobado && !verificando && (
        <View style={styles.card}>
          <Text style={styles.section}>
            Motivo del cambio (opcional)
          </Text>

          <TextInput
            style={styles.motivoInput}
            value={draft.motivoCambio ?? ""}
            onChangeText={(texto) =>
              updateDraft({ motivoCambio: texto })
            }
            placeholder="Ej. Agregué cajas nuevas y cambié las fotos."
            placeholderTextColor={C.gray}
            multiline
            maxLength={500}
            textAlignVertical="top"
            accessibilityLabel="Motivo del cambio"
          />
        </View>
      )}

      {loading && fotos.length > 0 && (
        <Text style={styles.progressText}>
          Fotografías {editandoAprobado ? "nuevas subidas" : "confirmadas"}:{" "}
          {uploadedCount} de{" "}
          {editandoAprobado
            ? fotos.filter((f) => !f?.remoteId).length
            : fotos.length}
        </Text>
      )}

      {/* ERROR */}

      {!!error && (
        <View style={styles.errorBox}>
          <Ionicons
            name="alert-circle-outline"
            size={20}
            color={C.red}
          />

          <Text style={styles.errorText}>
            {error}
          </Text>
        </View>
      )}

      {/* BOTÓN */}

      <TouchableOpacity
        style={[
          styles.button,
          loading && {
            opacity: 0.6,
          },
        ]}
        disabled={loading}
        onPress={() => handleGuardarBorrador({ reenviar: enCorreccion })}
      >
        {loading ? (
          <ActivityIndicator
            color={C.white}
          />
        ) : (
          <Ionicons
            name={
              verificando
                ? "checkmark-done-outline"
                : editandoAprobado
                  ? "send-outline"
                  : "save-outline"
            }
            size={22}
            color={C.white}
          />
        )}

        <Text style={styles.buttonText}>
          {loading
            ? (editandoAprobado ? "Enviando solicitud..." : "Guardando...")
            : verificando
              ? corrigio
                ? "Guardar correcciones"
                : "Los datos son correctos"
              : editandoAprobado
                ? "Enviar solicitud de cambios"
                : enCorreccion
                  ? "Guardar y reenviar corrección"
                  : "Guardar borrador"}
        </Text>
      </TouchableOpacity>

      {enCorreccion && !loading && (
        <TouchableOpacity
          onPress={() => handleGuardarBorrador({ reenviar: false })}
          accessibilityRole="button"
          style={{ alignSelf: "center", paddingVertical: 12 }}
        >
          <Text style={[styles.note, { textDecorationLine: "underline" }]}>
            Solo guardar (reenviar después)
          </Text>
        </TouchableOpacity>
      )}

      {!editandoAprobado && !verificando && !enCorreccion && (
        <Text style={styles.note}>
          Después podrás seleccionar
          «Enviar a revisión» desde
          Mis registros.
        </Text>
      )}
    </RegisterLayout>
  );
}


const styles = StyleSheet.create({
  consent: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    borderWidth: 1.5,
    borderColor: C.border,
    borderRadius: 20,
    backgroundColor: C.white,
    padding: 16,
    marginBottom: 16,
  },

  consentActive: {
    borderColor: C.green,
    backgroundColor: "#EEF5EF",
  },

  consentTextBox: {
    flex: 1,
  },

  consentTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: C.dark,
  },

  consentText: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 20,
    color: C.gray,
  },

  intro: {
    color: C.gray,
    fontSize: 16,
    lineHeight: 23,
    marginBottom: 18,
  },

  card: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.white,
    padding: 18,
    marginBottom: 14,
  },

  motivoInput: {
    minHeight: 90,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    padding: 12,
    fontSize: 15,
    color: C.dark,
  },

  section: {
    fontSize: 18,
    fontWeight: "900",
    color: C.dark,
    marginBottom: 8,
  },

  dataRow: {
    paddingVertical: 9,
    borderBottomWidth:
      StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },

  dataLabel: {
    flex: 0.44,
    color: C.gray,
    fontSize: 12,
  },

  dataValue: {
    flex: 0.56,
    color: C.dark,
    fontSize: 13,
    fontWeight: "700",
  },

  species: {
    paddingVertical: 9,
    borderBottomWidth:
      StyleSheet.hairlineWidth,
    borderColor: C.border,
  },

  speciesName: {
    color: C.dark,
    fontSize: 15,
    fontWeight: "800",
  },

  muted: {
    color: C.gray,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 5,
  },

  info: {
    flexDirection: "row",
    gap: 10,
    borderRadius: 16,
    backgroundColor: "#EEF6EF",
    padding: 16,
    marginBottom: 15,
  },

  infoText: {
    flex: 1,
    color: "#496253",
    fontSize: 13,
    lineHeight: 20,
  },

  errorBox: {
    flexDirection: "row",
    backgroundColor: "#FFF0F0",
    padding: 12,
    borderRadius: 12,
    gap: 8,
    marginBottom: 12,
  },

  errorText: {
    flex: 1,
    color: C.red,
    fontSize: 13,
    lineHeight: 20,
  },

  progressText: {
    color: C.green,
    textAlign: "center",
    marginBottom: 12,
    fontWeight: "700",
  },

  button: {
    backgroundColor: C.green,
    minHeight: 60,
    borderRadius: 16,
    flexDirection: "row",
    gap: 9,
    justifyContent: "center",
    alignItems: "center",
  },

  buttonText: {
    color: C.white,
    fontSize: 17,
    fontWeight: "900",
  },

  note: {
    color: C.gray,
    textAlign: "center",
    fontSize: 12,
    lineHeight: 18,
    paddingVertical: 14,
  },
});