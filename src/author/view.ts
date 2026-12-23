// Where the visitor stands, and where the moon does. Metres: x to the right, y up,
// z from the window towards us.
import { WINDOW } from "./letter";

export type Vec = readonly [number, number, number];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const times = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec): Vec => times(a, 1 / Math.hypot(...a));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixed = (a: Vec, b: Vec, t: number): Vec => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Left and bottom of the glass in the room, its width and height. */
export const SILL = [-0.93, 0.36, WINDOW.width, WINDOW.height] as const;

/** The way the moonlight travels. `lean` is how far it goes sideways for each metre into
    the room, `low` how steeply it falls (radians). */
export function moonOf(lean: number, low: number): Vec {
  return unit([lean, -Math.tan(low), 1]);
}

/** Where on the floor the light lands that came through this place on the glass (metres
    from its lower left corner; if none is given, its middle). */
export function landing(moon: Vec, [x, y]: readonly [number, number] = [SILL[2] / 2, SILL[3] / 2]): Vec {
  const way = -(SILL[1] + y) / moon[1];
  return [SILL[0] + x + moon[0] * way, 0, moon[2] * way];
}

export interface View { eye: Vec; right: Vec; up: Vec; ahead: Vec; tall: number }

/** 0 on a screen that lies, 1 on one that stands. */
export const narrowness = (aspect: number): number => Math.min(1, Math.max(0, (1.3 - aspect) / 0.75));
/** How far sideways the moon stands: on a tall screen there is less room for its light. */
export const leanFor = (aspect: number): number => mix(0.2, 0.045, narrowness(aspect));
export const LOW = 0.7;

/** From standing at the back of the room (near = 0) to kneeling on the floor (near = 1). */
export function viewFrom(aspect: number, near: number, focus: Vec, sway: readonly [number, number]): View {
  const narrow = narrowness(aspect);
  // on a very wide screen the height is what is scarce, on a tall one the width
  const tall = Math.tan(mix(0.395, 0.52, narrow) * mix(1, 0.88, near));
  const stand: Vec = [mix(0.0, -0.22, narrow) + sway[0] * 0.1, 1.86 + sway[1] * 0.05, mix(5.35, 5.9, narrow)];
  const at: Vec = [mix(0.02, -0.22, narrow), mix(0.72, 0.8, narrow), 1.2];
  const kneel: Vec = [focus[0] + sway[0] * 0.02, mix(0.25, 0.43, narrow), focus[2] + mix(0.36, 0.5, narrow)];
  const down: Vec = [focus[0], 0, focus[2] - 0.05];
  // go down in a curve, the way one kneels, not in a straight line
  const t = near * near * (3 - 2 * near);
  const eye = mixed(stand, kneel, t);
  const from: Vec = [eye[0], mix(stand[1], kneel[1], Math.pow(t, 0.62)), eye[2]];
  const ahead = unit(sub(mixed(at, down, Math.min(1, t * 1.15)), from));
  const right = unit(cross(ahead, [0, 1, 0]));
  const up = cross(right, ahead);
  return { eye: from, right: times(right, tall * aspect), up: times(up, tall), ahead, tall };
}

/** The place in the light nearest to a place on the floor, a little in from its edges. */
export function inLight(moon: Vec, p: Vec): Vec {
  const way = p[2] / moon[2];
  const x = Math.min(0.86, Math.max(0.14, (p[0] - moon[0] * way - SILL[0]) / SILL[2]));
  const y = Math.min(0.86, Math.max(0.1, (-moon[1] * way - SILL[1]) / SILL[3]));
  return landing(moon, [x * SILL[2], y * SILL[3]]);
}

/** The place on the floor behind a point of the picture (-1..1 each way), if there is one. */
export function floorAt(v: View, x: number, y: number): Vec | null {
  const d: Vec = [v.ahead[0] + x * v.right[0] + y * v.up[0], v.ahead[1] + x * v.right[1] + y * v.up[1], v.ahead[2] + x * v.right[2] + y * v.up[2]];
  if (d[1] > -0.02) return null;
  const t = -v.eye[1] / d[1];
  return [v.eye[0] + d[0] * t, 0, v.eye[2] + d[2] * t];
}

/** Where a place in the room is in the picture (-1..1 each way). */
export function pictureOf(v: View, p: Vec): readonly [number, number] {
  const d = sub(p, v.eye);
  const deep = dot(d, v.ahead);
  return [dot(d, v.right) / dot(v.right, v.right) / deep, dot(d, v.up) / dot(v.up, v.up) / deep];
}
