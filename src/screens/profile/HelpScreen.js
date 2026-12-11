import React, { useState } from "react";
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import ModernHeader, { UI } from "../../components/ModernHeader";
import { useAuth } from "../../context/AuthContext";
import { navigationRef } from "../../navigation/navigationRef";
import { SOPORTE } from "../../config/soporte";
import { numeroWhatsApp } from "../../components/ContactarSheet";
import appConfig from "../../../app.json";

const FIELD_WORKER_ROLE_ID = 4;
const COORDINATOR_ROLE_ID = 3;

/*
 * Preguntas frecuentes por tema. Cada tema indica para quién aplica:
 * "todos", "cliente" (incluye visitantes), "trabajador" o "coordinador".
 */
const TEMAS = [
  {
    para: "todos",
    icono: "information-circle-outline",
    titulo: "¿Qué es KaabMap?",
    preguntas: [
      [
        "¿Para qué sirve la app?",
        "KaabMap reúne los meliponarios de Yucatán: lugares donde se crían abejas nativas sin aguijón (como la Xunán Kab). Puedes encontrarlos en el mapa, conocer sus especies y productos, y registrar el tuyo para que otras personas lo conozcan.",
      ],
      [
        "¿Necesito una cuenta?",
        "No para explorar. Sin cuenta puedes ver el mapa, buscar y filtrar meliponarios. Para registrar un meliponario, mostrar tus productos y recibir avisos necesitas crear una cuenta.",
      ],
    ],
  },
  {
    para: "todos",
    icono: "map-outline",
    titulo: "Explorar el mapa",
    preguntas: [
      [
        "¿Cómo encuentro un meliponario?",
        "En Inicio escribe un nombre, lugar o especie en el buscador, o usa los filtros de Municipio, Localidad y Especie. Los botones Miel, Visitas y Ambos muestran solo los que venden miel, reciben visitas o las dos cosas.",
      ],
      [
        "¿Cómo llego a un meliponario?",
        "Toca su marcador en el mapa y luego «Cómo llegar». Se abrirá tu app de mapas con la ruta. En «Ver detalles» encontrarás sus fotos, especies y forma de contacto.",
      ],
    ],
  },
  {
    para: "cliente",
    icono: "add-circle-outline",
    titulo: "Registrar mi meliponario",
    preguntas: [
      [
        "¿Cuáles son los pasos?",
        "Ve a «Mis registros» › «Registrar meliponario» y completa 4 pasos:\n\n1. General: nombre, teléfono, descripción, para qué es (visitas, venta de miel o ambas) y de 2 a 5 fotos.\n2. Ubicación: municipio, localidad y el punto exacto en el mapa (o «Usar mi ubicación»).\n3. Especies: qué abejas tienes y cuántas cajas tecnificadas y hobones.\n4. Confirmar: revisa los datos y, si quieres, agrega tus productos.",
      ],
      [
        "¿Puedo dejarlo a medias?",
        "Sí. «Guardar borrador» guarda lo que llevas y puedes terminarlo después desde «Mis registros». Cuando esté completo, elige «Enviar a revisión».",
      ],
      [
        "¿Funciona sin señal?",
        "Sí. Puedes llenar el registro, ubicarlo en el mapa de Yucatán y tomar las fotos sin conexión. Se envía solo cuando el teléfono vuelve a tener internet.",
      ],
    ],
  },
  {
    para: "cliente",
    icono: "git-branch-outline",
    titulo: "Revisión y publicación",
    preguntas: [
      [
        "¿Qué pasa después de enviarlo?",
        "Un trabajador de campo de tu zona revisa los datos. Si todo está bien, lo aprueba; si falta algo, te pide una corrección. Después se programa una visita técnica a tu meliponario. Cuando esa visita queda aprobada, tu meliponario se publica en el mapa.",
      ],
      [
        "¿Qué significa cada estado?",
        "• Borrador: todavía no lo envías.\n• En revisión: un trabajador de campo lo está revisando.\n• Corrección solicitada: necesitas cambiar algo (verás el comentario).\n• Aprobado: se programará la visita técnica.\n• Público: ya aparece en el mapa para todos.",
      ],
      [
        "Me pidieron una corrección, ¿qué hago?",
        "En «Mis registros» abre el meliponario, lee el comentario, haz los cambios y toca «Guardar y reenviar corrección». Así el trabajador de campo recibe la versión corregida.",
      ],
      [
        "¿Cuándo será la visita técnica?",
        "Cuando el trabajador de campo programe el día lo verás en la tarjeta del meliponario en «Mis registros» y te llegará un aviso en la campana de Inicio.",
      ],
    ],
  },
  {
    para: "cliente",
    icono: "pricetag-outline",
    titulo: "Mis productos",
    preguntas: [
      [
        "¿Cómo agrego mis productos?",
        "En «Cuenta» › «Mis productos» puedes agregar miel, propóleo, polen u otros productos con su foto, presentación y el punto de venta donde se pueden comprar. Se muestran junto a tu meliponario cuando está publicado.",
      ],
    ],
  },
  {
    para: "trabajador",
    icono: "clipboard-outline",
    titulo: "Trabajo de campo",
    preguntas: [
      [
        "¿Cómo reviso una solicitud?",
        "En «Revisiones» aparecen los registros de tu zona. Toma la solicitud, revisa los datos y elige aprobar o pedir corrección. Si pides corrección, explica con claridad qué debe cambiar el productor.",
      ],
      [
        "¿Cómo programo una visita?",
        "Cuando el coordinador te asigna un meliponario, ábrelo en tus visitas y elige el día (y la hora si ya la sabes). El productor verá la fecha en su app.",
      ],
      [
        "¿Cómo lleno la ficha técnica?",
        "En el lugar abre la visita y llena la ficha: especies, cajas, hobones, preguntas y fotos de evidencia. Lo que capturas se guarda en el teléfono aunque no tengas señal; «Guardar borrador» lo guarda en tu cuenta y «Enviar» lo manda al coordinador.",
      ],
      [
        "Me devolvieron una ficha",
        "Te llegará el aviso «Ficha técnica devuelta» con el comentario del coordinador. Abre la visita, corrige lo que se indica y vuelve a enviarla.",
      ],
    ],
  },
  {
    para: "coordinador",
    icono: "git-network-outline",
    titulo: "Coordinación",
    preguntas: [
      [
        "¿Cómo asigno una visita?",
        "En «Coordinación» › «Visitas» aparecen los meliponarios aprobados que esperan su primera visita. Elige el grupo y el trabajador; él programará el día.",
      ],
      [
        "¿Cómo reviso una ficha técnica?",
        "En «Revisiones técnicas» abre la ficha enviada, revisa los datos y fotos, y apruébala o devuélvela con un comentario. Al aprobarla, el meliponario se publica en el mapa.",
      ],
      [
        "¿Dónde veo el avance?",
        "«Calendario» muestra las visitas programadas por día y «Reportes» tiene gráficas y la exportación a PDF.",
      ],
    ],
  },
  {
    para: "todos",
    icono: "person-circle-outline",
    titulo: "Mi cuenta",
    preguntas: [
      [
        "¿Cómo cambio mis datos o mi foto?",
        "En «Cuenta» puedes editar tu nombre, apellidos, teléfono y foto de perfil.",
      ],
      [
        "Olvidé mi contraseña",
        "En «Iniciar sesión» toca «¿Olvidaste tu contraseña?» y escribe tu correo. Te llegará un enlace; ábrelo en tu teléfono para crear una contraseña nueva. El enlace vence en 1 hora.",
      ],
      [
        "No me llegó el correo",
        "Revisa la carpeta de correo no deseado (spam) y que el correo esté bien escrito. Si pediste varios seguidos, espera unos minutos antes de solicitar otro.",
      ],
      [
        "¿Dónde veo mis avisos?",
        "En la campana de Inicio. El número rojo indica cuántos avisos tienes sin leer.",
      ],
    ],
  },
];

