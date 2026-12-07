import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";

// Registros guardados sin conexión: copiar, leer para editar y subir
// al servidor al volver la señal.
export {
  attachPendingPhotos,
  discardPendingPhotos,
  persistPendingPhotos,
} from "./fotosRegistroPendiente";

const recordKey = (id) =>
  `@kaabmap:photos:record:${id}`;

const legacyKey = (id) =>
  `@kaabmap:meliponario-photos:${id}`;


/* =====================================================
   LEER FOTOGRAFÍAS GUARDADAS SOLO EN EL TELÉFONO
   (versiones anteriores de la app; se usan para migrarlas)
===================================================== */

export async function getMeliponarioPhotos(
  meliponarioId
) {
  if (!meliponarioId) {
    return [];
  }

  const raw = await AsyncStorage.getItem(
    recordKey(meliponarioId)
  );

  if (raw) {
    const paths = JSON.parse(raw);

    const available = [];

    for (const uri of paths) {
      const info =
        await FileSystem.getInfoAsync(uri);

      if (info.exists) {
        available.push(uri);
      }
    }

    return available;
  }

  // Compatibilidad con una versión local anterior.
  const legacy = await AsyncStorage.getItem(
    legacyKey(meliponarioId)
  );

  if (!legacy) {
    return [];
  }

  try {
    const list = JSON.parse(legacy);

    return Array.isArray(list)
      ? list
      : [];
  } catch {
    return [];
  }
}
