import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import ModernHeader from "../../components/ModernHeader";
import FilterSelect from "../../components/FilterSelect";
import {
  ETAPAS,
  TIPOS_VISITA_COORD,
  asignarVisitaRequest,
  misGruposRequest,
  trabajadoresElegiblesRequest,
} from "../../services/coordinacionApi";
import { Estado, aviso, s } from "./coordShared";

/*
 * Asignar una visita: grupo propio de la zona del meliponario,
 * trabajador elegible de ese grupo, tipo y motivo. Sin fecha ni
 * hora: las programa el trabajador asignado.
 */
export default function CoordAsignarScreen({ navigation, route }) {
  const m = route.params?.meliponario ?? {};
  const etapa = ETAPAS[m.estado_tecnico]?.label ?? "";
  // Antes de una ficha aprobada solo cabe la primera visita.
  const tipos = m.verificado_tecnicamente || m.estado_tecnico === "verificado"
    ? TIPOS_VISITA_COORD.filter((t) => t.value !== "levantamiento_tecnico")
    : TIPOS_VISITA_COORD.filter((t) => t.value === "levantamiento_tecnico");

  const [grupos, setGrupos] = useState([]);
  const [grupo, setGrupo] = useState(null);
  const [trabajadores, setTrabajadores] = useState([]);
  const [trabajador, setTrabajador] = useState(null);
  const [tipo, setTipo] = useState(tipos[0]?.value ?? "levantamiento_tecnico");
  const [motivo, setMotivo] = useState("");
  const [cargando, setCargando] = useState(true);
  const [cargandoT, setCargandoT] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    misGruposRequest()
      .then(({ grupos: g }) => {
        // Solo grupos activos de la zona del meliponario (si se conoce).
        const propios = g.filter(
          (x) => x.activo !== false && (!x.zona_id || !m.zona_id || String(x.zona_id) === String(m.zona_id))
        );
        setGrupos(propios);
        if (propios.length === 1) setGrupo(propios[0].id);
      })
      .catch((e) => setError(e?.message ?? "No se pudieron cargar tus grupos."))
      .finally(() => setCargando(false));
  }, [m.zona_id]);

  useEffect(() => {
    setTrabajador(null);
    setTrabajadores([]);
    if (!grupo) return;
    setCargandoT(true);
    trabajadoresElegiblesRequest(m.meliponario_id, grupo)
      .then((t) => {
        setTrabajadores(t);
        if (t.length === 1) setTrabajador(t[0].id);
      })
      .catch((e) => setError(e?.message ?? "No se pudieron cargar los trabajadores."))
      .finally(() => setCargandoT(false));
  }, [grupo, m.meliponario_id]);

  const largo = motivo.trim().length;
  const listo = grupo && trabajador && tipo && largo >= 10 && largo <= 1000;

  const opcionesGrupo = useMemo(
    () => [
      { value: null, label: "Elige un grupo" },
      ...grupos.map((g) => ({ value: g.id, label: g.nombre, sub: g.zona_nombre ?? undefined })),
    ],
    [grupos]
  );

  const asignar = async () => {
    setGuardando(true);
    setError("");
    try {
      await asignarVisitaRequest({
        meliponarioId: m.meliponario_id,
        grupoId: grupo,
        trabajadorId: trabajador,
        tipo,
        motivo,
      });
      aviso(
        "Visita asignada",
        "El trabajador la verá en sus asignados y programará el día y la hora."
      );
      navigation.goBack();
    } catch (e) {
      // Se conservan los datos para corregir y reintentar.
      setError(e?.message ?? "No se pudo asignar la visita.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <ModernHeader
          eyebrow="ASIGNAR VISITA"
          title={m.nombre || "Meliponario"}
          subtitle={[m.localidad, m.zona_nombre, etapa].filter(Boolean).join(" · ")}
          onBack={() => navigation.goBack()}
        />

        <View style={s.inner}>
          <Estado cargando={cargando} />

          {!cargando && (
            <>
              <Text style={s.label}>1. Grupo</Text>
              <FilterSelect
                label="Grupo"
                icon="bee:panal"
                value={grupo}
                onChange={setGrupo}
                options={opcionesGrupo}
                disabled={!grupos.length}
              />
              {!grupos.length && (
                <Text style={s.meta}>
                  No tienes grupos activos en la zona de este meliponario. Revisa la zona de tus grupos en «Mis grupos».
                </Text>
              )}

              <Text style={s.label}>2. Trabajador</Text>
              {cargandoT ? (
                <ActivityIndicator style={{ marginTop: 10 }} />
              ) : (
                <FilterSelect
                  label="Trabajador"
                  icon="bee:abeja"
                  value={trabajador}
                  onChange={setTrabajador}
                  disabled={!grupo || !trabajadores.length}
                  options={[{ value: null, label: "Elige un trabajador" }, ...trabajadores.map((t) => ({ value: t.id, label: t.nombre }))]}
                />
              )}
              {grupo && !cargandoT && !trabajadores.length && (
                <Text style={s.meta}>
                  Ningún trabajador del grupo es elegible para esta zona. Puede faltar asignar el roster a la zona del grupo (Mis grupos).
                </Text>
              )}

              <Text style={s.label}>3. Tipo de visita</Text>
              <FilterSelect
                label="Tipo"
                icon="bee:visita"
                value={tipo}
                onChange={setTipo}
                options={tipos.map((t) => ({ value: t.value, label: t.label, sub: t.sub }))}
              />

              <Text style={s.label}>4. Motivo (obligatorio)</Text>
              <TextInput
                style={s.input}
                value={motivo}
                onChangeText={setMotivo}
                multiline
                maxLength={1000}
                placeholder="Indicaciones para el trabajador..."
              />
              <Text style={s.meta}>{largo}/1000 · mínimo 10 caracteres</Text>

              <Estado error={error} />

              <TouchableOpacity
                style={[s.boton, (!listo || guardando) && { opacity: 0.5 }]}
                disabled={!listo || guardando}
                onPress={asignar}
                accessibilityRole="button"
              >
                {guardando ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={18} color="white" />
                    <Text style={s.botonText}>Asignar visita</Text>
                  </>
                )}
              </TouchableOpacity>
              <Text style={s.meta}>
                No se elige fecha ni hora: el trabajador asignado programa la visita. No se envía correo ni notificación push.
              </Text>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
