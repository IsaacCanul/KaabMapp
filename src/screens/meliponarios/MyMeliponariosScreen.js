import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { MAX_FOTOS } from "../../config/fotos";

import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { useFocusEffect } from "@react-navigation/native";
import useAltoTeclado from "../../hooks/useAltoTeclado";
import { Ionicons } from "@expo/vector-icons";

import {
  useMeliponarioDraft,
} from "../../context/MeliponarioDraftContext";

import {
  getMisMeliponariosRequest,
  getMeliponarioByIdRequest,
} from "../../services/meliponariosApi";

import {
  obtenerImagenesRemotas,
} from "../../services/meliponarioRemotePhotos";

import {
  enviarBorradorARevisionRequest,
} from "../../services/borradoresMeliponarioApi";

import {
  guardarContactoRequest,
} from "../../services/backend/formularioApi";

import {
  getMeliponarioPhotos,
} from "../../services/meliponarioPhotos";

import {
  migrarFotosAnteriores,
} from "../../services/migrarFotosAnteriores";

import ModernHeader from "../../components/ModernHeader";
import FilterSelect from "../../components/FilterSelect";
import {
  discardRegistrationJob,
  getPendingRegistrationDraft,
  getPendingRegistrations,
  liberarEdicionLocal,
  syncPendingRegistrations,
} from "../../services/registrationSync";
import {
  DIAS_MAX_CALENDARIO,
  TIPOS_VISITA,
  formatearProgramacion,
  hoyMexico,
  sumarDias,
  visitasClienteRequest,
} from "../../services/fichaTecnicaApi";
import {
  ESTADOS_OPERATIVOS,
  cambiarEstadoOperativoRequest,
  infoEstadoOperativo,
  obtenerCorreccionRequest,
  solicitarDesactivacionRequest,
} from "../../services/meliponarioClienteApi";
import BeeIcon, { HexDot } from "../../components/BeeIcons";

const C = {
  cream: "#FCFAF2",
  white: "#FFFFFF",
  green: "#075A3D",
  dark: "#06492E",
  soft: "#EAF2EA",
  text: "#17251F",
  gray: "#747A76",
  border: "#E6E1D5",
  red: "#BE332B",
  honey: "#C98F00",
};

/* Requisitos para aparecer en el mapa público (flujo del backend):
   registro aprobado, ficha técnica aprobada y meliponario activo,
   teléfono de contacto y ubicación GPS. Ya no hay autorización aparte. */
