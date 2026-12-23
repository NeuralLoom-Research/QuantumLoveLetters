// The air over the floor. The dust lies there like a thin cloth of 160,000 characters:
// move, and the cloth is lifted and carried; be still, and it comes down again, every
// character to its own place.
import { FLOOR } from "./floor";

export const CLOTH = { cols: 60, rows: 66 } as const;
const { cols: W, rows: H } = CLOTH;
const N = W * H;
const [CX, CZ] = [FLOOR.width / (W - 1), FLOOR.depth / (H - 1)];

/** Metres a displacement can be written down in, either way. */
export const SWAY = 2;
/** How fast dust falls through still air (m/s). */
const FALL = 0.088;
/** Seconds in which the wind tires, across the floor and upwards. */
const REST = 1.7;
const SINK = 0.95;
/** The strongest updraught there is (m/s). */
const GUST = 1.9;

const field = () => new Float32Array(N);

/** The value of a field between its points. */
function pick(f: Float32Array, x: number, z: number): number {
  const cx = x < 0 ? 0 : x > W - 1.001 ? W - 1.001 : x;
  const cz = z < 0 ? 0 : z > H - 1.001 ? H - 1.001 : z;
  const i = cx | 0;
  const j = cz | 0;
  const a = cx - i;
  const b = cz - j;
  const k = j * W + i;
  return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + W] * (1 - a) + f[k + W + 1] * a) * b;
}

export class Air {
  /** where each point of the cloth is, away from home: sideways, up, towards us */
  readonly dx = field();
  readonly dy = field();
  readonly dz = field();
  private readonly vx = field();
  private readonly vy = field();
  private readonly vz = field();
  /** the wind: across the floor, and up */
  private readonly ux = field();
  private readonly uz = field();
  private readonly up = field();
  private readonly spareX = field();
  private readonly spareZ = field();
  private readonly pressure = field();
  /** how much of the dust is off the floor, 0 to 1 */
  aloft = 0;
  private moving = false;
  /** seconds since anything last stirred */
  private rest = 0;

  /** Something moved here: at (x, z) on the floor, this fast (m/s), over this radius. */
  stir(x: number, z: number, sx: number, sz: number, lift: number, radius: number): void {
    const [gx, gz] = [(x - FLOOR.x) / CX, (z - FLOOR.z) / CZ];
    const [rx, rz] = [(radius * 2.2) / CX, (radius * 2.2) / CZ];
    for (let j = Math.max(0, Math.floor(gz - rz)); j <= Math.min(H - 1, Math.ceil(gz + rz)); j++)
      for (let i = Math.max(0, Math.floor(gx - rx)); i <= Math.min(W - 1, Math.ceil(gx + rx)); i++) {
        const ax = (i - gx) * CX;
        const az = (j - gz) * CZ;
        const near = Math.exp(-(ax * ax + az * az) / (radius * radius));
        const k = j * W + i;
        this.ux[k] += sx * near;
        this.uz[k] += sz * near;
        this.up[k] = Math.min(GUST, this.up[k] + lift * near);
      }
    this.moving = true;
    this.rest = 0;
  }

