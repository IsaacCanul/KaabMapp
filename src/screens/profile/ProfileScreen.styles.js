import { StyleSheet } from "react-native";

import { UI } from "../../components/ModernHeader";

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: UI.cream,
  },

  loadingScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    backgroundColor: UI.cream,
  },
  loadingText: {
    color: UI.gray,
    fontWeight: "700",
  },

  content: {
    paddingBottom: 110,
  },

  /* Cabecera */
  hero: {
    alignItems: "center",
    backgroundColor: UI.green,
    paddingHorizontal: 20,
    paddingBottom: 52,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  heroLabel: {
    color: "#D8E9DD",
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.4,
    marginBottom: 14,
  },
  avatarWrap: {
    width: 108,
    height: 108,
  },
  avatar: {
    width: 108,
    height: 108,
    borderRadius: 54,
    borderWidth: 4,
    borderColor: "white",
  },
  avatarPlaceholder: {
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  initials: {
    color: UI.green,
    fontSize: 36,
    fontWeight: "900",
  },
  avatarEditBadge: {
    position: "absolute",
    right: 2,
    bottom: 4,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: UI.honey,
    borderWidth: 3,
    borderColor: UI.green,
    alignItems: "center",
    justifyContent: "center",
  },
  nameText: {
    color: "white",
    fontSize: 24,
    fontWeight: "900",
    textAlign: "center",
    marginTop: 12,
  },
  heroChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 10,
  },
  heroChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: 220,
    paddingHorizontal: 12,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#FFFFFF22",
  },
  heroChipText: {
    flexShrink: 1,
    color: "white",
    fontSize: 12,
    fontWeight: "800",
  },

  /* Acciones flotantes */
  actionsCard: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 20,
    marginTop: -28,
    height: 56,
    borderRadius: 28,
    backgroundColor: "white",
    boxShadow: UI.shadowStrong,
  },
  actionItem: {
    flex: 1,
    height: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  actionText: {
    color: UI.action,
    fontSize: 14,
    fontWeight: "900",
  },
  actionDivider: {
    width: 1,
    height: 26,
    backgroundColor: UI.border,
  },

  /* Errores */
  errorBox: {
    flexDirection: "row",
    gap: 8,
    marginHorizontal: 20,
    marginTop: 16,
    padding: 14,
    borderRadius: 16,
    backgroundColor: "#FEF3F2",
  },
  errorText: {
    flex: 1,
    color: "#B42318",
    lineHeight: 19,
  },

  /* Secciones */
  sectionTitle: {
    color: UI.green,
    fontSize: 20,
    fontWeight: "900",
    marginHorizontal: 20,
    marginTop: 26,
    marginBottom: 12,
  },

  /* Datos personales */
  infoCard: {
    marginHorizontal: 20,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: "white",
    boxShadow: UI.shadow,
  },
  infoCardEditing: {
    borderWidth: 2,
    borderColor: UI.soft,
  },
  fieldRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1EEE6",
  },
  fieldRowLast: {
    borderBottomWidth: 0,
  },
  fieldIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  fieldBody: {
    flex: 1,
    minWidth: 0,
  },
  fieldLabel: {
    color: UI.gray,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  fieldValue: {
    color: UI.text,
    fontSize: 15,
    fontWeight: "700",
    marginTop: 2,
  },
  fieldEmpty: {
    color: "#A8ACA8",
    fontWeight: "600",
    fontStyle: "italic",
  },
  input: {
    marginTop: 4,
    height: 42,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: UI.border,
    backgroundColor: "#FBFAF6",
    color: UI.text,
    fontSize: 15,
  },

  editActionsRow: {
    flexDirection: "row",
    gap: 10,
    marginHorizontal: 20,
    marginTop: 14,
  },
  cancelButton: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelButtonText: {
    color: UI.action,
    fontWeight: "900",
    fontSize: 15,
  },
  saveButton: {
    flex: 1.4,
    height: 50,
    borderRadius: 25,
    backgroundColor: UI.action,
    alignItems: "center",
    justifyContent: "center",
  },
  saveButtonText: {
    color: "white",
    fontWeight: "900",
    fontSize: 15,
  },
  buttonDisabled: {
    opacity: 0.55,
  },

  /* Herramientas */
  toolsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginHorizontal: 20,
  },
  tool: {
    flexGrow: 1,
    flexBasis: "45%",
    padding: 16,
    borderRadius: 22,
    backgroundColor: "white",
    boxShadow: UI.shadow,
  },
  toolIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  toolTitle: {
    color: UI.text,
    fontSize: 15,
    fontWeight: "900",
  },
  toolSubtitle: {
    color: UI.gray,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 3,
    paddingRight: 26,
  },
  toolArrow: {
    position: "absolute",
    right: 14,
    bottom: 14,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },

  /* Ayuda y soporte */
  helpButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 20,
    marginTop: 24,
    padding: 14,
    borderRadius: 20,
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: UI.border,
  },
  helpIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: UI.soft,
    alignItems: "center",
    justifyContent: "center",
  },
  helpTitle: { fontSize: 15, fontWeight: "900", color: UI.text },
  helpText: { fontSize: 13, color: UI.gray, marginTop: 2 },

  /* Cerrar sesión */
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginHorizontal: 20,
    marginTop: 28,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#FDEDEB",
  },
  logoutText: {
    color: "#C83A2A",
    fontWeight: "900",
    fontSize: 15,
  },
});
