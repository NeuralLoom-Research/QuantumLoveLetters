// The few WebGL2 calls the light needs, and nothing else.

export type GL = WebGL2RenderingContext;

export interface Program {
  readonly handle: WebGLProgram;
  /** a uniform's place, looked up once and remembered */
  at(name: string): WebGLUniformLocation | null;
}

const HEAD = "#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp usampler2D;\n";

/** `attributes`, where given, are seated in that order, so that programs can share one set of sheets. */
export function program(gl: GL, vs: string, fs: string, name: string, attributes: readonly string[] = []): Program {
  const build = (type: number, source: string): WebGLShader => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error(`${name}: no shader (the context may be lost)`);
    gl.shaderSource(shader, HEAD + source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      throw new Error(`${name}: ${gl.getShaderInfoLog(shader)}`);
    }
    return shader;
  };
  const handle = gl.createProgram();
  const v = build(gl.VERTEX_SHADER, vs);
  const f = build(gl.FRAGMENT_SHADER, fs);
  gl.attachShader(handle, v);
  gl.attachShader(handle, f);
  attributes.forEach((attribute, i) => gl.bindAttribLocation(handle, i, attribute));
  gl.linkProgram(handle);
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`${name}: ${gl.getProgramInfoLog(handle)}`);
  gl.deleteShader(v);
  gl.deleteShader(f);
  const places = new Map<string, WebGLUniformLocation | null>();
  return {
    handle,
    at(uniform) {
      if (!places.has(uniform)) places.set(uniform, gl.getUniformLocation(handle, uniform));
      return places.get(uniform) ?? null;
    },
  };
}

export interface TextureShape {
  format: number;
  internal: number;
  type: number;
  filter?: number;
}

export function texture(gl: GL, w: number, h: number, shape: TextureShape, data: ArrayBufferView | null = null): WebGLTexture {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, shape.internal, w, h, 0, shape.format, shape.type, data);
  const filter = shape.filter ?? gl.LINEAR;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

/** Something to draw into: one or more colours, and a depth that can be read back, if asked for. */
export interface Target {
  readonly w: number;
  readonly h: number;
  readonly frame: WebGLFramebuffer;
  readonly colors: readonly WebGLTexture[];
  readonly depth: WebGLTexture | null;
  free(): void;
}

export function target(gl: GL, w: number, h: number, { colors = 1, depth = false, filter }: { colors?: number; depth?: boolean; filter?: number | readonly number[] } = {}): Target {
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  const layers = Array.from({ length: colors }, (_, i) => texture(gl, w, h, { internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, filter: typeof filter === "object" ? filter[i] : filter }));
  layers.forEach((tex, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, tex, 0));
  gl.drawBuffers(layers.length ? layers.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]);
  if (!layers.length) gl.readBuffer(gl.NONE);
  const d = depth ? texture(gl, w, h, { internal: gl.DEPTH_COMPONENT24, format: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT, filter: gl.NEAREST }) : null;
  if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0);
  return {
    w,
    h,
    frame,
    colors: layers,
    depth: d,
    free() {
      gl.deleteFramebuffer(frame);
      for (const tex of layers) gl.deleteTexture(tex);
      gl.deleteTexture(d);
    },
  };
}

/** Give a texture a seat, and tell a program's sampler where it sits. */
export function seat(gl: GL, p: Program, name: string, unit: number, tex: WebGLTexture | null): void {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniform1i(p.at(name), unit);
}

/** One triangle that covers everything, and the three corners it is drawn from. */
export const WHOLE = `layout(location = 0) in vec2 aCorner; out vec2 vAt;
void main() {
  vAt = aCorner;
  gl_Position = vec4(aCorner * 2.0 - 1.0, 0.0, 1.0);
}`;
export function corners(gl: GL): WebGLVertexArrayObject {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  return vao;
}