function aplica(tema, rol) {
  if (tema.para === "todos") return true;
  if (tema.para === "trabajador") return rol === FIELD_WORKER_ROLE_ID;
  if (tema.para === "coordinador") return rol === COORDINATOR_ROLE_ID;
  return rol !== FIELD_WORKER_ROLE_ID && rol !== COORDINATOR_ROLE_ID;
}

function Pregunta({ pregunta, respuesta }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <View style={s.pregunta}>
      <TouchableOpacity
        style={s.preguntaFila}
        onPress={() => setAbierta((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: abierta }}
      >
        <Text style={s.preguntaTexto}>{pregunta}</Text>
        <Ionicons
          name={abierta ? "chevron-up" : "chevron-down"}
          size={18}
          color={UI.gray}
        />
      </TouchableOpacity>
      {abierta && <Text style={s.respuesta}>{respuesta}</Text>}
    </View>
  );
}

function BotonContacto({ icono, titulo, detalle, onPress }) {
  return (
    <TouchableOpacity style={s.contacto} onPress={onPress} accessibilityRole="button">
      <View style={s.contactoIcono}>
        <Ionicons name={icono} size={22} color={UI.action} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.contactoTitulo}>{titulo}</Text>
        <Text style={s.contactoDetalle}>{detalle}</Text>
      </View>
      <Ionicons name="open-outline" size={18} color={UI.gray} />
    </TouchableOpacity>
  );
}

