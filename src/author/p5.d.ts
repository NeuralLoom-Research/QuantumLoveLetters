// As much of p5.js as this room uses, and no more.
declare module "p5" {
  class P5 {
    constructor(sketch: (p: P5) => void, host?: HTMLElement);
    static disableFriendlyErrors: boolean;

    readonly WEBGL: "webgl";
    readonly REPLACE: "copy";
    readonly ADD: "lighter";
    readonly LIGHTEST: "lighten";
    readonly TRIANGLE_STRIP: number;
    readonly HALF_FLOAT: "half-float";
    readonly UNSIGNED_BYTE: "unsigned-byte";
    readonly RGBA: "rgba";

    /** in WEBGL mode */
    readonly drawingContext: WebGL2RenderingContext;
    readonly deltaTime: number;
    readonly width: number;
    readonly height: number;
    setup: () => void;
    draw: () => void;

    createCanvas(width: number, height: number, renderer: P5["WEBGL"]): void;
    resizeCanvas(width: number, height: number, noRedraw?: boolean): void;
    setAttributes(attributes: Record<string, unknown>): void;
    pixelDensity(density: number): void;
    frameRate(fps: number): void;
    noStroke(): void;
    noLoop(): void;
    redraw(): void;
    remove(): void;
    clear(r: number, g: number, b: number, a: number): void;
    blendMode(mode: string): void;
    createShader(vertex: string, fragment: string): P5.Shader;
    shader(shader: P5.Shader): void;
    createFramebuffer(options: Record<string, unknown>): P5.Framebuffer;
    beginShape(kind: number): void;
    vertex(x: number, y: number): void;
    /** in WEBGL mode the shape can be drawn many times over; shaders tell them apart by gl_InstanceID */
    endShape(mode?: undefined, count?: number): void;
  }
  namespace P5 {
    interface Shader { setUniform(name: string, value: unknown): void }
    interface Framebuffer { begin(): void; end(): void; remove(): void }
  }
  export default P5;
}
