import React, {
  createContext,
  useContext,
  useMemo,
  useState,
} from "react";

const Context = createContext(null);

const initialDraft = () => ({
  meliponarioId: null,
  localJobId: null,

  nombre: "",
  descripcion: "",
  responsableNombre: "",
  imagenes: [],

  municipioId: null,
  municipio: "",
  localidadId: null,
  localidad: "",

  latitude: null,
  longitude: null,
  locationAccuracy: null,
  locationSource: null,

  especies: [],

  referenciaUbicacion: "",
  observacionesCliente: "",

  // Contacto público (teléfono obligatorio para publicar).
  telefonoContacto: "",
  nombreContacto: "",
  autorizacionUbicacionExacta: false,
  ofreceVentaMiel: false,
  ofreceVisitas: false,

  // null = registro o borrador;
  // "aprobado" = el cliente pide cambios a un aprobado (va a revisión);
  // "verificacion" = el trabajador verifica y corrige en la visita
  // (se aplica al enviar la ficha técnica).
  modoEdicion: null,
  // Pantalla a la que se regresa al terminar.
  volverA: null,
  // Motivo opcional de una solicitud de cambios a un aprobado.
  motivoCambio: "",
  // Verificación: visita asignada y copia de los datos originales.
  asignacionId: null,
  original: null,
  visita: null,
});

export function MeliponarioDraftProvider({
  children,
}) {
  const [draft, setDraft] = useState(initialDraft);

  const value = useMemo(
    () => ({
      draft,

      updateDraft: (patch) => {
        setDraft((old) => ({
          ...old,
          ...patch,
        }));
      },

      replaceDraft: (data) => {
        setDraft({
          ...initialDraft(),
          ...data,
        });
      },

      resetDraft: () => {
        setDraft(initialDraft());
      },
    }),
    [draft]
  );

  return (
    <Context.Provider value={value}>
      {children}
    </Context.Provider>
  );
}

export function useMeliponarioDraft() {
  const ctx = useContext(Context);

  if (!ctx) {
    throw new Error(
      "useMeliponarioDraft debe usarse dentro de MeliponarioDraftProvider."
    );
  }

  return ctx;
}