export default function HelpScreen({ navigation }) {
  const { isAuthenticated, perfil } = useAuth();
  const rol = isAuthenticated ? Number(perfil?.rol_id) : null;
  const temas = TEMAS.filter((t) => aplica(t, rol));

  const abrir = (url) => Linking.openURL(url).catch(() => {});

  const contactos = [
    SOPORTE.whatsapp && {
      icono: "logo-whatsapp",
      titulo: "WhatsApp",
      detalle: SOPORTE.whatsapp,
      url: `https://wa.me/${numeroWhatsApp(SOPORTE.whatsapp)}?text=${encodeURIComponent("Hola, necesito ayuda con KaabMap.")}`,
    },
    SOPORTE.correo && {
      icono: "mail-outline",
      titulo: "Correo electrónico",
      detalle: SOPORTE.correo,
      url: `mailto:${SOPORTE.correo}?subject=${encodeURIComponent("Ayuda con KaabMap")}`,
    },
    SOPORTE.telefono && {
      icono: "call-outline",
      titulo: "Llamar",
      detalle: SOPORTE.telefono,
      url: `tel:${SOPORTE.telefono}`,
    },
  ].filter(Boolean);

  return (
    <View style={s.container}>
      <ScrollView contentContainerStyle={s.content}>
        <ModernHeader
          eyebrow="AYUDA Y SOPORTE"
          title="¿En qué te ayudamos?"
          subtitle="Respuestas rápidas sobre cómo funciona KaabMap."
          onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
        />

        <View style={s.body}>
          {temas.map((tema) => (
            <View key={tema.titulo} style={s.tema}>
              <View style={s.temaCabecera}>
                <Ionicons name={tema.icono} size={20} color={UI.action} />
                <Text style={s.temaTitulo}>{tema.titulo}</Text>
              </View>
              {tema.preguntas.map(([p, r]) => (
                <Pregunta key={p} pregunta={p} respuesta={r} />
              ))}
            </View>
          ))}

          <Text style={s.seccion}>Contáctanos</Text>
          {contactos.length ? (
            <>
              {contactos.map((c) => (
                <BotonContacto
                  key={c.titulo}
                  icono={c.icono}
                  titulo={c.titulo}
                  detalle={c.detalle}
                  onPress={() => abrir(c.url)}
                />
              ))}
              {SOPORTE.horario ? (
                <Text style={s.nota}>Horario de atención: {SOPORTE.horario}</Text>
              ) : null}
            </>
          ) : (
            <Text style={s.nota}>
              Si tienes dudas sobre tu registro, el trabajador de campo de tu zona
              puede ayudarte durante la revisión o la visita técnica.
            </Text>
          )}

          <TouchableOpacity
            style={s.enlace}
            onPress={() =>
              navigationRef.isReady() &&
              navigationRef.navigate("Auth", { screen: "Terms" })
            }
            accessibilityRole="link"
          >
            <Ionicons name="document-text-outline" size={18} color={UI.action} />
            <Text style={s.enlaceTexto}>Términos y aviso de privacidad</Text>
          </TouchableOpacity>

          <Text style={s.version}>KaabMap versión {appConfig.expo.version}</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: UI.cream },
  content: { paddingBottom: 40 },
  body: { paddingHorizontal: 20, paddingTop: 18 },
  tema: {
    backgroundColor: "white",
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: UI.border,
  },
  temaCabecera: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  temaTitulo: { fontSize: 16, fontWeight: "900", color: UI.text },
  pregunta: { borderTopWidth: 1, borderTopColor: "#F0ECE2", marginTop: 8, paddingTop: 8 },
  preguntaFila: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 4,
  },
  preguntaTexto: { flex: 1, fontSize: 14, fontWeight: "800", color: UI.text },
  respuesta: { fontSize: 14, lineHeight: 21, color: "#3E4A44", marginTop: 6 },
  seccion: { fontSize: 18, fontWeight: "900", color: UI.text, marginTop: 10, marginBottom: 10 },
  contacto: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "white",
    borderRadius: 18,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: UI.border,
  },
  contactoIcono: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  contactoTitulo: { fontSize: 15, fontWeight: "900", color: UI.text },
  contactoDetalle: { fontSize: 13, color: UI.gray, marginTop: 2 },
  nota: { fontSize: 13, lineHeight: 19, color: UI.gray, marginBottom: 10 },
  enlace: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 14 },
  enlaceTexto: { fontSize: 14, fontWeight: "800", color: UI.action },
  version: { fontSize: 12, color: UI.gray, textAlign: "center", marginTop: 10 },
});
