import React, { useCallback, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import ModernHeader, { UI } from "../../components/ModernHeader";
import FilterSelect from "../../components/FilterSelect";
import {
  cambiarZonaGrupoRequest,
  historialGrupoRequest,
  misGruposRequest,
  propagarZonaRosterRequest,
} from "../../services/coordinacionApi";
import { Chip, Estado, aviso, confirmar, fechaHora, s } from "./coordShared";

const EVENTOS = {
  grupo_zona_cambiada: "Zona del grupo cambiada",
  visita_asignada: "Visita asignada",
  miembro_agregado: "Integrante agregado",
  miembro_retirado: "Integrante retirado",
  grupo_creado: "Grupo creado",
};

function textoEvento(e) {
  const d = e.detalles ?? {};
  if (e.tipo_evento === "grupo_zona_cambiada") {
    return `${d.zona_anterior_nombre ?? "—"} → ${d.zona_nueva_nombre ?? "—"}`;
  }
  return [e.trabajador_nombre, d.motivo].filter(Boolean).join(" · ");
}

/*
 * Grupos a cargo del coordinador. Puede elegir la zona de cada grupo
 * entre SUS zonas y, aparte, asignar esa zona al roster. No crea
 * grupos ni cambia nombres o integrantes (eso es de administración).
 */
export default function CoordGruposScreen({ navigation }) {
  const [datos, setDatos] = useState(null);
  const [elegida, setElegida] = useState({}); // grupo_id -> zona_id
  const [ocupado, setOcupado] = useState(null);
  const [mensaje, setMensaje] = useState({}); // grupo_id -> texto
  const [historial, setHistorial] = useState({}); // grupo_id -> eventos | "cargando"
  const [error, setError] = useState("");
  const [rev, setRev] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let activo = true;
      setError("");
      misGruposRequest()
        .then((d) => activo && setDatos(d))
        .catch((e) => activo && setError(e?.message ?? "No se pudieron cargar tus grupos."));
      return () => {
        activo = false;
      };
    }, [rev])
  );

  const recargar = () => setRev((n) => n + 1);

  const guardarZona = async (g) => {
    const zonaId = elegida[g.id];
    const zona = datos.zonas.find((z) => String(z.id) === String(zonaId));
    const ok = await confirmar(
      "Cambiar zona del grupo",
      `«${g.nombre}» pasará a la zona ${zona?.nombre ?? ""}. Las visitas existentes y las zonas que ya tienen los trabajadores no se borran.`,
      "Guardar"
    );
    if (!ok) return;
    setOcupado(`zona-${g.id}`);
    try {
      await cambiarZonaGrupoRequest(g.id, zonaId);
      setMensaje((m) => ({ ...m, [g.id]: `Grupo asignado a ${zona?.nombre}. La cobertura del roster se actualiza por separado.` }));
      setElegida((e) => ({ ...e, [g.id]: undefined }));
      recargar();
    } catch (e) {
      aviso("No se cambió la zona", e?.message ?? "Inténtalo de nuevo.");
    } finally {
      setOcupado(null);
    }
  };

  const propagar = async (g) => {
    setOcupado(`roster-${g.id}`);
    try {
      const r = await propagarZonaRosterRequest(g.id);
      setMensaje((m) => ({ ...m, [g.id]: `Cobertura en ${g.zona_nombre ?? "la zona"}: ${r.creadas} nuevas, ${r.vigentes} ya vigentes.` }));
    } catch (e) {
      aviso("No se asignó el roster", e?.message ?? "Inténtalo de nuevo.");
    } finally {
      setOcupado(null);
    }
  };

  const verHistorial = async (g) => {
    if (Array.isArray(historial[g.id])) {
      setHistorial((h) => ({ ...h, [g.id]: undefined }));
      return;
    }
    setHistorial((h) => ({ ...h, [g.id]: "cargando" }));
    try {
      const ev = await historialGrupoRequest(g.id);
      setHistorial((h) => ({ ...h, [g.id]: ev }));
    } catch (e) {
      setHistorial((h) => ({ ...h, [g.id]: undefined }));
      aviso("Historial", e?.message ?? "No se pudo cargar.");
    }
  };

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={s.scroll} refreshControl={<RefreshControl refreshing={false} onRefresh={recargar} />}>
        <ModernHeader
          eyebrow="COORDINACIÓN · GRUPOS"
          title="Mis grupos"
          subtitle="Elige la zona de cada grupo entre tus zonas y asigna su roster."
          onBack={() => navigation.goBack()}
        />
        <View style={s.inner}>
          <Estado
            cargando={!datos && !error}
            error={error}
            onReintentar={recargar}
            vacio={datos && !datos.grupos.length ? "No tienes grupos a tu cargo." : ""}
          />

          {datos?.grupos.map((g) => {
            const zonaNueva = elegida[g.id];
            const cambio = zonaNueva && String(zonaNueva) !== String(g.zona_id);
            const ev = historial[g.id];
            return (
              <View key={String(g.id)} style={s.card}>
                <Text style={s.titulo}>{g.nombre}</Text>
                <View style={s.fila}>
                  <Chip texto={`Zona: ${g.zona_nombre ?? "sin zona"}`} bg={UI.soft} fg={UI.action} />
                  <Chip texto={g.activo === false ? "Inactivo" : "Activo"} />
                  <Chip texto={`${g.integrantes.length} trabajador(es)`} />
                </View>

                {g.integrantes.map((t) => (
                  <Text key={t.id} style={s.meta}>• {t.nombre}</Text>
                ))}

                <Text style={s.label}>Zona territorial del grupo</Text>
                <FilterSelect
                  style={{ marginTop: 8 }}
                  label="Zona"
                  icon="bee:panal"
                  value={zonaNueva ?? g.zona_id ?? null}
                  onChange={(v) => setElegida((e) => ({ ...e, [g.id]: v }))}
                  options={datos.zonas.map((z) => ({ value: z.id, label: z.nombre }))}
                  disabled={g.activo === false || !datos.zonas.length}
                />
                <TouchableOpacity
                  style={[s.boton, (!cambio || ocupado) && { opacity: 0.5 }]}
                  disabled={!cambio || Boolean(ocupado)}
                  onPress={() => guardarZona(g)}
                  accessibilityRole="button"
                >
                  {ocupado === `zona-${g.id}` ? <ActivityIndicator color="white" /> : <Text style={s.botonText}>Guardar zona del grupo</Text>}
                </TouchableOpacity>

                <TouchableOpacity
                  style={[s.botonSuave, (!g.integrantes.length || !g.zona_id || ocupado) && { opacity: 0.5 }]}
                  disabled={!g.integrantes.length || !g.zona_id || Boolean(ocupado)}
                  onPress={() => propagar(g)}
                  accessibilityRole="button"
                >
                  {ocupado === `roster-${g.id}` ? <ActivityIndicator color={UI.action} /> : (
                    <>
                      <Ionicons name="people-outline" size={18} color={UI.action} />
                      <Text style={s.botonSuaveText}>Asignar roster a {g.zona_nombre ?? "la zona"}</Text>
                    </>
                  )}
                </TouchableOpacity>
                <Text style={s.meta}>
                  {g.integrantes.length
                    ? "Los trabajadores sin asignación en la zona del grupo no aparecen como elegibles para sus visitas. Esto agrega la zona sin quitarles otras."
                    : "El grupo no tiene integrantes activos."}
                </Text>

                {!!mensaje[g.id] && (
                  <View style={s.ok}>
                    <Ionicons name="checkmark-circle-outline" size={18} color="#257849" />
                    <Text style={s.okText}>{mensaje[g.id]}</Text>
                  </View>
                )}

                <TouchableOpacity onPress={() => verHistorial(g)} style={{ marginTop: 12 }} accessibilityRole="button">
                  <Text style={[s.botonSuaveText, { textAlign: "center" }]}>
                    {Array.isArray(ev) ? "Ocultar historial" : "Ver historial de auditoría"}
                  </Text>
                </TouchableOpacity>
                {ev === "cargando" && <ActivityIndicator style={{ marginTop: 8 }} />}
                {Array.isArray(ev) &&
                  (ev.length ? ev.map((e) => (
                    <View key={String(e.evento_id)} style={s.dato}>
                      <Text style={s.datoLabel}>{fechaHora(e.fecha_evento)}</Text>
                      <Text style={s.datoValor}>
                        {EVENTOS[e.tipo_evento] ?? e.tipo_evento}
                        {textoEvento(e) ? `\n${textoEvento(e)}` : ""}
                        {e.actor_nombre ? `\nPor: ${e.actor_nombre}` : ""}
                      </Text>
                    </View>
                  )) : <Text style={s.meta}>Sin eventos.</Text>)}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}
