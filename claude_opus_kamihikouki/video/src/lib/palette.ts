// 作品の3色。中間調はこの3色の混色だけで作る。
export const NAVY = "#141B3D";
export const PAPER = "#F2E9D8";
export const RED = "#FF4B2B";

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function mixHex(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const c = ca.map((v, i) => Math.round((v + (cb[i] - v) * t) * 255));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
