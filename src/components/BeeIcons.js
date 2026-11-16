import React from "react";
import Svg, { Circle, Ellipse, G, Path, Polygon } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";

/*
 * Íconos propios de KaabMap con temática de abejas meliponas
 * y meliponarios. Todos usan una cuadrícula de 24×24, trazo
 * redondeado y un relleno suave del mismo color.
 *
 * Uso:
 *   <BeeIcon name="abeja" size={24} color="#075A3D" />
 *   <Icono name="bee:jobon" ... />   // acepta también nombres de Ionicons
 */

const TRAZO = 1.8;
const SUAVE = 0.18;

// Hexágono con punta arriba, centrado en (cx, cy).
function hex(cx, cy, r) {
  return Array.from({ length: 6 }, (_, k) => {
    const a = ((-90 + 60 * k) * Math.PI) / 180;
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
  }).join(" ");
}

const DIBUJOS = {
  /* Abeja melipona: cuerpo robusto, sin aguijón, alas cortas. */
  abeja: (c) => (
    <>
      <Ellipse
        cx={6.7} cy={10.4} rx={3.3} ry={1.9}
        transform="rotate(-28 6.7 10.4)"
        fill={c} fillOpacity={SUAVE} stroke={c}
      />
      <Ellipse
        cx={17.3} cy={10.4} rx={3.3} ry={1.9}
        transform="rotate(28 17.3 10.4)"
        fill={c} fillOpacity={SUAVE} stroke={c}
      />
      <Ellipse cx={12} cy={14.4} rx={4.2} ry={5.4} fill={c} fillOpacity={0.3} stroke={c} />
      <Path d="M8.3 13.2 H15.7 M8.6 16.3 H15.4" stroke={c} />
      <Circle cx={12} cy={6.8} r={2} fill={c} stroke={c} />
      <Path d="M11 5.1 Q10.2 3 8.5 2.6 M13 5.1 Q13.8 3 15.5 2.6" stroke={c} />
    </>
  ),

  /* Panal de tres celdas. */
  panal: (c) => (
    <>
      <Polygon points={hex(8, 8.8, 4.4)} stroke={c} />
      <Polygon points={hex(16, 8.8, 4.4)} stroke={c} />
      <Polygon points={hex(12, 15.7, 4.4)} fill={c} fillOpacity={0.35} stroke={c} />
    </>
  ),

  /* Jobón: colmena tradicional maya en tronco hueco. */
  jobon: (c) => (
    <>
      <Path d="M5 7.8 H19 M5 16.8 H19" stroke={c} />
      <Path d="M5 7.8 A2 4.5 0 0 0 5 16.8" stroke={c} />
      <Path d="M5 7.8 H19 V16.8 H5 Z" fill={c} fillOpacity={SUAVE} stroke="none" />
      <Ellipse cx={19} cy={12.3} rx={2} ry={4.5} fill="white" stroke={c} />
      <Circle cx={19} cy={12.3} r={1} fill={c} stroke="none" />
      <Path d="M8 10.4 H13.5 M10 14.2 H15.5" stroke={c} strokeOpacity={0.7} />
      <Path d="M7.5 16.8 L6.5 20 M16.5 16.8 L17.5 20" stroke={c} />
    </>
  ),

  /* Caja tecnificada (colmena racional). */
  caja: (c) => (
    <>
      <Path d="M3.8 9 H20.2 L18.4 5.6 H5.6 Z" fill={c} fillOpacity={0.3} stroke={c} />
      <Path d="M5.2 9 H18.8 V14 H5.2 Z" stroke={c} />
      <Path d="M5.2 14 H18.8 V19.5 H5.2 Z" fill={c} fillOpacity={SUAVE} stroke={c} />
      <Path d="M10.3 17.2 H13.7" stroke={c} strokeWidth={2.4} />
    </>
  ),

  /* Gota de miel con celda de panal. */
  gota: (c) => (
    <>
      <Path
        d="M12 3 C12 3 5.6 10.1 5.6 14.4 A6.4 6.4 0 0 0 18.4 14.4 C18.4 10.1 12 3 12 3 Z"
        fill={c} fillOpacity={SUAVE} stroke={c}
      />
      <Polygon points={hex(12, 14.6, 2.6)} fill={c} stroke={c} strokeWidth={1.2} />
    </>
  ),

  /* Frasco de miel. */
  frasco: (c) => (
    <>
      <Path d="M7 3.6 H17 V6.6 H7 Z" fill={c} fillOpacity={0.35} stroke={c} />
      <Path
        d="M7.6 6.6 H16.4 C18.3 8 19 9.6 19 12 V18 A2.5 2.5 0 0 1 16.5 20.5 H7.5 A2.5 2.5 0 0 1 5 18 V12 C5 9.6 5.7 8 7.6 6.6 Z"
        fill={c} fillOpacity={SUAVE} stroke={c}
      />
      <Polygon points={hex(12, 14, 2.8)} fill={c} stroke={c} strokeWidth={1.2} />
    </>
  ),

  /* Visitas: persona dentro de una celda de panal. */
  visita: (c) => (
    <>
      <Polygon points={hex(12, 12, 9.2)} fill={c} fillOpacity={SUAVE} stroke={c} />
      <Circle cx={12} cy={9.4} r={2} stroke={c} />
      <Path d="M8.2 16.6 C8.8 13.4 15.2 13.4 15.8 16.6" stroke={c} />
    </>
  ),

  /* Ubicación de un meliponario: pin con celda de panal. */
  pin: (c) => (
    <>
      <Path
        d="M12 21.2 C12 21.2 5 14.7 5 9.6 A7 7 0 0 1 19 9.6 C19 14.7 12 21.2 12 21.2 Z"
        fill={c} fillOpacity={SUAVE} stroke={c}
      />
      <Polygon points={hex(12, 9.6, 3)} fill={c} stroke={c} strokeWidth={1.2} />
    </>
  ),

  /* Investigación: lupa con lente de panal. */
  lupa: (c) => (
    <>
      <Circle cx={10.2} cy={10.2} r={6.2} fill={c} fillOpacity={SUAVE} stroke={c} />
      <Polygon points={hex(10.2, 10.2, 3)} stroke={c} strokeWidth={1.3} />
      <Path d="M14.8 14.8 L20 20" stroke={c} strokeWidth={2.4} />
    </>
  ),

  /* Distancia: ruta de vuelo punteada hasta una celda. */
  vuelo: (c) => (
    <>
      <Path
        d="M4 19.5 C8.5 19.5 8 11 13.5 9.5"
        stroke={c} strokeDasharray="1.2 2.6"
      />
      <Circle cx={4} cy={19.5} r={1.4} fill={c} stroke="none" />
      <Polygon points={hex(17.6, 7.8, 3.6)} fill={c} fillOpacity={0.35} stroke={c} />
    </>
  ),
};

export const BEE_ICON_NAMES = Object.keys(DIBUJOS);

export default function BeeIcon({ name, size = 24, color = "#075A3D", style }) {
  const dibujo = DIBUJOS[name];
  if (!dibujo) return null;

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" style={style}>
      <G
        fill="none"
        strokeWidth={TRAZO}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {dibujo(color)}
      </G>
    </Svg>
  );
}

/* Hexágono pequeño para marcar categorías (en lugar de un punto). */
export function HexDot({ color, size = 10 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 10 10">
      <Polygon points={hex(5, 5, 4.8)} fill={color} />
    </Svg>
  );
}

/*
 * Ícono genérico: "bee:<nombre>" usa los dibujos de arriba;
 * cualquier otro nombre se toma de Ionicons.
 */
export function Icono({ name, size = 24, color, style }) {
  if (typeof name === "string" && name.startsWith("bee:")) {
    return (
      <BeeIcon name={name.slice(4)} size={size} color={color} style={style} />
    );
  }
  return <Ionicons name={name} size={size} color={color} style={style} />;
}
