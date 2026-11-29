import { CanvasTexture, LinearMipmapLinearFilter, LinearFilter, SRGBColorSpace } from "three";

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * A canvas whose drawing coordinates are reference-image pixels. `scale`
 * controls how many texels back each reference pixel.
 */
export class Layer {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;

  constructor(
    readonly rect: Rect,
    readonly scale = 2,
  ) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = Math.round((rect.x1 - rect.x0) * scale);
    this.canvas.height = Math.round((rect.y1 - rect.y0) * scale);
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas unavailable");
    this.ctx = ctx;
    this.reset();
  }

  reset() {
    this.ctx.setTransform(
      this.scale,
      0,
      0,
      this.scale,
      -this.rect.x0 * this.scale,
      -this.rect.y0 * this.scale,
    );
  }

  toTexture(anisotropy = 8) {
    const texture = new CanvasTexture(this.canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = anisotropy;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.generateMipmaps = true;
    return texture;
  }
}
