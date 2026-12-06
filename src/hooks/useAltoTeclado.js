import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";

/*
 * Alto del teclado en pantalla (0 si está oculto).
 *
 * Dentro de un Modal de Android la ventana no se reacomoda sola: se usa
 * para dar espacio abajo y que los botones o resultados no queden
 * tapados por el teclado.
 */
export default function useAltoTeclado() {
  const [alto, setAlto] = useState(0);

  useEffect(() => {
    const mostrar = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      (e) => setAlto(e?.endCoordinates?.height ?? 0)
    );
    const ocultar = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setAlto(0)
    );
    return () => {
      mostrar.remove();
      ocultar.remove();
    };
  }, []);

  return alto;
}