  /** A breath: the air goes outwards from here, and up. */
  breathe(x: number, z: number, force: number, radius: number): void {
    this.stir(x, z, 0, 0, force, radius);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const ax = FLOOR.x + i * CX - x;
      const az = FLOOR.z + j * CZ - z;
      const r = Math.sqrt(ax * ax + az * az) + 0.02;
      const push = (force * 0.6 * Math.exp(-(r * r) / (radius * radius * 2.4)) * Math.min(1, r / 0.1)) / r;
      this.ux[j * W + i] += ax * push;
      this.uz[j * W + i] += az * push;
    }
  }

  step(dt: number): void {
    if (!this.moving) return;
    this.rest += dt;
    this.blow(dt);
    const { dx, dy, dz, vx, vy, vz, ux, uz, up } = this;
    const hold = 1 - Math.exp(-dt * 5.5);
    const slow = Math.exp(-dt * 0.36);
    const sure = Math.exp(-dt * 3.2);
    let off = 0;
    let gust = 0;
    for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) {
      const gx = i + dx[k] / CX;
      const gz = j + dz[k] / CZ;
      const high = dy[k];
      vx[k] += (pick(ux, gx, gz) - vx[k]) * hold;
      vz[k] += (pick(uz, gx, gz) - vz[k]) * hold;
      // the wind thins out higher up
      vy[k] += (pick(up, gx, gz) / (1 + high * 1.1) - FALL - vy[k]) * hold;
      let y = high + vy[k] * dt;
      if (y <= 0) {
        y = 0;
        if (vy[k] < 0) vy[k] = 0;
      }
      // what has left its place is drawn back to it, slowly in the air, surely near the floor
      const home = y < 0.05 ? sure : slow;
      const loose = y > 0.08 ? 1 : y * 12;
      const x = (dx[k] + vx[k] * dt * loose) * home;
      const z = (dz[k] + vz[k] * dt * loose) * home;
      dx[k] = x > SWAY ? SWAY : x < -SWAY ? -SWAY : x;
      dz[k] = z > SWAY ? SWAY : z < -SWAY ? -SWAY : z;
      dy[k] = y > SWAY ? SWAY : y;
      off += y > 0.2 ? 1 : y * 5;
      if (up[k] > gust) gust = up[k];
    }
    this.aloft = off / N;
    // a slow hand gathers its wind little by little: do not call it over too soon
    if (this.rest > 0.5 && this.aloft < 1e-4 && gust < FALL) this.settle();
  }

  private settle(): void {
    for (const a of [this.dx, this.dy, this.dz, this.vx, this.vy, this.vz, this.ux, this.uz, this.up]) a.fill(0);
    this.aloft = 0;
    this.moving = false;
  }

  /** The wind carries itself, keeps most of its volume, and tires. */
  private blow(dt: number): void {
    const { ux, uz, up, spareX, spareZ, pressure } = this;
    const [bx, bz] = [dt / CX, dt / CZ];
    for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) {
      const x = i - ux[k] * bx;
      const z = j - uz[k] * bz;
      spareX[k] = pick(ux, x, z);
      spareZ[k] = pick(uz, x, z);
    }
    pressure.fill(0);
    for (let n = 0; n < 8; n++) for (let j = 1; j < H - 1; j++) for (let i = 1, k = j * W + 1; i < W - 1; i++, k++)
      pressure[k] = (pressure[k - 1] + pressure[k + 1] + pressure[k - W] + pressure[k + W] - (spareX[k + 1] - spareX[k - 1] + spareZ[k + W] - spareZ[k - W]) * 0.5) * 0.25;
    const tired = Math.exp(-dt / REST);
    const sinking = Math.exp(-dt / SINK);
    // only part of the squeeze is taken out: the rest is what lets a breath spread
    for (let j = 1; j < H - 1; j++) for (let i = 1, k = j * W + 1; i < W - 1; i++, k++) {
      ux[k] = (spareX[k] - (pressure[k + 1] - pressure[k - 1]) * 0.42) * tired;
      uz[k] = (spareZ[k] - (pressure[k + W] - pressure[k - W]) * 0.42) * tired;
    }
    for (let k = 0; k < N; k++) up[k] *= sinking;
  }

  /** The cloth as a picture, two bytes to a number: sideways and up in the left half,
      towards us in the right. */
  write(out: Uint8ClampedArray): void {
    const { dx, dy, dz } = this;
    const scale = 65535 / (2 * SWAY);
    for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) {
      const at = (j * W * 2 + i) * 4;
      const a = Math.round((dx[k] + SWAY) * scale);
      const b = Math.round((dy[k] + SWAY) * scale);
      const c = Math.round((dz[k] + SWAY) * scale);
      out[at] = a >> 8;
      out[at + 1] = a & 255;
      out[at + 2] = b >> 8;
      out[at + 3] = b & 255;
      out[at + W * 4] = c >> 8;
      out[at + W * 4 + 1] = c & 255;
      out[at + W * 4 + 3] = 255;
    }
  }
}
