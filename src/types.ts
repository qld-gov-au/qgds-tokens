export type DtcgColorValue = {
  colorSpace: "srgb";
  components: [number, number, number];
  alpha: number;
  hex: string;
};

export type FigmaColorTokenValue = {
  colorSpace: "srgb" | "lch" | "hsl";
  components: [number, number, number];
  alpha: number;
  hex: string;
};
