import { StyleSheet } from "react-native";

const COLORS = {
  background: "#FCFAF2",
  green: "#075A3D",
  greenDark: "#06492E",
  honey: "#F3C94E",
  gray: "#747A76",
  white: "#FFFFFF",
};

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.greenDark,
  },

  /* Cabecera */
  hero: {
    backgroundColor: COLORS.greenDark,
    paddingHorizontal: 20,
    paddingBottom: 30,
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "#FFFFFF22",
    alignItems: "center",
    justifyContent: "center",
  },
  stepPill: {
    paddingHorizontal: 12,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#FFFFFF22",
    justifyContent: "center",
  },
  stepPillText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: "900",
  },
  eyebrow: {
    color: "#CFE3D5",
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    marginTop: 16,
  },
  title: {
    color: COLORS.white,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "900",
    marginTop: 2,
  },

  /* Avance */
  stepsRow: {
    flexDirection: "row",
    gap: 6,
    marginTop: 18,
  },
  step: {
    flex: 1,
  },
  bar: {
    height: 5,
    borderRadius: 3,
    backgroundColor: "#FFFFFF33",
  },
  barDone: {
    backgroundColor: COLORS.honey,
  },
  stepInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 8,
  },
  stepIcon: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#FFFFFF22",
    alignItems: "center",
    justifyContent: "center",
  },
  stepIconDone: {
    backgroundColor: COLORS.honey,
  },
  stepIconCurrent: {
    backgroundColor: COLORS.white,
  },
  stepLabel: {
    flexShrink: 1,
    color: "#FFFFFF99",
    fontSize: 11,
    fontWeight: "800",
  },
  stepLabelOn: {
    color: COLORS.white,
  },

  /* Contenido */
  scroll: {
    flex: 1,
    marginTop: -14,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 130,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
  },
  children: {},
});
