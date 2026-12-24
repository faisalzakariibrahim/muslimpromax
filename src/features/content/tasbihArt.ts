import type { ImageSourcePropType } from "react-native";
import type { BeadKind, MaterialId } from "./tasbih";

/**
 * Tasbih pictures, made by scripts/render-tasbih.mjs.
 * Each is [width, height, x and y of the piece's centre], in points.
 */
export const SPRITE = {
  bead: [68, 76, 34, 34],
  marker: [64, 52, 32, 23],
  imam: [60, 128, 30, 62],
  tassel: [72, 136, 36, 12], // held by its knob
  cord: [12, 40, 6, 20],
} as const;

export type Art = Record<Exclude<BeadKind, "bead"> | "tassel" | "cord", ImageSourcePropType> & { bead: ImageSourcePropType[] };

export const ART: Record<MaterialId, Art> = {
  olive: {
    bead: [
      require("../../../assets/tasbih/olive/bead1.webp"),
      require("../../../assets/tasbih/olive/bead2.webp"),
      require("../../../assets/tasbih/olive/bead3.webp"),
      require("../../../assets/tasbih/olive/bead4.webp"),
    ],
    marker: require("../../../assets/tasbih/olive/divider.webp"),
    imam: require("../../../assets/tasbih/olive/imam.webp"),
    tassel: require("../../../assets/tasbih/olive/tassel.webp"),
    cord: require("../../../assets/tasbih/olive/cord.webp"),
  },
  amber: {
    bead: [
      require("../../../assets/tasbih/amber/bead1.webp"),
      require("../../../assets/tasbih/amber/bead2.webp"),
      require("../../../assets/tasbih/amber/bead3.webp"),
      require("../../../assets/tasbih/amber/bead4.webp"),
    ],
    marker: require("../../../assets/tasbih/amber/divider.webp"),
    imam: require("../../../assets/tasbih/amber/imam.webp"),
    tassel: require("../../../assets/tasbih/amber/tassel.webp"),
    cord: require("../../../assets/tasbih/amber/cord.webp"),
  },
  green: {
    bead: [
      require("../../../assets/tasbih/green/bead1.webp"),
      require("../../../assets/tasbih/green/bead2.webp"),
      require("../../../assets/tasbih/green/bead3.webp"),
      require("../../../assets/tasbih/green/bead4.webp"),
    ],
    marker: require("../../../assets/tasbih/green/divider.webp"),
    imam: require("../../../assets/tasbih/green/imam.webp"),
    tassel: require("../../../assets/tasbih/green/tassel.webp"),
    cord: require("../../../assets/tasbih/green/cord.webp"),
  },
  white: {
    bead: [
      require("../../../assets/tasbih/white/bead1.webp"),
      require("../../../assets/tasbih/white/bead2.webp"),
      require("../../../assets/tasbih/white/bead3.webp"),
      require("../../../assets/tasbih/white/bead4.webp"),
    ],
    marker: require("../../../assets/tasbih/white/divider.webp"),
    imam: require("../../../assets/tasbih/white/imam.webp"),
    tassel: require("../../../assets/tasbih/white/tassel.webp"),
    cord: require("../../../assets/tasbih/white/cord.webp"),
  },
  onyx: {
    bead: [
      require("../../../assets/tasbih/onyx/bead1.webp"),
      require("../../../assets/tasbih/onyx/bead2.webp"),
      require("../../../assets/tasbih/onyx/bead3.webp"),
      require("../../../assets/tasbih/onyx/bead4.webp"),
    ],
    marker: require("../../../assets/tasbih/onyx/divider.webp"),
    imam: require("../../../assets/tasbih/onyx/imam.webp"),
    tassel: require("../../../assets/tasbih/onyx/tassel.webp"),
    cord: require("../../../assets/tasbih/onyx/cord.webp"),
  },
};