function RequisitosPublicacion({ item, aprobado, onAgregarContacto }) {
  if (item.visibilidad === "publico") {
    return (
      <View style={styles.publicado}>
        <View style={styles.publicadoIcon}>
          <Ionicons name="globe" size={18} color="white" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.publicadoTitle}>Publicado en el mapa</Text>
          <Text style={styles.publicadoText}>
            Cualquier persona puede encontrarlo en KaabMap.
          </Text>
        </View>
      </View>
    );
  }

  // La ficha técnica aprobada no se puede consultar desde la cuenta del
  // cliente; se confirma cuando el backend publica el meliponario.
  const requisitos = [
    ["Registro básico aprobado", aprobado],
    ["Ficha técnica aprobada por el coordinador", item.visibilidad === "publico"],
    ["Teléfono de contacto (10 dígitos)", /^\d{10}$/.test(String(item.telefono_contacto_publico ?? ""))],
    ["Ubicación GPS", Boolean(item.tiene_ubicacion)],
    ["En operación (no «fuera de operación»)", item.estado_operativo !== "fuera_de_operacion"],
  ];

  const listos = requisitos.filter(([, ok]) => ok).length;
  const faltaTelefono = !requisitos[2][1];
  const faltaFicha = !requisitos[1][1];

  return (
    <View style={styles.requisitos}>
      <View style={styles.requisitosHead}>
        <Text style={styles.requisitosTitle}>Para aparecer en el mapa</Text>
        <Text style={styles.requisitosCount}>
          {listos}/{requisitos.length}
        </Text>
      </View>

      <View style={styles.progress}>
        <View
          style={[
            styles.progressFill,
            { width: `${(listos / requisitos.length) * 100}%` },
          ]}
        />
      </View>

      {requisitos.map(([texto, ok]) => (
        <View key={texto} style={styles.requisito}>
          <View style={[styles.check, ok && styles.checkOk]}>
            {ok ? (
              <Ionicons name="checkmark" size={13} color="white" />
            ) : null}
          </View>
          <Text style={[styles.requisitoText, ok && styles.requisitoOk]}>
            {texto}
          </Text>
        </View>
      ))}

      {faltaFicha && (
        <Text style={styles.requisitoNota}>
          Después de la aprobación, el coordinador de campo asigna una visita
          técnica y el trabajador de campo programa el día; aquí verás la fecha.
          Cuando se apruebe la ficha técnica y se cumpla lo demás, tu
          meliponario aparecerá en el mapa.
        </Text>
      )}

      {faltaTelefono && (
        <TouchableOpacity
          onPress={onAgregarContacto}
          accessibilityRole="button"
          style={styles.requisitoButton}
        >
          <Ionicons name="call-outline" size={16} color={C.green} />
          <Text style={styles.requisitoButtonText}>
            Agregar teléfono de contacto
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}


function mostrarAviso(titulo, mensaje) {
  if (Platform.OS === "web") {
    globalThis.alert?.(`${titulo}\n\n${mensaje}`);
  } else {
    Alert.alert(titulo, mensaje);
  }
}

function confirmar(titulo, mensaje) {
  if (Platform.OS === "web") {
    return Promise.resolve(
      Boolean(
        globalThis.confirm?.(`${titulo}\n\n${mensaje}`)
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
          text: "Confirmar",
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

function estadoSolicitud(item) {
  return (
    item?.solicitud_estado ??
    item?.solicitud?.estado ??
    item?.estado_solicitud ??
    null
  );
}

function editable(item) {
  if (!item) return false;

  const estado = estadoSolicitud(item);

  return (
    estado === null ||
    estado === "borrador" ||
    estado === "correccion"
  );
}

function presentacionEstado(item) {
  if (
    item?.estado_operativo === "desactivado" ||
    item?.activo === false
  ) {
    return {
      titulo: "Desactivado",
      grupo: "pendientes",
      bg: "#EDEDED",
      fg: "#6F7470",
    };
  }

  const estado = estadoSolicitud(item);

  if (estado === null || estado === "borrador") {
    return {
      titulo: "Borrador",
      grupo: "borradores",
      bg: "#E8F0E8",
      fg: C.dark,
    };
  }

  if (estado === "correccion") {
    return {
      titulo: "Corrección solicitada",
      grupo: "pendientes",
      bg: "#FFF0CE",
      fg: "#926000",
    };
  }

  if (estado === "aprobada") {
    return {
      titulo: "Aprobado",
      grupo: "aprobados",
      bg: "#E5F3DF",
      fg: "#257849",
    };
  }

  if (estado === "rechazada") {
    return {
      titulo: "Rechazado",
      grupo: "pendientes",
      bg: "#FCE9E7",
      fg: C.red,
    };
  }

  if (estado === "en_revision" || estado === "enviada") {
    return {
      titulo:
        estado === "en_revision"
          ? "En revisión"
          : "Enviado",
      grupo: "pendientes",
      bg: "#FFF0CE",
      fg: "#926000",
    };
  }

  return {
    titulo: "Estado por confirmar",
    grupo: "pendientes",
    bg: "#EDEDED",
    fg: "#6F7470",
  };
}

function Action({
  title,
  icon,
  onPress,
  primary = false,
  disabled = false,
  wide = false,
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.78}
      accessibilityRole="button"
      style={[
        styles.action,
        wide && styles.actionWide,
        primary && styles.primaryAction,
        disabled && styles.disabled,
      ]}
    >
      <Ionicons
        name={icon}
        size={17}
        color={primary ? C.white : C.green}
      />

      <Text
        style={[
          styles.actionLabel,
          primary && styles.primaryActionLabel,
        ]}
        numberOfLines={1}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
}

function asNumberOrNull(value) {
  if (value == null || value === "") return null;

  const n = Number(value);

  return Number.isFinite(n) ? n : null;
}

export default function MyMeliponariosScreen({
  navigation,
}) {
  const {
    replaceDraft,
    resetDraft,
    updateDraft,
  } = useMeliponarioDraft();

  const [registros, setRegistros] = useState([]);
  // Las ventanas con campo de texto suben sobre el teclado.
  const altoTeclado = useAltoTeclado();
  const [portadas, setPortadas] = useState({});
  const [fotosAntiguas, setFotosAntiguas] = useState({});
  const [filtro, setFiltro] = useState("todos");
  const [buscar, setBuscar] = useState("");
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [visitas, setVisitas] = useState({}); // meliponario_id -> próxima visita
  const [enTelefono, setEnTelefono] = useState([]); // registros guardados sin conexión
  const [subiendoPendientes, setSubiendoPendientes] = useState(false);

  const recargar = useCallback(() => {
    setRevision((n) => n + 1);
  }, []);

  // Registros guardados en el teléfono: se pueden editar o descartar
  // mientras no hayan empezado a subirse.
  const editableEnTelefono = (job) =>
    !job.serverMeliponarioId &&
    job.stage === "not_started" &&
    ["pending", "needs_action"].includes(job.status);

  const editarEnTelefono = async (job) => {
    try {
      const borrador = await getPendingRegistrationDraft(job.id);
      replaceDraft(borrador);
      navigation.navigate("RegisterStep1");
    } catch (e) {
      mostrarAviso("No se puede editar", e?.message ?? "Inténtalo de nuevo.");
      getPendingRegistrations().then(setEnTelefono).catch(() => {});
    }
  };

  const descartarEnTelefono = async (job) => {
    const ok = await confirmar(
      "Descartar registro",
      `Se borrará «${job.draft?.nombre || "Meliponario sin nombre"}» y sus fotos de este teléfono. No se puede deshacer.`
    );
    if (!ok) return;
    try {
      await discardRegistrationJob(job.id);
    } catch (e) {
      mostrarAviso("No se pudo descartar", e?.message ?? "Inténtalo de nuevo.");
    }
    getPendingRegistrations().then(setEnTelefono).catch(() => {});
  };

  /* ===================================
     CARGAR REGISTROS Y PORTADAS
  =================================== */

  useFocusEffect(
    useCallback(() => {
      console.log(
        "KAABMAP MIS REGISTROS V4 - SUPABASE BORRADORES Y FOTOS"
      );

      let activo = true;

      // Registros guardados en el teléfono sin conexión. Al volver aquí
      // ya no se está editando ninguno: pueden subirse otra vez.
      liberarEdicionLocal();
      getPendingRegistrations()
        .then((l) => activo && setEnTelefono(l))
        .catch(() => {});

      // Próximas visitas técnicas (consulta aparte; si falla no estorba).
      const hoy = hoyMexico();
      visitasClienteRequest(hoy, sumarDias(hoy, DIAS_MAX_CALENDARIO - 1))
        .then((lista) => {
          if (!activo) return;
          const mapa = {};
          for (const v of lista) {
            if (v.estado_asignacion === "cancelada") continue;
            mapa[String(v.meliponario_id)] ??= v;
          }
          setVisitas(mapa);
        })
        .catch((e) => console.warn("VISITAS CLIENTE", e?.message));

      async function cargar() {
        setCargando(true);
        setError("");

        try {
          const datos =
            await getMisMeliponariosRequest();

          const lista =
            Array.isArray(datos) ? datos : [];

          if (!activo) return;

          setRegistros(lista);

          const fotosPorRegistro =
            await Promise.all(
              lista.map(async (item) => {
                try {
                  const fotos =
                    await obtenerImagenesRemotas(item.id);

                  return [
                    String(item.id),
                    fotos?.[0]?.uri ?? null,
                  ];
                } catch (err) {
                  console.warn(
                    "FOTO REMOTA",
                    item.id,
                    err?.message
                  );

                  return [
                    String(item.id),
                    null,
                  ];
                }
              })
            );

          if (!activo) return;

          setPortadas(
            Object.fromEntries(fotosPorRegistro)
          );

          const antiguas = await Promise.all(
            lista.map(async (item) => {
              const tienePortada = fotosPorRegistro.some(
                ([id, uri]) =>
                  id === String(item.id) &&
                  Boolean(uri)
              );

              if (!editable(item) || tienePortada) {
                return [String(item.id), false];
              }

              try {
                const fotos =
                  await getMeliponarioPhotos(item.id);

                return [
                  String(item.id),
                  Array.isArray(fotos) &&
                    fotos.length > 0,
                ];
              } catch {
                return [String(item.id), false];
              }
            })
          );

          if (activo) {
            setFotosAntiguas(
              Object.fromEntries(antiguas)
            );
          }
        } catch (err) {
          if (activo) {
            setError(
              err?.message ??
                "No se pudieron cargar tus meliponarios."
            );
          }
        } finally {
          if (activo) setCargando(false);
        }
      }

      cargar();

      return () => {
        activo = false;
      };
    }, [revision])
  );

  /* ===================================
     FILTRAR
  =================================== */

  const visibles = useMemo(() => {
    const sinAcentos = (t) =>
      String(t ?? "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .trim();
    const q = sinAcentos(buscar);

    return registros.filter(
      (item) =>
        (filtro === "todos" || presentacionEstado(item).grupo === filtro) &&
        (!q || sinAcentos(item.nombre).includes(q))
    );
  }, [registros, filtro, buscar]);

  /* ===================================
     VER DETALLES
  =================================== */

  const abrirDetalle = (item) => {
    navigation.navigate("MeliponarioDetail", {
      id: item.id,
      meliponarioId: item.id,
      meliponario: item,
    });
  };

  /* ===================================
     EDITAR BORRADOR
  =================================== */

  const editarBorrador = async (item) => {
    if (ocupado !== null || !editable(item)) {
      return;
    }

    setOcupado(item.id);

    try {
      const [detalle, imagenes] = await Promise.all([
        getMeliponarioByIdRequest(item.id),
        obtenerImagenesRemotas(item.id),
      ]);

      if (!detalle) {
        throw new Error(
          "No se encontró el borrador. Actualiza Mis registros e inténtalo de nuevo."
        );
      }

      const draft = {
        meliponarioId: item.id,
        localJobId: null,
        // Al terminar de corregir se ofrece guardar y reenviar en un paso.
        enCorreccion: estadoSolicitud(item) === "correccion",

        nombre: detalle.nombre ?? "",
        descripcion: detalle.descripcion ?? "",

        responsableNombre: [
          detalle.responsable?.nombre,
          detalle.responsable?.apellidos,
        ]
          .filter(Boolean)
          .join(" "),

        municipioId:
          detalle.municipio_id ?? null,

        municipio:
          detalle.municipio ?? "",

        localidadId:
          detalle.localidad_id ?? null,

        localidad:
          detalle.localidad ?? "",

        latitude: asNumberOrNull(
          detalle.latitude ?? detalle.latitud
        ),

        longitude: asNumberOrNull(
          detalle.longitude ?? detalle.longitud
        ),

        locationSource: "manual",
        locationAccuracy: null,

        referenciaUbicacion:
          detalle.referencia_ubicacion ?? "",

        observacionesCliente:
          detalle.observaciones_cliente ?? "",

        autorizacionUbicacionExacta: Boolean(
          detalle.autorizacion_ubicacion_exacta
        ),

        telefonoContacto:
          detalle.telefono_contacto_publico ?? "",

        nombreContacto:
          detalle.nombre_contacto_publico ?? "",

        ofreceVentaMiel: Boolean(
          detalle.ofrece_venta_miel
        ),

        ofreceVisitas: Boolean(
          detalle.ofrece_visitas
        ),

        especies: (
          Array.isArray(detalle.especies)
            ? detalle.especies
            : []
        ).map((s) => ({
          id:
            s.especieId ??
            s.especie_id ??
            s.id,

          especieId:
            s.especieId ??
            s.especie_id ??
            s.id,

          nombre:
            s.nombre ??
            s.nombre_comun ??
            "",

          cientifico:
            s.nombreCientifico ??
            s.nombre_cientifico ??
            s.cientifico ??
            "",

          maya: s.maya ?? "",

          cajasTecnificadas: Number(
            s.cajasTecnificadas ??
            s.cantidad_cajas ??
            0
          ),

          jobones: Number(
            s.jobones ??
            s.cantidad_jobones ??
            0
          ),
        })),

        imagenes: imagenes.slice(0, MAX_FOTOS),
      };

      if (
        draft.latitude == null ||
        draft.longitude == null
      ) {
        throw new Error(
          "No se recuperaron las coordenadas del borrador. " +
          "Para no perder la ubicación, " +
          "inténtalo de nuevo en un momento."
        );
      }

      if (typeof replaceDraft === "function") {
        replaceDraft(draft);
      } else {
        resetDraft();
        updateDraft(draft);
      }

      navigation.navigate("RegisterStep1");
    } catch (err) {
      mostrarAviso(
        "No se pudo abrir el borrador",
        err?.message ?? "Error inesperado."
      );
    } finally {
      setOcupado(null);
    }
  };

  /* ===================================
     ENVIAR A REVISIÓN
  =================================== */

  const enviarRevision = async (item) => {
    if (ocupado !== null || !editable(item)) {
      return;
    }

    const esCorreccion =
      estadoSolicitud(item) === "correccion";

    const acepto = await confirmar(
      esCorreccion
        ? "Reenviar corrección"
        : "Enviar a revisión",
      `¿Confirmas que los datos de «${item.nombre}» ` +
        "están completos? Después del envío no podrás editarlos libremente."
    );

    if (!acepto) return;

    setOcupado(item.id);

    try {
      await enviarBorradorARevisionRequest(item.id);

      mostrarAviso(
        "Solicitud enviada",
        "El registro fue enviado a revisión correctamente."
      );

      recargar();
    } catch (err) {
      mostrarAviso(
        "No se pudo enviar",
        err?.message ??
          "Error al enviar a revisión."
      );
    } finally {
      setOcupado(null);
    }
  };

  /* ===================================
     CONTACTO PÚBLICO DE UN APROBADO SIN TELÉFONO
     (el teléfono es obligatorio para publicar)
  =================================== */

  const [contacto, setContacto] = useState(null);

  // Motivo de corrección del registro básico, por meliponario.
  const [correcciones, setCorrecciones] = useState({});

  useEffect(() => {
    let activo = true;
    const pendientes = registros.filter(
      (i) => estadoSolicitud(i) === "correccion" && correcciones[String(i.id)] === undefined
    );
    for (const item of pendientes) {
      obtenerCorreccionRequest(item.id).then((texto) => {
        if (activo) setCorrecciones((c) => ({ ...c, [String(item.id)]: texto }));
      });
    }
    return () => {
      activo = false;
    };
  }, [registros]);

  // Estado operativo (activo, inactivo, suspendido, fuera de operación).
  const cambiarEstado = async (item, estado) => {
    if (estado === item.estado_operativo) return;
    const info = infoEstadoOperativo(estado);
    const ok = await confirmar(
      "Cambiar estado",
      estado === "fuera_de_operacion"
        ? `«${item.nombre}» quedará como «${info.label}» y no se mostrará en el mapa público. ¿Continuar?`
        : `«${item.nombre}» quedará como «${info.label}». ¿Continuar?`
    );
    if (!ok) return;

    setOcupado(item.id);
    try {
      await cambiarEstadoOperativoRequest(item.id, estado);
      mostrarAviso("Estado actualizado", `Ahora aparece como «${info.label}».`);
      recargar();
    } catch (err) {
      mostrarAviso("No se pudo cambiar el estado", err?.message ?? "Inténtalo de nuevo.");
    } finally {
      setOcupado(null);
    }
  };

  // Solicitud de baja (la resuelve el administrador general).
  const [baja, setBaja] = useState(null);

  const enviarBaja = async () => {
    setBaja((b) => ({ ...b, guardando: true, error: "" }));
    try {
      await solicitarDesactivacionRequest(baja.item.id, baja.motivo);
      setBaja(null);
      mostrarAviso(
        "Solicitud enviada",
        "El administrador revisará tu solicitud de baja y te avisaremos la decisión."
      );
      recargar();
    } catch (err) {
      setBaja((b) => ({
        ...b,
        guardando: false,
        error: err?.message ?? "No se pudo enviar la solicitud.",
      }));
    }
  };

  const guardarContacto = async () => {
    const telefono = String(contacto?.telefono ?? "").trim();
    const nombre = String(contacto?.nombre ?? "").trim();

    if (!/^\d{10}$/.test(telefono.replace(/\D/g, ""))) {
      setContacto((c) => ({ ...c, error: "Escribe un teléfono de 10 dígitos." }));
      return;
    }

    if (nombre && (nombre.length < 3 || nombre.length > 180)) {
      setContacto((c) => ({ ...c, error: "El nombre debe tener de 3 a 180 caracteres, o déjalo vacío." }));
      return;
    }

    setContacto((c) => ({ ...c, guardando: true, error: "" }));

    try {
      await guardarContactoRequest(contacto.item.id, { telefono, nombre });
      setContacto(null);
      mostrarAviso(
        "Contacto guardado",
        "Cuando tu meliponario cumpla los demás requisitos aparecerá en el mapa."
      );
      recargar();
    } catch (err) {
      setContacto((c) => ({
        ...c,
        guardando: false,
        error: err?.message ?? "No se pudo guardar el contacto.",
      }));
    }
  };

  /* ===================================
     RECUPERAR FOTOS ANTIGUAS
  =================================== */

  const recuperarFotosAntiguas = async (item) => {
    if (ocupado !== null || !editable(item)) {
      return;
    }

    const acepto = await confirmar(
      "Recuperar fotografías antiguas",
      `Se encontraron fotos anteriores de «${item.nombre}» ` +
        "en este dispositivo. ¿Quieres agregarlas a tu registro?"
    );

    if (!acepto) return;

    setOcupado(item.id);

    try {
      await migrarFotosAnteriores(item.id);

      mostrarAviso(
        "Fotografías sincronizadas",
        "Ahora forman parte de tu meliponario."
      );

      recargar();
    } catch (err) {
      mostrarAviso(
        "No se pudieron subir",
        err?.message ??
          "No fue posible migrar las fotografías."
      );
    } finally {
      setOcupado(null);
    }
  };

  /* ===================================
     PANTALLA
  =================================== */

  const conteos = registros.reduce(
    (acc, item) => {
      const grupo = presentacionEstado(item).grupo;
      acc[grupo] = (acc[grupo] ?? 0) + 1;
      return acc;
    },
    { todos: registros.length }
  );

  const nuevoRegistro = () => {
    resetDraft();
    navigation.navigate("RegisterStep1");
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={cargando && registros.length > 0}
            onRefresh={recargar}
            tintColor={C.green}
          />
        }
      >
        <ModernHeader
          eyebrow="MIS REGISTROS"
          title="Mis meliponarios"
          subtitle="Guarda borradores y envíalos a revisión cuando estén listos."
          actions={[{ icon: "refresh", label: "Actualizar", onPress: recargar }]}
          overlap
        />

        {/* PESTAÑAS FLOTANTES CON CONTEOS */}

        <View style={styles.tabs}>
          {[
            ["todos", "Todos"],
            ["borradores", "Borradores"],
            ["pendientes", "Pendientes"],
            ["aprobados", "Aprobados"],
          ].map(([value, label]) => {
            const activo = filtro === value;
            return (
              <TouchableOpacity
                key={value}
                onPress={() => setFiltro(value)}
                style={[styles.tab, activo && styles.tabActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: activo }}
              >
                <Text style={[styles.tabCount, activo && styles.tabTextActive]}>
                  {conteos[value] ?? 0}
                </Text>
                <Text
                  style={[styles.tabText, activo && styles.tabTextActive]}
                  numberOfLines={1}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.inner}>
          {/* REGISTRAR NUEVO */}

          <TouchableOpacity
            style={[styles.newCard, ocupado !== null && styles.disabled]}
            onPress={nuevoRegistro}
            disabled={ocupado !== null}
            accessibilityRole="button"
            activeOpacity={0.88}
          >
            <View style={styles.newIcon}>
              <BeeIcon name="jobon" size={34} color={C.honey} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.newTitle}>Registrar meliponario</Text>
              <Text style={styles.newText}>
                Agrega tus hobones o cajas, especies y fotos.
              </Text>
            </View>
            <View style={styles.newPlus}>
              <Ionicons name="add" size={24} color="white" />
            </View>
          </TouchableOpacity>

          {/* GUARDADOS EN EL TELÉFONO (SIN CONEXIÓN) */}

          {enTelefono.length > 0 && (
            <View style={styles.pendientesBox}>
              <View style={styles.pendientesCabeza}>
                <Ionicons name="phone-portrait-outline" size={20} color="#8A5A00" />
                <Text style={styles.pendientesTitulo}>
                  Guardados en este teléfono ({enTelefono.length})
                </Text>
              </View>
              <Text style={styles.pendientesTexto}>
                Se suben automáticamente cuando hay conexión.
              </Text>
              {enTelefono.map((job) => (
                <View key={job.id} style={styles.pendienteFila}>
                  <Text style={styles.pendienteNombre} numberOfLines={1}>
                    {job.draft?.nombre || "Meliponario sin nombre"}
                  </Text>
                  <Text
                    style={[
                      styles.pendienteEstado,
                      job.status === "needs_action" && { color: "#B42318" },
                    ]}
                  >
                    {job.status === "needs_action"
                      ? `Requiere revisión: ${job.lastError ?? ""}`
                      : job.status === "syncing"
                        ? "Subiendo…"
                        : job.status === "photos_pending"
                          ? "Datos subidos · faltan fotos"
                          : "Pendiente de subir"}
                  </Text>
                  {editableEnTelefono(job) && (
                    <View style={styles.pendienteAcciones}>
                      <TouchableOpacity
                        style={styles.pendienteAccion}
                        onPress={() => editarEnTelefono(job)}
                        accessibilityRole="button"
                      >
                        <Ionicons name="create-outline" size={16} color="#075A3D" />
                        <Text style={styles.pendienteAccionTexto}>Editar</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.pendienteAccion}
                        onPress={() => descartarEnTelefono(job)}
                        accessibilityRole="button"
                      >
                        <Ionicons name="trash-outline" size={16} color="#B42318" />
                        <Text style={[styles.pendienteAccionTexto, { color: "#B42318" }]}>Descartar</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              ))}
              <TouchableOpacity
                style={[styles.pendientesBoton, subiendoPendientes && { opacity: 0.6 }]}
                disabled={subiendoPendientes}
                onPress={async () => {
                  setSubiendoPendientes(true);
                  try {
                    await syncPendingRegistrations();
                  } catch (e) {
                    console.warn("SUBIR PENDIENTES", e?.message);
                  } finally {
                    setSubiendoPendientes(false);
                    recargar();
                  }
                }}
                accessibilityRole="button"
              >
                {subiendoPendientes ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text style={styles.pendientesBotonTexto}>Subir ahora</Text>
                )}
              </TouchableOpacity>
            </View>
          )}

          {/* BUSCAR POR NOMBRE */}

          {registros.length > 0 && (
            <View style={styles.search}>
              <Ionicons name="search-outline" size={19} color={C.gray} />
              <TextInput
                style={styles.searchInput}
                value={buscar}
                onChangeText={setBuscar}
                placeholder="Buscar por nombre"
                placeholderTextColor={C.gray}
                returnKeyType="search"
                accessibilityLabel="Buscar meliponario por nombre"
              />
              {!!buscar && (
                <TouchableOpacity
                  onPress={() => setBuscar("")}
                  accessibilityLabel="Borrar búsqueda"
                  hitSlop={10}
                >
                  <Ionicons name="close-circle" size={19} color={C.gray} />
                </TouchableOpacity>
              )}
            </View>
          )}

          {cargando && registros.length === 0 && (
            <ActivityIndicator
              color={C.green}
              size="large"
              style={{ marginVertical: 28 }}
            />
          )}

          {!!error && (
            <View style={styles.error}>
              <Ionicons name="alert-circle-outline" size={18} color={C.red} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {!cargando && !error && visibles.length === 0 && (
            <View style={styles.emptyBox}>
              <View style={styles.emptyIcon}>
                <BeeIcon name="abeja" size={38} color={C.green} />
              </View>
              <Text style={styles.emptyTitle}>
                {!registros.length
                  ? "Aún no tienes registros"
                  : buscar
                    ? "Sin coincidencias"
                    : "Nada en esta categoría"}
              </Text>
              <Text style={styles.emptyText}>
                {registros.length
                  ? buscar
                    ? `Ningún meliponario se llama «${buscar}»${filtro !== "todos" ? " en esta pestaña" : ""}.`
                    : "Prueba con otra pestaña."
                  : "Registra tu primer meliponario con el botón de arriba."}
              </Text>
            </View>
          )}

          {visibles.map((item) => {
            const estado = presentacionEstado(item);
            const puedeEditar = editable(item);
            const portada = portadas[String(item.id)];
            const aprobado = estadoSolicitud(item) === "aprobada";

            return (
              <View key={String(item.id)} style={styles.card}>
                {/* PORTADA CON ESTADO */}

                <TouchableOpacity
                  style={styles.cover}
                  onPress={() => abrirDetalle(item)}
                  activeOpacity={0.9}
                  disabled={ocupado !== null}
                  accessibilityLabel={`Ver detalles de ${item.nombre || "meliponario"}`}
                >
                  {portada ? (
                    <Image
                      source={{ uri: portada }}
                      style={styles.coverImage}
                      resizeMode="cover"
                    />
                  ) : (
                    <BeeIcon name="jobon" size={64} color={C.green} />
                  )}

                  <View style={[styles.badge, { backgroundColor: estado.bg }]}>
                    <HexDot color={estado.fg} size={8} />
                    <Text style={[styles.badgeText, { color: estado.fg }]}>
                      {estado.titulo}
                    </Text>
                  </View>

                  <View style={styles.visibility}>
                    <Ionicons
                      name={
                        item.visibilidad === "publico"
                          ? "globe-outline"
                          : "lock-closed-outline"
                      }
                      size={13}
                      color={C.dark}
                    />
                    <Text style={styles.visibilityText}>
                      {item.visibilidad === "publico" ? "Público" : "Privado"}
                    </Text>
                  </View>
                </TouchableOpacity>

                <View style={styles.cardBody}>
                  <Text style={styles.name} numberOfLines={2}>
                    {item.nombre || "Meliponario"}
                  </Text>

                  {!!item.descripcion && (
                    <Text style={styles.description} numberOfLines={2}>
                      {item.descripcion}
                    </Text>
                  )}

                  {estadoSolicitud(item) === "correccion" && (
                    <View style={styles.correccion}>
                      <Ionicons name="create-outline" size={18} color="#926000" />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.correccionTitulo}>
                          Lo que pidió corregir el trabajador de campo
                        </Text>
                        <Text style={styles.correccionTexto}>
                          {correcciones[String(item.id)] === undefined
                            ? "Cargando el mensaje…"
                            : correcciones[String(item.id)] ||
                              "Revisa tus datos y vuelve a enviarlos."}
                        </Text>
                      </View>
                    </View>
                  )}

                  {!!visitas[String(item.id)] && (
                    <View style={styles.visita}>
                      <Ionicons name="calendar-outline" size={18} color={C.green} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.visitaTitulo}>
                          {TIPOS_VISITA[visitas[String(item.id)].tipo_visita] ?? "Visita técnica"}
                        </Text>
                        <Text style={styles.visitaTexto}>
                          {formatearProgramacion(
                            visitas[String(item.id)].fecha_programada,
                            visitas[String(item.id)].hora_programada
                          ) || "Asignada · el trabajador de campo está por programar el día"}
                        </Text>
                      </View>
                    </View>
                  )}

                  {aprobado && (
                    <RequisitosPublicacion
                      item={item}
                      aprobado
                      onAgregarContacto={() =>
                        setContacto({ item, telefono: "", nombre: "" })
                      }
                    />
                  )}

                  {/* ESTADO OPERATIVO */}

                  {!puedeEditar && (
                    <View style={styles.operativo}>
                      <FilterSelect
                        label="Estado operativo"
                        icon="bee:jobon"
                        value={item.estado_operativo ?? "activo"}
                        options={ESTADOS_OPERATIVOS.map((e) => ({
                          value: e.value,
                          label: e.label,
                          sub: e.sub,
                        }))}
                        onChange={(v) => cambiarEstado(item, v)}
                        disabled={ocupado !== null}
                        note="Este estado se muestra como etiqueta en tu ficha. «Fuera de operación» la oculta del mapa público."
                      />
                    </View>
                  )}

                  {/* ACCIONES */}

                  <View style={styles.actions}>
                    <Action
                      title="Detalles"
                      icon="eye-outline"
                      onPress={() => abrirDetalle(item)}
                      disabled={ocupado !== null}
                    />

                    {puedeEditar && (
                      <Action
                        title={
                          estadoSolicitud(item) === "correccion"
                            ? "Corregir"
                            : "Editar"
                        }
                        icon="create-outline"
                        onPress={() => editarBorrador(item)}
                        disabled={ocupado !== null}
                      />
                    )}

                  </View>

                  {puedeEditar && (
                    <Action
                      title={
                        estadoSolicitud(item) === "correccion"
                          ? "Reenviar corrección"
                          : "Enviar a revisión"
                      }
                      icon="send"
                      primary
                      wide
                      onPress={() => enviarRevision(item)}
                      disabled={ocupado !== null}
                    />
                  )}

                  {puedeEditar && fotosAntiguas[String(item.id)] && !portada && (
                    <Action
                      title="Agregar fotos anteriores"
                      icon="cloud-upload-outline"
                      wide
                      onPress={() => recuperarFotosAntiguas(item)}
                      disabled={ocupado !== null}
                    />
                  )}

                  {!puedeEditar && item.estado_operativo === "activo" && (
                    <TouchableOpacity
                      style={styles.bajaLink}
                      onPress={() => setBaja({ item, motivo: "" })}
                      disabled={ocupado !== null}
                      accessibilityRole="button"
                    >
                      <Ionicons name="trash-outline" size={15} color={C.red} />
                      <Text style={styles.bajaText}>Solicitar la baja del meliponario</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>

      <Modal
        visible={baja !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setBaja(null)}
      >
        <View style={[styles.modalBackdrop, altoTeclado > 0 && { paddingBottom: altoTeclado }]}>
          <View style={styles.modalCard}>
            <View style={[styles.modalIcon, { backgroundColor: "#FDECEC" }]}>
              <Ionicons name="trash-outline" size={22} color={C.red} />
            </View>

            <Text style={styles.modalTitle}>Solicitar la baja</Text>
            <Text style={styles.modalText}>
              El administrador general revisará tu solicitud para «{baja?.item?.nombre}».
              Si la aprueba, el meliponario quedará inactivo. Explica el motivo.
            </Text>

            <TextInput
              value={baja?.motivo ?? ""}
              onChangeText={(t) => setBaja((b) => ({ ...b, motivo: t, error: "" }))}
              placeholder="Motivo (10 a 1000 caracteres)"
              placeholderTextColor={C.gray}
              maxLength={1000}
              multiline
              accessibilityLabel="Motivo de la baja"
              style={[styles.modalInput, { minHeight: 100, textAlignVertical: "top", paddingTop: 12 }]}
            />

            {!!baja?.error && <Text style={styles.modalError}>{baja.error}</Text>}

            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setBaja(null)}
                disabled={baja?.guardando}
                style={[styles.modalButton, styles.modalCancel]}
              >
                <Text style={styles.modalCancelText}>Cancelar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={enviarBaja}
                disabled={baja?.guardando || String(baja?.motivo ?? "").trim().length < 10}
                style={[
                  styles.modalButton,
                  { backgroundColor: C.red },
                  (baja?.guardando || String(baja?.motivo ?? "").trim().length < 10) &&
                    styles.disabled,
                ]}
              >
                {baja?.guardando ? (
                  <ActivityIndicator color={C.white} />
                ) : (
                  <Text style={styles.modalSaveText}>Enviar solicitud</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={contacto !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setContacto(null)}
      >
        <View style={[styles.modalBackdrop, altoTeclado > 0 && { paddingBottom: altoTeclado }]}>
          <View style={styles.modalCard}>
            <View style={styles.modalIcon}>
              <Ionicons name="call" size={22} color={C.green} />
            </View>

            <Text style={styles.modalTitle}>Teléfono de contacto</Text>
            <Text style={styles.modalText}>
              Se mostrará en el mapa público junto con «{contacto?.item?.nombre}».
              Escribe 10 dígitos; puede ser tuyo, de una cooperativa o de quien atiende.
            </Text>

            <TextInput
              value={contacto?.telefono ?? ""}
              onChangeText={(t) => setContacto((c) => ({ ...c, telefono: t, error: "" }))}
              placeholder="Ej. 985 123 4567"
              placeholderTextColor={C.gray}
              keyboardType="phone-pad"
              maxLength={14}
              accessibilityLabel="Teléfono de contacto (10 dígitos)"
              style={styles.modalInput}
            />

            {!!contacto?.error && (
              <Text style={styles.modalError}>{contacto.error}</Text>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setContacto(null)}
                disabled={contacto?.guardando}
                style={[styles.modalButton, styles.modalCancel]}
              >
                <Text style={styles.modalCancelText}>Cancelar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={guardarContacto}
                disabled={contacto?.guardando}
                style={[
                  styles.modalButton,
                  styles.modalSave,
                  contacto?.guardando && styles.disabled,
                ]}
              >
                {contacto?.guardando ? (
                  <ActivityIndicator color={C.white} />
                ) : (
                  <Text style={styles.modalSaveText}>Guardar</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const SOMBRA = "0px 4px 14px rgba(6, 73, 46, 0.12)";

const styles = StyleSheet.create({
  pendientesBox: {
    marginTop: -4,
    marginBottom: 16,
    padding: 14,
    borderRadius: 20,
    backgroundColor: "#FFF6DF",
    borderWidth: 1,
    borderColor: "#F1D9A0",
  },
  pendientesCabeza: { flexDirection: "row", alignItems: "center", gap: 8 },
  pendientesTitulo: { color: "#8A5A00", fontWeight: "900", fontSize: 15 },
  pendientesTexto: { color: "#8A5A00", fontSize: 12, marginTop: 4 },
  pendienteFila: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: "#F1D9A0" },
  pendienteNombre: { color: "#15261F", fontWeight: "800", fontSize: 14 },
  pendienteEstado: { color: "#8A5A00", fontSize: 12, marginTop: 2 },
  pendienteAcciones: { flexDirection: "row", gap: 8, marginTop: 8 },
  pendienteAccion: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#F1D9A0",
  },
  pendienteAccionTexto: { color: "#075A3D", fontWeight: "800", fontSize: 13 },
  pendientesBoton: {
    marginTop: 12,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#8A5A00",
    alignItems: "center",
    justifyContent: "center",
  },
  pendientesBotonTexto: { color: "white", fontWeight: "900", fontSize: 14 },

  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: -6,
    marginBottom: 16,
    paddingHorizontal: 14,
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: "white",
    boxShadow: "0px 4px 14px rgba(6, 73, 46, 0.10)",
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    color: C.green,
    paddingVertical: 10,
    outlineStyle: "none",
  },

  visita: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 10,
    padding: 12,
    borderRadius: 16,
    backgroundColor: "#E7F0E8",
  },
  visitaTitulo: { color: C.green, fontWeight: "900", fontSize: 13 },
  visitaTexto: { color: C.green, fontSize: 13, marginTop: 2 },

  screen: {
    flex: 1,
    backgroundColor: C.cream,
  },
  content: {
    paddingBottom: 110,
  },
  inner: {
    paddingHorizontal: 20,
  },

  /* Pestañas */
  tabs: {
    flexDirection: "row",
    gap: 4,
    marginHorizontal: 20,
    marginTop: -30,
    padding: 5,
    borderRadius: 24,
    backgroundColor: C.white,
    boxShadow: "0px 6px 20px rgba(6, 73, 46, 0.18)",
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    borderRadius: 19,
  },
  tabActive: {
    backgroundColor: C.green,
  },
  tabCount: {
    color: C.dark,
    fontSize: 18,
    fontWeight: "900",
  },
  tabText: {
    color: C.gray,
    fontSize: 11,
    fontWeight: "800",
  },
  tabTextActive: {
    color: C.white,
  },

  /* Nuevo registro */
  newCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 18,
    marginBottom: 18,
    padding: 14,
    borderRadius: 22,
    backgroundColor: "#FFF6DF",
    borderWidth: 1.5,
    borderColor: "#F3DFA6",
    borderStyle: "dashed",
  },
  newIcon: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: C.white,
    alignItems: "center",
    justifyContent: "center",
  },
  newTitle: {
    color: C.dark,
    fontSize: 16,
    fontWeight: "900",
  },
  newText: {
    color: "#7A6A3C",
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  newPlus: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.honey,
    alignItems: "center",
    justifyContent: "center",
  },

  /* Tarjeta */
  card: {
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: C.white,
    marginBottom: 18,
    boxShadow: SOMBRA,
  },
  cover: {
    height: 160,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.soft,
  },
  coverImage: {
    ...StyleSheet.absoluteFillObject,
    height: "100%",
    width: "100%",
  },
  badge: {
    position: "absolute",
    top: 12,
    left: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxWidth: "70%",
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "900",
    flexShrink: 1,
  },
  visibility: {
    position: "absolute",
    top: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 6,
    backgroundColor: "rgba(255,255,255,0.92)",
  },
  visibilityText: {
    color: C.dark,
    fontSize: 11,
    fontWeight: "800",
  },
  cardBody: {
    padding: 16,
  },
  name: {
    color: C.text,
    fontSize: 20,
    fontWeight: "900",
    lineHeight: 26,
  },
  description: {
    fontSize: 13,
    color: C.gray,
    marginTop: 4,
    lineHeight: 19,
  },

  /* Acciones */
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
  },
  action: {
    flexGrow: 1,
    flexBasis: "30%",
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: C.soft,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
  },
  actionWide: {
    flexBasis: "auto",
    marginTop: 8,
  },
  primaryAction: {
    backgroundColor: C.green,
  },
  disabled: {
    opacity: 0.55,
  },
  actionLabel: {
    fontSize: 13,
    fontWeight: "900",
    color: C.green,
    textAlign: "center",
  },
  primaryActionLabel: {
    color: C.white,
  },

  /* Visita */
  visitaBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: C.soft,
    borderRadius: 16,
    padding: 10,
    marginTop: 12,
  },
  visitaIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: C.green,
    alignItems: "center",
    justifyContent: "center",
  },
  visitaLabel: { fontSize: 11, fontWeight: "800", color: C.gray },
  visitaText: { fontSize: 13, fontWeight: "800", color: C.dark },

  /* Requisitos de publicación */
  publicado: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: "#E5F3DF",
  },
  publicadoIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#257849",
    alignItems: "center",
    justifyContent: "center",
  },
  publicadoTitle: { fontSize: 14, fontWeight: "900", color: "#1E5F3A" },
  publicadoText: { fontSize: 12, color: "#3F6B50", marginTop: 1 },
  requisitos: {
    marginTop: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: "#F8F6EF",
  },
  requisitosHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  requisitosTitle: { fontSize: 14, fontWeight: "900", color: C.dark },
  requisitosCount: { fontSize: 13, fontWeight: "900", color: C.green },
  progress: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "#E6E1D5",
    marginTop: 8,
    marginBottom: 6,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 3,
    backgroundColor: C.honey,
  },
  requisito: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginTop: 7,
  },
  check: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: "#C9C5BA",
    alignItems: "center",
    justifyContent: "center",
  },
  checkOk: {
    backgroundColor: "#257849",
    borderColor: "#257849",
  },
  requisitoText: { flex: 1, fontSize: 13, color: C.gray },
  requisitoOk: { color: C.text, fontWeight: "700" },
  requisitoButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 12,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.white,
  },
  requisitoButtonText: { fontSize: 13, fontWeight: "900", color: C.green },

  requisitoNota: {
    fontSize: 12,
    lineHeight: 17,
    color: C.gray,
    marginTop: 10,
  },
  correccion: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: "#FFF6DF",
  },
  correccionTitulo: { fontSize: 12, fontWeight: "900", color: "#926000" },
  correccionTexto: { fontSize: 14, lineHeight: 20, color: C.text, marginTop: 3 },
  operativo: { marginTop: 12 },
  bajaLink: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    gap: 6,
    marginTop: 14,
    paddingVertical: 6,
  },
  bajaText: { color: C.red, fontSize: 13, fontWeight: "800" },
  notice: {
    flexDirection: "row",
    gap: 6,
    marginTop: 14,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: C.gray,
  },

  /* Avisos */
  error: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: "#FFF0F0",
    borderRadius: 16,
    padding: 14,
    marginBottom: 18,
  },
  errorText: {
    flex: 1,
    color: C.red,
    lineHeight: 20,
  },
  emptyBox: {
    paddingVertical: 28,
    alignItems: "center",
    gap: 6,
  },
  emptyIcon: {
    width: 70,
    height: 70,
    borderRadius: 24,
    backgroundColor: C.soft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  emptyTitle: {
    color: C.dark,
    fontSize: 17,
    fontWeight: "900",
  },
  emptyText: {
    color: C.gray,
    fontSize: 13,
    textAlign: "center",
  },

  /* Ventana de contacto */
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    backgroundColor: C.white,
    borderRadius: 26,
    padding: 22,
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
  },
  modalIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: C.soft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  modalTitle: { fontSize: 20, fontWeight: "900", color: C.dark },
  modalText: { fontSize: 13, color: C.gray, marginTop: 6, lineHeight: 19 },
  modalInput: {
    marginTop: 12,
    minHeight: 50,
    borderRadius: 16,
    backgroundColor: "#F8F6EF",
    paddingHorizontal: 14,
    fontSize: 16,
    color: C.text,
  },
  modalError: { color: C.red, fontSize: 13, marginTop: 10 },
  modalActions: { flexDirection: "row", gap: 10, marginTop: 18 },
  modalButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
  },
  modalCancel: { backgroundColor: C.soft },
  modalCancelText: { fontWeight: "900", color: C.green },
  modalSave: { backgroundColor: C.green },
  modalSaveText: { fontWeight: "900", color: C.white },
});
