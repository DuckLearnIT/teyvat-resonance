import { ShaderMaterial, Texture, Vector2, Vector4 } from "three";
import { FOCAL, REF_H, REF_W } from "./frame";
import type { Rect } from "./paint/layer";

/** Pillow-shaped CRT outline fitted to the reference (reference px). */
export const SCREEN_SHAPE = {
  cx: 997.3,
  cy: 464.2,
  a: 361.6,
  b: 266.7,
  kx: 0.0795,
  ky: 0.0837,
  r: 43.4,
};

const vertexShader = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uUI;
  uniform vec4 uRect;
  uniform vec2 uCenter;
  uniform float uFocal;
  uniform float uTime;
  uniform float uSquashX;
  uniform float uSquashY;
  uniform float uBright;
  uniform float uPicture;
  uniform float uNoise;
  uniform float uConnect;
  uniform float uTitleOverlay;
  varying vec3 vWorld;

  const vec2 C = vec2(${SCREEN_SHAPE.cx.toFixed(2)}, ${SCREEN_SHAPE.cy.toFixed(2)});
  const float A = ${SCREEN_SHAPE.a.toFixed(2)};
  const float B = ${SCREEN_SHAPE.b.toFixed(2)};

  float pillow(vec2 p) {
    vec2 q = p - C;
    float hw = A * (1.0 - ${SCREEN_SHAPE.kx} * (q.y / B) * (q.y / B));
    float hh = B * (1.0 - ${SCREEN_SHAPE.ky} * (q.x / A) * (q.x / A));
    vec2 w = vec2(abs(q.x) / hw * A, abs(q.y) / hh * B);
    vec2 d = w - vec2(A - ${SCREEN_SHAPE.r}, B - ${SCREEN_SHAPE.r});
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - ${SCREEN_SHAPE.r};
  }

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }

  // Arc with round caps, opening upwards (angle measured from straight up).
  float sdArc(vec2 p, vec2 c, float r, float halfAngle, float th) {
    vec2 q = p - c;
    float a = clamp(atan(q.x, -q.y), -halfAngle, halfAngle);
    return length(q - vec2(sin(a), -cos(a)) * r) - th * 0.5;
  }

  float gauss(vec2 p, vec2 c, vec2 s) {
    vec2 d = (p - c) / s;
    return exp(-0.5 * dot(d, d));
  }

  void main() {
    float dep = max(-vWorld.z, 1e-3);
    vec2 img = vec2(uCenter.x + uFocal * vWorld.x / dep, uCenter.y - uFocal * vWorld.y / dep);
    float sd = pillow(img);
    float aa = fwidth(sd) * 0.8 + 0.3;
    float glass = 1.0 - smoothstep(-aa, aa, sd);

    // Power transitions squash the raster towards the centre line / dot.
    vec2 q = img - C;
    vec2 src = C + q / vec2(max(uSquashX, 1e-3), max(uSquashY, 1e-3));
    float raster = 1.0 - smoothstep(-aa, aa, pillow(src));
    raster *= step(0.0005, uSquashX * uSquashY);

    vec2 uv = (src - uRect.xy) / (uRect.zw - uRect.xy);
    uv.y = 1.0 - uv.y;
    vec3 col = texture2D(uUI, uv).rgb;

    // Wi-Fi glyph, pulsing outwards while "connecting" on the title screen.
    if (uTitleOverlay > 0.001) {
      vec2 wc = vec2(997.5, 640.0);
      float pulse = uConnect;
      float dDot = length(src - vec2(997.5, 617.5)) - 15.5;
      float dIn = sdArc(src, wc, 58.0, 0.56, 12.6);
      float dOut = sdArc(src, wc, 91.0, 0.64, 12.6);
      float fw = fwidth(dDot) * 0.8 + 0.25;
      float t = uTime * 2.4;
      float wDot = mix(1.0, 0.75 + 0.6 * max(0.0, sin(t)), pulse);
      float wIn = mix(1.0, 0.75 + 0.6 * max(0.0, sin(t - 0.9)), pulse);
      float wOut = mix(1.0, 0.75 + 0.6 * max(0.0, sin(t - 1.8)), pulse);
      vec3 edge = toLinear(vec3(0.118, 0.247, 0.341));
      float dAll = min(dDot, min(dIn, dOut));
      col = mix(col, edge, (1.0 - smoothstep(-fw, fw, dAll - 1.6)) * 0.85 * uTitleOverlay);
      col = mix(col, toLinear(vec3(0.161, 0.325, 0.416)) * wDot, (1.0 - smoothstep(-fw, fw, dDot)) * uTitleOverlay);
      col = mix(col, toLinear(vec3(0.165, 0.318, 0.412)) * wIn, (1.0 - smoothstep(-fw, fw, dIn)) * uTitleOverlay);
      col = mix(col, toLinear(vec3(0.212, 0.349, 0.416)) * wOut, (1.0 - smoothstep(-fw, fw, dOut)) * uTitleOverlay);
    }

    // Subtle CRT life: rolling band, grain and fine scanlines.
    float roll = 0.018 * smoothstep(0.75, 1.0, sin(img.y * 0.012 - uTime * 0.9));
    float scanAmp = 0.03 * smoothstep(1.1, 0.55, fwidth(img.y));
    float scan = 1.0 - scanAmp * (0.5 + 0.5 * sin(img.y * 2.6));
    float grain = (hash(img * 0.5 + fract(uTime * 7.0)) - 0.5) * 0.02;
    col = col * (scan + roll) + grain * col;
    col = mix(col, vec3(hash(floor(img * 0.7) + fract(uTime * 13.0))) * 0.35, uNoise);

    // Darkened edges of the curved tube.
    float vig = mix(0.84, 1.0, smoothstep(0.0, 110.0, -sd));
    vec3 picture = col * vig * raster * uBright * uPicture;

    // Room reflections on the glass (present even with the set switched off).
    vec3 refl = vec3(0.0);
    refl += vec3(0.145, 0.16, 0.165) * gauss(img, vec2(786.0, 271.0), vec2(27.0, 9.5));
    refl += vec3(0.032, 0.036, 0.038) * gauss(img, vec2(786.0, 273.0), vec2(58.0, 22.0));
    refl += vec3(0.055, 0.06, 0.062) * gauss(img, vec2(926.0, 352.0), vec2(36.0, 40.0));
    refl += vec3(0.30, 0.20, 0.125) * gauss(img, vec2(1178.0, 473.0), vec2(30.0, 26.0));
    refl += vec3(0.04, 0.03, 0.02) * gauss(img, vec2(1178.0, 473.0), vec2(75.0, 55.0));
    refl += vec3(0.006) * gauss(img, vec2(760.0, 300.0), vec2(170.0, 140.0));
    vec3 tube = vec3(0.0015, 0.0025, 0.003) * vig;
    vec3 screen = tube + picture + refl;

    vec3 recess = mix(vec3(0.0048, 0.0108, 0.0114), vec3(0.0055, 0.016, 0.024), exp(-max(sd, 0.0) / 3.0));
    gl_FragColor = vec4(mix(recess, screen, glass), 1.0);
    #include <colorspace_fragment>
  }
`;

export interface CrtUniforms {
  uTime: { value: number };
  uSquashX: { value: number };
  uSquashY: { value: number };
  uBright: { value: number };
  uPicture: { value: number };
  uNoise: { value: number };
  uConnect: { value: number };
  uTitleOverlay: { value: number };
}

export function crtMaterial(ui: Texture, rect: Rect) {
  const material = new ShaderMaterial({
    uniforms: {
      uUI: { value: ui },
      uRect: { value: new Vector4(rect.x0, rect.y0, rect.x1, rect.y1) },
      uCenter: { value: new Vector2(REF_W / 2, REF_H / 2) },
      uFocal: { value: FOCAL },
      uTime: { value: 0 },
      uSquashX: { value: 1 },
      uSquashY: { value: 1 },
      uBright: { value: 1 },
      uPicture: { value: 1 },
      uNoise: { value: 0 },
      uConnect: { value: 0 },
      uTitleOverlay: { value: 1 },
    },
    vertexShader,
    fragmentShader,
  });
  return material as ShaderMaterial & { uniforms: CrtUniforms };
}
