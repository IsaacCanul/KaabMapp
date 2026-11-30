import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";

import ModernHeader from "../../components/ModernHeader";
import { supabase } from "../../lib/supabase";
import { Estado, s } from "./coordShared";

/*
 * Si la cuenta tiene verificación en dos pasos (TOTP) y la sesión aún
 * no la cumple, pide el código antes de mostrar Coordinación. Si el
 * backend no la exige para esta cuenta, pasa directo.
 * El código nunca se guarda.
 */
export default function CoordMfaGate({ children }) {
  const [estado, setEstado] = useState("revisando"); // revisando | pedir | listo
  const [factor, setFactor] = useState(null);
  const [codigo, setCodigo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");

  const revisar = useCallback(async () => {
    try {
      const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (data?.nextLevel === "aal2" && data?.currentLevel !== "aal2") {
        const { data: f } = await supabase.auth.mfa.listFactors();
        const totp = (f?.totp ?? []).find((x) => x.status === "verified");
        if (totp) {
          setFactor(totp);
          setEstado("pedir");
          return;
        }
      }
    } catch {
      // Sin MFA disponible: el backend sigue validando cada operación.
    }
    setEstado("listo");
  }, []);

  useEffect(() => {
    revisar();
  }, [revisar]);

  const verificar = async () => {
    setEnviando(true);
    setError("");
    try {
      const { error: e } = await supabase.auth.mfa.challengeAndVerify({
        factorId: factor.id,
        code: codigo.trim(),
      });
      if (e) throw e;
      setCodigo("");
      setEstado("listo");
    } catch (e) {
      setError(e?.message?.includes("Invalid") ? "El código no es válido. Revisa tu app de autenticación." : e?.message ?? "No se pudo verificar.");
    } finally {
      setEnviando(false);
    }
  };

  if (estado === "listo") return children;

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <ModernHeader
          eyebrow="COORDINACIÓN"
          title="Verificación en dos pasos"
          subtitle="Escribe el código de 6 dígitos de tu app de autenticación."
        />
        <View style={s.inner}>
          {estado === "revisando" ? (
            <ActivityIndicator style={{ marginTop: 30 }} />
          ) : (
            <>
              <TextInput
                style={[s.input, { minHeight: 56, fontSize: 24, letterSpacing: 8, textAlign: "center" }]}
                value={codigo}
                onChangeText={(t) => setCodigo(t.replace(/\D/g, "").slice(0, 6))}
                keyboardType="number-pad"
                placeholder="000000"
                autoFocus
              />
              <Estado error={error} />
              <TouchableOpacity
                style={[s.boton, (codigo.length !== 6 || enviando) && { opacity: 0.5 }]}
                disabled={codigo.length !== 6 || enviando}
                onPress={verificar}
                accessibilityRole="button"
              >
                {enviando ? <ActivityIndicator color="white" /> : <Text style={s.botonText}>Verificar</Text>}
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
