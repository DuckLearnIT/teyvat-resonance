import { Color, ShaderMaterial, Texture, Vector2, Vector4 } from "three";
import { FOCAL, REF_H, REF_W } from "./frame";
import type { Rect } from "./paint/layer";

const vertexShader = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec4 uRect;
  uniform vec3 uTint;
  uniform vec2 uCenter;
  uniform float uFocal;
  varying vec3 vWorld;
  void main() {
    float d = max(-vWorld.z, 1e-3);
    vec2 img = vec2(uCenter.x + uFocal * vWorld.x / d, uCenter.y - uFocal * vWorld.y / d);
    vec2 uv = vec2((img.x - uRect.x) / (uRect.z - uRect.x), 1.0 - (img.y - uRect.y) / (uRect.w - uRect.y));
    vec4 texel = texture2D(uMap, uv);
    gl_FragColor = vec4(texel.rgb * uTint, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Samples a texture painted in reference-pixel space at the point where the
 * fragment appears to the base camera. Any geometry can share one painted
 * layer, and the paint stays glued to the surfaces when the live camera moves.
 */
export function projectedMaterial(map: Texture, rect: Rect) {
  return new ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uRect: { value: new Vector4(rect.x0, rect.y0, rect.x1, rect.y1) },
      uTint: { value: new Color(1, 1, 1) },
      uCenter: { value: new Vector2(REF_W / 2, REF_H / 2) },
      uFocal: { value: FOCAL },
    },
    vertexShader,
    fragmentShader,
  });
}
