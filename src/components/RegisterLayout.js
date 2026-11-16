import React from "react";
import {
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import BeeIcon from "./BeeIcons";
import { styles } from "./RegisterLayout.styles";

const STEPS = [
  { number: 1, route: "RegisterStep1", label: "General", icon: "jobon" },
  { number: 2, route: "RegisterStep2", label: "Ubicación", icon: "pin" },
  { number: 3, route: "RegisterStep3", label: "Especies", icon: "abeja" },
  { number: 4, route: "RegisterStep5", label: "Confirmar", icon: "panal" },
];

/*
 * Marco de los pasos del registro de meliponarios.
 * - title: el trámite (Registrar meliponario, Verificar datos...).
 * - subtitle: el nombre del paso actual; se muestra en grande.
 */
export default function RegisterLayout({
  navigation,
  step = 1,
  title = "Registrar meliponario",
  subtitle = "",
  children,
}) {
  const insets = useSafeAreaInsets();

  const currentStep = Math.min(4, Math.max(1, Number(step) || 1));

  const handleStepPress = (targetStep) => {
    if (targetStep >= currentStep) return;

    const target = STEPS.find((item) => item.number === targetStep);
    if (target) navigation.navigate(target.route);
  };

  return (
    <View style={styles.screen}>
      {/* CABECERA VERDE */}

      <View style={[styles.hero, { paddingTop: insets.top + 10 }]}>
        <View style={styles.heroTop}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Volver"
          >
            <Ionicons name="arrow-back" size={21} color="white" />
          </TouchableOpacity>

          <View style={styles.stepPill}>
            <Text style={styles.stepPillText}>
              Paso {currentStep} de 4
            </Text>
          </View>
        </View>

        <Text style={styles.eyebrow}>{title}</Text>
        <Text style={styles.title}>
          {subtitle || STEPS[currentStep - 1].label}
        </Text>

        {/* AVANCE */}

        <View style={styles.stepsRow}>
          {STEPS.map((item) => {
            const isCurrent = item.number === currentStep;
            const isCompleted = item.number < currentStep;

            return (
              <TouchableOpacity
                key={item.route}
                style={styles.step}
                disabled={!isCompleted}
                onPress={() => handleStepPress(item.number)}
                activeOpacity={isCompleted ? 0.7 : 1}
                accessibilityRole="button"
                accessibilityLabel={`Ir al paso ${item.number}: ${item.label}`}
                accessibilityState={{
                  disabled: !isCompleted,
                  selected: isCurrent,
                }}
              >
                <View
                  style={[
                    styles.bar,
                    (isCompleted || isCurrent) && styles.barDone,
                  ]}
                />

                <View style={styles.stepInfo}>
                  <View
                    style={[
                      styles.stepIcon,
                      isCompleted && styles.stepIconDone,
                      isCurrent && styles.stepIconCurrent,
                    ]}
                  >
                    {isCompleted ? (
                      <Ionicons name="checkmark" size={13} color="#06492E" />
                    ) : (
                      <BeeIcon
                        name={item.icon}
                        size={13}
                        color={isCurrent ? "#06492E" : "#FFFFFFAA"}
                      />
                    )}
                  </View>
                  <Text
                    style={[
                      styles.stepLabel,
                      (isCompleted || isCurrent) && styles.stepLabelOn,
                    ]}
                    numberOfLines={1}
                  >
                    {item.label}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* CONTENIDO */}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.children}>{children}</View>
      </ScrollView>
    </View>
  );
}
