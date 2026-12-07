import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import CoordMfaGate from "../../screens/coordinacion/CoordMfaGate";
import CoordResumenScreen from "../../screens/coordinacion/CoordResumenScreen";
import CoordVisitasScreen from "../../screens/coordinacion/CoordVisitasScreen";
import CoordAsignarScreen from "../../screens/coordinacion/CoordAsignarScreen";
import CoordCalendarioScreen from "../../screens/coordinacion/CoordCalendarioScreen";
import CoordHistorialScreen from "../../screens/coordinacion/CoordHistorialScreen";
import CoordRevisionesScreen from "../../screens/coordinacion/CoordRevisionesScreen";
import CoordRevisionDetalleScreen from "../../screens/coordinacion/CoordRevisionDetalleScreen";
import CoordGruposScreen from "../../screens/coordinacion/CoordGruposScreen";
import ReportesScreen from "../../screens/profile/ReportesScreen";
import DashboardScreen from "../../screens/profile/DashboardScreen";

const Stack = createNativeStackNavigator();

// Pestaña «Coordinación» del coordinador de campo (rol 3).
export default function CoordinacionStack() {
  return (
    <CoordMfaGate>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: "slide_from_right" }}>
        <Stack.Screen name="CoordResumen" component={CoordResumenScreen} />
        <Stack.Screen name="CoordVisitas" component={CoordVisitasScreen} />
        <Stack.Screen name="CoordAsignar" component={CoordAsignarScreen} />
        <Stack.Screen name="CoordCalendario" component={CoordCalendarioScreen} />
        <Stack.Screen name="CoordHistorial" component={CoordHistorialScreen} />
        <Stack.Screen name="CoordRevisiones" component={CoordRevisionesScreen} />
        <Stack.Screen name="CoordRevisionDetalle" component={CoordRevisionDetalleScreen} />
        <Stack.Screen name="CoordGrupos" component={CoordGruposScreen} />
        <Stack.Screen
          name="CoordReporte"
          component={ReportesScreen}
          initialParams={{ rol: "coordinador" }}
        />
        <Stack.Screen
          name="CoordDashboard"
          component={DashboardScreen}
          initialParams={{ rol: "coordinador" }}
        />
      </Stack.Navigator>
    </CoordMfaGate>
  );
}
