// Pictures, once they have arrived, as something the words can be lit by.
import type { GL } from "./gl";

interface Held {
  tex: WebGLTexture;
  ready: boolean;
  /** it could not be fetched; the page shows the plain image instead */
  gone: boolean;
}

export class Pictures {
  private readonly held = new Map<string, Held>();
  private readonly gl: GL;
  private readonly arrived: () => void;

  constructor(gl: GL, arrived: () => void) {
    this.gl = gl;
    this.arrived = arrived;
  }

  /** The picture at this address, or null until it is here. */
  get(src: string): WebGLTexture | null {
    const known = this.held.get(src);
    if (known) return known.ready ? known.tex : null;
    this.fetch(src);
    return null;
  }

  failed(src: string): boolean {
    return this.held.get(src)?.gone ?? false;
  }

  private fetch(src: string): void {
    const { gl } = this;
    const held: Held = { tex: gl.createTexture(), ready: false, gone: false };
    this.held.set(src, held);
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      if (gl.isContextLost()) return;
      gl.bindTexture(gl.TEXTURE_2D, held.tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      held.ready = true;
      this.arrived();
    };
    image.onerror = () => {
      held.gone = true;
      this.arrived();
    };
    image.src = src;
  }
}
