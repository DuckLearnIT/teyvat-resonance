import { Parser, type ParsedPmx } from 'mmd-parser';
import {
  BackSide,
  Bone,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshBasicMaterial,
  Quaternion,
  RepeatWrapping,
  Skeleton,
  SkinnedMesh,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Uint16BufferAttribute,
  Uint32BufferAttribute,
  Vector3,
} from 'three';
import { TGALoader } from 'three/examples/jsm/loaders/TGALoader.js';
import { MMD_CDN_BASE } from '../data/companions';

export interface DynamicHairBone {
  bone: Bone;
  restQuat: Quaternion;
  chainDepth: number;
  phase: number;
}

export interface CharacterMorphChannels {
  blink: number[];
  happyEye: number[];
  winkEye: number[];
  gentleEye: number[];
  poutEye: number[];
  surprisedEye: number[];
  lowerLidSmile: number[];
  smileMouth: number[];
  poutMouth: number[];
  teheMouth: number[];
  vowelA: number[];
  vowelI: number[];
  vowelU: number[];
  vowelE: number[];
  vowelO: number[];
  shyBrow: number[];
  happyBrow: number[];
  raiseBrow: number[];
  poutBrow: number[];
}

export interface SharedAnime2DUniforms {
  uNightShadow: { value: Vector3 };
  uNightLit: { value: Vector3 };
  uFaceTint: { value: Vector3 };
  uRimColor: { value: Vector3 };
  uRimStrength: { value: number };
  uOutlineDim: { value: number };
}

export interface LoadedPmxCharacter {
  group: Group;
  mesh: SkinnedMesh;
  outlineMesh: SkinnedMesh;
  animeUniforms: SharedAnime2DUniforms;
  bonesByName: Map<string, Bone>;
  morphs: CharacterMorphChannels;
  hairBones: DynamicHairBone[];
  ahogeBones: DynamicHairBone[];
  hatBone: Bone | null;
  metrics: {
    headY: number;
    neckY: number;
    crownY: number;
    bboxMaxY: number;
  };
  dispose: () => void;
}

let sharedParser: Parser | null = null;

function getParser(): Parser {
  if (!sharedParser) {
    sharedParser = new Parser();
  }
  return sharedParser;
}

export function resolvePmxAssetUrl(pmxDir: string, relFile: string): string {
  const combined = `${pmxDir.replace(/\\/g, '/')}/${relFile.replace(/\\/g, '/')}`;
  const stack: string[] = [];
  for (const rawSeg of combined.split('/')) {
    if (!rawSeg || rawSeg === '.') continue;
    if (rawSeg === '..') {
      stack.pop();
      continue;
    }
    let decoded = rawSeg;
    try {
      decoded = decodeURIComponent(rawSeg);
    } catch {
      // keep raw segment
    }
    stack.push(encodeURIComponent(decoded));
  }
  return `${MMD_CDN_BASE}/${stack.join('/')}`;
}

const WANTED_MORPH_PATTERNS: Array<{
  bucket: keyof CharacterMorphChannels;
  regex: RegExp;
  panel?: number;
}> = [
  { bucket: 'blink', regex: /^(まばたき|瞬き|blink)$/i },
  { bucket: 'happyEye', regex: /^(笑い|笑い1|笑い2|にっこり|smile)$/i },
  { bucket: 'happyEye', regex: /^(にこり)$/i, panel: 2 },
  { bucket: 'winkEye', regex: /^(ウィンク２|ウィンク)$/i },
  { bucket: 'gentleEye', regex: /^(なごみ|なごみ1)$/i },
  { bucket: 'poutEye', regex: /^(じと目|ジト目)$/i },
  { bucket: 'surprisedEye', regex: /^(びっくり|びっくり1)$/i },
  { bucket: 'lowerLidSmile', regex: /^(下眼上)$/i, panel: 2 },
  { bucket: 'smileMouth', regex: /^(口角上げ|にやり|にやり２|ω)$/i },
  { bucket: 'poutMouth', regex: /^(口角下げ|ん)$/i },
  { bucket: 'teheMouth', regex: /^(てへぺろ|ぺろっ)$/i },
  { bucket: 'vowelA', regex: /^(あ)$/i, panel: 3 },
  { bucket: 'vowelI', regex: /^(い)$/i, panel: 3 },
  { bucket: 'vowelU', regex: /^(う)$/i, panel: 3 },
  { bucket: 'vowelE', regex: /^(え)$/i, panel: 3 },
  { bucket: 'vowelO', regex: /^(お)$/i, panel: 3 },
  { bucket: 'shyBrow', regex: /^(恥ずかしい|困る)$/i, panel: 1 },
  { bucket: 'happyBrow', regex: /^(にこり)$/i, panel: 1 },
  { bucket: 'raiseBrow', regex: /^(上)$/i, panel: 1 },
  { bucket: 'poutBrow', regex: /^(怒り)$/i, panel: 1 },
];

/**
 * Welds split hard-edge normals at identical vertex positions so inverted-hull
 * 2D anime ink outlines never split open at hat brims, crowns, or sharp collars.
 */
function computeSmoothOutlineNormals(
  positions: Float32Array,
  normals: Float32Array,
  vCount: number,
): Float32Array {
  const buckets = new Map<string, [number, number, number]>();
  for (let i = 0; i < vCount; i++) {
    const p3 = i * 3;
    const key = `${Math.round(positions[p3] * 1000)},${Math.round(positions[p3 + 1] * 1000)},${Math.round(positions[p3 + 2] * 1000)}`;
    let acc = buckets.get(key);
    if (!acc) {
      acc = [0, 0, 0];
      buckets.set(key, acc);
    }
    acc[0] += normals[p3];
    acc[1] += normals[p3 + 1];
    acc[2] += normals[p3 + 2];
  }

  const smooth = new Float32Array(vCount * 3);
  for (let i = 0; i < vCount; i++) {
    const p3 = i * 3;
    const key = `${Math.round(positions[p3] * 1000)},${Math.round(positions[p3 + 1] * 1000)},${Math.round(positions[p3 + 2] * 1000)}`;
    const acc = buckets.get(key)!;
    const len = Math.hypot(acc[0], acc[1], acc[2]);
    if (len > 1e-5) {
      smooth[p3] = acc[0] / len;
      smooth[p3 + 1] = acc[1] / len;
      smooth[p3 + 2] = acc[2] / len;
    } else {
      smooth[p3] = normals[p3];
      smooth[p3 + 1] = normals[p3 + 1];
      smooth[p3 + 2] = normals[p3 + 2];
    }
  }
  return smooth;
}

function groupUsesAlphaCutout(
  image: HTMLImageElement | ImageBitmap | ImageData,
  uvAttr: Float32BufferAttribute,
  indexArr: ArrayLike<number>,
  groupStart: number,
  groupCount: number,
): boolean {
  const width = image.width;
  const height = image.height;
  if (!width || !height) return false;

  let pixels: ArrayLike<number>;
  if ('data' in image) {
    pixels = image.data as ArrayLike<number>;
    if (pixels.length !== width * height * 4) return false;
    return sampleUvAlpha(pixels, width, height, uvAttr, indexArr, groupStart, groupCount);
  } else {
    const canvas = document.createElement('canvas');
    const cw = Math.min(512, width);
    const ch = Math.min(512, height);
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(image, 0, 0, cw, ch);
    pixels = ctx.getImageData(0, 0, cw, ch).data;
    return sampleUvAlpha(pixels, cw, ch, uvAttr, indexArr, groupStart, groupCount);
  }
}

function sampleUvAlpha(
  pixels: ArrayLike<number>,
  w: number,
  h: number,
  uvAttr: Float32BufferAttribute,
  indexArr: ArrayLike<number>,
  groupStart: number,
  groupCount: number,
): boolean {
  const alphaAt = (u: number, v: number): number => {
    let x = Math.round(u * w) % w;
    let y = Math.round(v * h) % h;
    if (x < 0) x += w;
    if (y < 0) y += h;
    return pixels[(y * w + x) * 4 + 3];
  };

  const triCount = Math.floor(groupCount / 3);
  const step = Math.max(1, Math.floor(triCount / 240));
  for (let t = 0; t < triCount; t += step) {
    const base = groupStart + t * 3;
    let cx = 0;
    let cy = 0;
    for (let k = 0; k < 3; k++) {
      const vi = indexArr[base + k];
      const u = uvAttr.getX(vi);
      const v = uvAttr.getY(vi);
      if (alphaAt(u, v) < 250) return true;
      cx += u;
      cy += v;
    }
    if (alphaAt(cx / 3, cy / 3) < 250) return true;
  }
  return false;
}

/**
 * Injects HoYoverse-style 2D Flat Anime Cel Shading into MeshBasicMaterial:
 * - Face, skin, and eyes stay flat, luminous 2D illustration (zero 3D nose/cheek shadows!)
 * - Hair & clothes use a camera-relative 2D key light with a razor-crisp 2-tone cel step
 *   and cool-periwinkle anime cel shadow (never dark 3D Lambert/Phong gradients!)
 * - Supports PMX MatCap sphere maps (.sph multiply / .spa & mc*.png additive gold & hair sheen)
 */
function configureAnime2DCelMaterial(
  mat: MeshBasicMaterial,
  shared: SharedAnime2DUniforms,
  opts: {
    materialKind: 0 | 1 | 2; // 0 = hair/outfit 2-tone night cel, 1 = flat 2D night skin/face, 2 = eye/fx
    matcapTex: Texture | null;
    matcapMode: 0 | 1 | 2;
  },
) {
  const hasMatcap = Boolean(opts.matcapTex && opts.matcapMode > 0);
  mat.customProgramCacheKey = () =>
    `hoyoverse-2d-night-cel-v2-m${hasMatcap ? opts.matcapMode : 0}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNightShadow = shared.uNightShadow;
    shader.uniforms.uNightLit = shared.uNightLit;
    shader.uniforms.uFaceTint = shared.uFaceTint;
    shader.uniforms.uRimColor = shared.uRimColor;
    shader.uniforms.uRimStrength = shared.uRimStrength;
    shader.uniforms.uMatKind = { value: opts.materialKind };
    if (hasMatcap && opts.matcapTex) {
      shader.uniforms.uAnimeMatcap = { value: opts.matcapTex };
    }

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vAnimeViewNormal;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
#if defined( USE_SKINNING )
  vAnimeViewNormal = normalize( transformedNormal );
#else
  vAnimeViewNormal = normalize( normalMatrix * normal );
#endif`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vAnimeViewNormal;
uniform vec3 uNightShadow;
uniform vec3 uNightLit;
uniform vec3 uFaceTint;
uniform vec3 uRimColor;
uniform float uRimStrength;
uniform float uMatKind;
${hasMatcap ? 'uniform sampler2D uAnimeMatcap;' : ''}`,
      )
      .replace(
        'vec3 outgoingLight = reflectedLight.indirectDiffuse;',
        `vec3 N = normalize( vAnimeViewNormal );
if ( !gl_FrontFacing ) N = -N;

vec3 base2d = diffuseColor.rgb;
vec3 animeCol = base2d;

if ( uMatKind < 0.5 ) {
  // 2D Anime Dark-Room Hair / Hat / Outfit:
  // Razor-sharp 2-tone flat cel split between moody midnight-room shadow (~42%) and CRT-lit plane (~58%)
  vec3 keyDir = normalize( vec3( 0.28, 0.62, 0.42 ) );
  float ndl = dot( N, keyDir );
  float celStep = smoothstep( -0.05, 0.01, ndl );

  vec3 darkCel = base2d * uNightShadow;
  vec3 litCel = base2d * uNightLit;
  animeCol = mix( darkCel, litCel, celStep );

  ${
    hasMatcap
      ? opts.matcapMode === 2
        ? `{
    vec2 mUv = vec2( N.x * 0.5 + 0.5, 0.5 - N.y * 0.5 );
    vec3 mc = texture2D( uAnimeMatcap, mUv ).rgb;
    animeCol = min( vec3( 0.95 ), animeCol + mc * 0.09 );
  }`
        : `{
    vec2 mUv = vec2( N.x * 0.5 + 0.5, 0.5 - N.y * 0.5 );
    vec3 mc = texture2D( uAnimeMatcap, mUv ).rgb;
    animeCol = mix( animeCol, animeCol * mc, 0.40 );
  }`
      : ''
  }

  // Razor-crisp 2D CRT Phosphor Rim Band along hair, hat & shoulder silhouette facing the TV
  float tvRim = smoothstep( 0.65, 0.71, 1.0 - abs( N.z ) ) * smoothstep( -0.20, 0.35, N.y - N.z * 0.45 );
  animeCol += uRimColor * ( tvRim * uRimStrength * ( 0.45 + 0.55 * base2d.b ) );
} else if ( uMatKind < 1.5 ) {
  // 2D Anime Night-Room Face & Skin:
  // 100% flat 2D cel art (zero 3D nose/eye-socket polygon shadows!), graded to cozy dark-room key
  vec3 skinDark = base2d * ( uFaceTint * vec3( 0.92, 0.90, 0.95 ) );
  vec3 skinLit = base2d * uFaceTint;
  float flatFace = smoothstep( -0.55, 0.15, N.y );
  animeCol = mix( skinDark, skinLit, flatFace );

  // Delicate 2px CRT glow rim along cheek/jaw profile edge when turning back
  float cheekRim = smoothstep( 0.72, 0.78, 1.0 - abs( N.z ) ) * smoothstep( -0.15, 0.35, -N.z );
  animeCol += uRimColor * ( cheekRim * uRimStrength * 0.38 );
} else {
  // Eyes, irises & star highlights keep a soft anime night-sparkle clarity
  animeCol = base2d * mix( uFaceTint, vec3( 0.92, 0.94, 0.98 ), 0.45 );
}

vec3 outgoingLight = animeCol;`,
      );
  };
}

/**
 * Injects Crisp 2D Anime Ink Line-Art (Inverted Hull along welded `outlineNormal`)
 * graded into the cozy dark-room key.
 */
function configureAnime2DOutlineMaterial(
  mat: MeshBasicMaterial,
  shared: SharedAnime2DUniforms,
  opts: {
    thickness: number;
    edgeColor: Color;
    useCustomEdgeColor: number;
  },
) {
  mat.customProgramCacheKey = () => 'hoyoverse-2d-night-outline-v2';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uOutlineDim = shared.uOutlineDim;
    shader.uniforms.uOutlineThickness = { value: opts.thickness };
    shader.uniforms.uEdgeColor = { value: opts.edgeColor };
    shader.uniforms.uUseEdgeColor = { value: opts.useCustomEdgeColor };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 outlineNormal;
attribute float aEdgeRatio;
uniform float uOutlineThickness;`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `vec3 objectNormal = outlineNormal;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
#if defined( USE_SKINNING )
  vec3 outViewN = normalize( -transformedNormal );
  vec2 clipN = mat2( projectionMatrix ) * outViewN.xy;
  float clipLen = length( clipN );
  vec2 screenDir = clipLen > 1e-5 ? clipN / clipLen : vec2( 0.0 );
  float strokeW = uOutlineThickness * clamp( aEdgeRatio, 0.0, 1.2 );
  gl_Position.xy += screenDir * vec2( 0.62, 1.0 ) * strokeW * gl_Position.w;
  gl_Position.z += 0.00035 * gl_Position.w;
#endif`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uOutlineDim;
uniform vec3 uEdgeColor;
uniform float uUseEdgeColor;`,
      )
      .replace(
        'vec3 outgoingLight = reflectedLight.indirectDiffuse;',
        `vec3 autoInk = diffuseColor.rgb * diffuseColor.rgb * vec3( 0.26, 0.22, 0.32 ) + vec3( 0.02, 0.025, 0.04 );
vec3 inkCol = mix( autoInk, uEdgeColor, uUseEdgeColor );
vec3 outgoingLight = inkCol * uOutlineDim;`,
      );
  };
}

export async function loadPmxCharacter(
  pmxDir: string,
  pmxFile: string,
  onAsyncTextureReady?: () => void,
  signal?: AbortSignal,
): Promise<LoadedPmxCharacter> {
  const pmxUrl = resolvePmxAssetUrl(pmxDir, pmxFile);
  const resp = await fetch(pmxUrl, { mode: 'cors', signal });
  if (!resp.ok) {
    throw new Error(`Failed to fetch PMX (${resp.status}): ${pmxUrl}`);
  }
  const buffer = await resp.arrayBuffer();
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const data: ParsedPmx = getParser().parsePmx(buffer, true);
  const vCount = data.metadata.vertexCount;

  // 1. Build Vertex Buffers & Welded Smooth Outline Normals
  const positions = new Float32Array(vCount * 3);
  const normals = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const edgeRatios = new Float32Array(vCount);
  const skinIndices = new Uint16Array(vCount * 4);
  const skinWeights = new Float32Array(vCount * 4);

  let bboxMaxY = -Infinity;
  for (let i = 0; i < vCount; i++) {
    const v = data.vertices[i];
    const p3 = i * 3;
    positions[p3] = v.position[0];
    positions[p3 + 1] = v.position[1];
    positions[p3 + 2] = v.position[2];
    if (v.position[1] > bboxMaxY) bboxMaxY = v.position[1];

    normals[p3] = v.normal[0];
    normals[p3 + 1] = v.normal[1];
    normals[p3 + 2] = v.normal[2];

    edgeRatios[i] = typeof v.edgeRatio === 'number' && Number.isFinite(v.edgeRatio) ? v.edgeRatio : 1.0;

    const u2 = i * 2;
    uvs[u2] = Number.isFinite(v.uv[0]) ? v.uv[0] : 0;
    uvs[u2 + 1] = Number.isFinite(v.uv[1]) ? v.uv[1] : 0;

    const s4 = i * 4;
    let wSum = 0;
    for (let k = 0; k < 4; k++) {
      const si = k < v.skinIndices.length ? v.skinIndices[k] : 0;
      const sw = k < v.skinWeights.length ? v.skinWeights[k] : 0;
      skinIndices[s4 + k] = si >= 0 && si < data.bones.length ? si : 0;
      skinWeights[s4 + k] = Number.isFinite(sw) && sw > 0 ? sw : 0;
      wSum += skinWeights[s4 + k];
    }
    if (wSum > 0 && Math.abs(wSum - 1) > 1e-3) {
      for (let k = 0; k < 4; k++) skinWeights[s4 + k] /= wSum;
    } else if (wSum === 0) {
      skinWeights[s4] = 1;
    }
  }

  const smoothOutlineNormals = computeSmoothOutlineNormals(positions, normals, vCount);

  const fCount = data.metadata.faceCount;
  const indices =
    vCount > 65535 ? new Uint32Array(fCount * 3) : new Uint16Array(fCount * 3);
  for (let i = 0; i < fCount; i++) {
    const f = data.faces[i].indices;
    const i3 = i * 3;
    indices[i3] = f[0];
    indices[i3 + 1] = f[1];
    indices[i3 + 2] = f[2];
  }

  const geometry = new BufferGeometry();
  const posAttr = new Float32BufferAttribute(positions, 3);
  const normAttr = new Float32BufferAttribute(normals, 3);
  const uvAttr = new Float32BufferAttribute(uvs, 2);
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('normal', normAttr);
  geometry.setAttribute('outlineNormal', new Float32BufferAttribute(smoothOutlineNormals, 3));
  geometry.setAttribute('aEdgeRatio', new Float32BufferAttribute(edgeRatios, 1));
  geometry.setAttribute('uv', uvAttr);
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(skinWeights, 4));
  geometry.setIndex(
    vCount > 65535
      ? new Uint32BufferAttribute(indices, 1)
      : new Uint16BufferAttribute(indices, 1),
  );

  let faceOffset = 0;
  for (let i = 0; i < data.metadata.materialCount; i++) {
    const count = data.materials[i].faceCount * 3;
    geometry.addGroup(faceOffset, count, i);
    faceOffset += count;
  }

  // 2. Build Compact Relative Morph Targets
  const morphChannels: CharacterMorphChannels = {
    blink: [],
    happyEye: [],
    winkEye: [],
    gentleEye: [],
    poutEye: [],
    surprisedEye: [],
    lowerLidSmile: [],
    smileMouth: [],
    poutMouth: [],
    teheMouth: [],
    vowelA: [],
    vowelI: [],
    vowelU: [],
    vowelE: [],
    vowelO: [],
    shyBrow: [],
    happyBrow: [],
    raiseBrow: [],
    poutBrow: [],
  };
  const morphPositions: Float32BufferAttribute[] = [];

  const applyVertexMorphDelta = (
    targetArr: Float32Array,
    morphIdx: number,
    ratio: number,
  ) => {
    const m = data.morphs[morphIdx];
    if (!m || m.type !== 1) return;
    for (let e = 0; e < m.elements.length; e++) {
      const el = m.elements[e];
      if (!el.position || el.index < 0 || el.index >= vCount) continue;
      const o = el.index * 3;
      targetArr[o] += el.position[0] * ratio;
      targetArr[o + 1] += el.position[1] * ratio;
      targetArr[o + 2] += el.position[2] * ratio;
    }
  };

  for (let i = 0; i < data.morphs.length; i++) {
    const morph = data.morphs[i];
    if (morph.type !== 1 && morph.type !== 0) continue;

    let matchedBucket: keyof CharacterMorphChannels | null = null;
    for (const rule of WANTED_MORPH_PATTERNS) {
      if (rule.panel !== undefined && morph.panel !== undefined && morph.panel !== rule.panel) {
        continue;
      }
      if (rule.regex.test(morph.name.trim())) {
        if (morphChannels[rule.bucket].length === 0) {
          matchedBucket = rule.bucket;
        }
        break;
      }
    }
    if (!matchedBucket) continue;

    const delta = new Float32Array(vCount * 3);
    if (morph.type === 1) {
      applyVertexMorphDelta(delta, i, 1.0);
    } else if (morph.type === 0) {
      for (const sub of morph.elements) {
        if (typeof sub.index === 'number' && typeof sub.ratio === 'number') {
          applyVertexMorphDelta(delta, sub.index, sub.ratio);
        }
      }
    }

    const targetIndex = morphPositions.length;
    const attr = new Float32BufferAttribute(delta, 3);
    attr.name = morph.name;
    morphPositions.push(attr);
    morphChannels[matchedBucket].push(targetIndex);
  }

  if (morphPositions.length > 0) {
    geometry.morphTargetsRelative = true;
    geometry.morphAttributes.position = morphPositions;
  }
  geometry.computeBoundingSphere();

  // 3. Sanitize Bone Parent Hierarchy & Build Skeleton
  const bCount = data.bones.length;
  const parents = data.bones.map((b, i) =>
    Number.isInteger(b.parentIndex) &&
    b.parentIndex >= 0 &&
    b.parentIndex < bCount &&
    b.parentIndex !== i
      ? b.parentIndex
      : -1,
  );
  for (let i = 0; i < parents.length; i++) {
    const seen = new Set<number>();
    let cur = i;
    while (cur !== -1 && !seen.has(cur)) {
      seen.add(cur);
      cur = parents[cur];
    }
    if (cur !== -1) parents[cur] = -1;
  }

  const bones: Bone[] = [];
  const bonesByName = new Map<string, Bone>();
  for (let i = 0; i < bCount; i++) {
    const bd = data.bones[i];
    const bone = new Bone();
    bone.name = bd.name;
    let lx = Number.isFinite(bd.position[0]) ? bd.position[0] : 0;
    let ly = Number.isFinite(bd.position[1]) ? bd.position[1] : 0;
    let lz = Number.isFinite(bd.position[2]) ? bd.position[2] : 0;
    const pIdx = parents[i];
    if (pIdx !== -1) {
      const pb = data.bones[pIdx].position;
      lx -= Number.isFinite(pb[0]) ? pb[0] : 0;
      ly -= Number.isFinite(pb[1]) ? pb[1] : 0;
      lz -= Number.isFinite(pb[2]) ? pb[2] : 0;
    }
    bone.position.set(lx, ly, lz);
    bones.push(bone);
    if (!bonesByName.has(bd.name)) {
      bonesByName.set(bd.name, bone);
    }
  }

  // 4. Build HoYoverse 2D Anime Cel Materials + Crisp 2D Ink Outline Materials
  const texLoader = new TextureLoader();
  texLoader.setCrossOrigin('anonymous');
  let tgaLoader: TGALoader | null = null;
  const loadedTextures = new Map<string, Texture>();
  const texPromises: Promise<void>[] = [];

  const loadTex = (
    relPath: string,
    onLoaded?: (tex: Texture) => void,
  ): Texture => {
    const url = resolvePmxAssetUrl(pmxDir, relPath);
    const existing = loadedTextures.get(url);
    if (existing) {
      if (existing.image && onLoaded) {
        onLoaded(existing);
      } else if (onLoaded) {
        const prev = (existing.userData.onReadyList as Array<(t: Texture) => void>) ?? [];
        prev.push(onLoaded);
        existing.userData.onReadyList = prev;
      }
      return existing;
    }

    const isTga = url.split(/[?#]/, 1)[0].toLowerCase().endsWith('.tga');
    if (isTga && !tgaLoader) {
      tgaLoader = new TGALoader();
      tgaLoader.setCrossOrigin('anonymous');
    }

    let resolveReady!: () => void;
    texPromises.push(
      new Promise<void>((res) => {
        resolveReady = res;
      }),
    );

    const callbacks: Array<(t: Texture) => void> = onLoaded ? [onLoaded] : [];
    const tex = (isTga ? tgaLoader! : texLoader).load(
      url,
      (loaded) => {
        if (signal?.aborted) {
          resolveReady();
          return;
        }
        loaded.flipY = false;
        loaded.wrapS = RepeatWrapping;
        loaded.wrapT = RepeatWrapping;
        loaded.colorSpace = SRGBColorSpace;
        loaded.minFilter = LinearMipmapLinearFilter;
        loaded.magFilter = LinearFilter;
        loaded.needsUpdate = true;
        const list = (loaded.userData.onReadyList as Array<(t: Texture) => void>) ?? [];
        for (const cb of list) cb(loaded);
        loaded.userData.onReadyList = [];
        resolveReady();
        onAsyncTextureReady?.();
      },
      undefined,
      () => {
        resolveReady();
      },
    );
    tex.flipY = false;
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    tex.colorSpace = SRGBColorSpace;
    tex.userData.onReadyList = callbacks;
    loadedTextures.set(url, tex);
    return tex;
  };

  const animeUniforms: SharedAnime2DUniforms = {
    uNightShadow: { value: new Vector3(0.46, 0.54, 0.68) },
    uNightLit: { value: new Vector3(0.72, 0.78, 0.87) },
    uFaceTint: { value: new Vector3(0.76, 0.79, 0.86) },
    uRimColor: { value: new Vector3(0.42, 0.76, 0.98) },
    uRimStrength: { value: 0.32 },
    uOutlineDim: { value: 0.72 },
  };

  const celMaterials: MeshBasicMaterial[] = [];
  const outlineMaterials: MeshBasicMaterial[] = [];

  for (let i = 0; i < data.metadata.materialCount; i++) {
    const pm = data.materials[i];
    const opacity = clamp01(pm.diffuse[3]);
    const isDoubleSided = (pm.flag & 0x1) === 1 || opacity < 1;

    const isUnlitEyeOrDecal =
      /目|眼|白目|星目|眉|睫|口|舌|齿|表情|颜赤|\+/.test(pm.name) ||
      (pm.toonFlag === 1 && pm.toonIndex === -1);
    const isFlat2DSkin = !isUnlitEyeOrDecal && /颜|脸|肌|皮肤/.test(pm.name);
    const materialKind: 0 | 1 | 2 = isUnlitEyeOrDecal ? 2 : isFlat2DSkin ? 1 : 0;

    const baseColor = new Color().setRGB(
      clamp01(pm.diffuse[0]),
      clamp01(pm.diffuse[1]),
      clamp01(pm.diffuse[2]),
      SRGBColorSpace,
    );

    // Optional MatCap sphere texture (.sph multiply / .spa & mc*.png additive)
    let matcapTex: Texture | null = null;
    let matcapMode: 0 | 1 | 2 = 0;
    if (
      materialKind === 0 &&
      (pm.envFlag === 1 || pm.envFlag === 2) &&
      pm.envTextureIndex >= 0 &&
      pm.envTextureIndex < data.textures.length
    ) {
      matcapMode = pm.envFlag as 1 | 2;
      matcapTex = loadTex(data.textures[pm.envTextureIndex]);
    }

    const celMat = new MeshBasicMaterial({
      name: pm.name,
      color: baseColor,
      opacity,
      transparent: opacity < 1,
      alphaTest: opacity === 0 ? 1 : 0,
      side: isDoubleSided ? DoubleSide : FrontSide,
    });
    configureAnime2DCelMaterial(celMat, animeUniforms, {
      materialKind,
      matcapTex,
      matcapMode,
    });

    // Crisp 2D Ink Outline Material (BackSide)
    const edgeFlagOn = (pm.flag & 0x10) !== 0 && pm.edgeSize > 0.01 && opacity >= 0.98 && !isUnlitEyeOrDecal;
    const ec = pm.edgeColor ?? [0, 0, 0, 1];
    const hasNonBlackEdge = ec[0] + ec[1] + ec[2] > 0.05;
    const edgeCol = new Color().setRGB(
      clamp01(ec[0]),
      clamp01(ec[1]),
      clamp01(ec[2]),
      SRGBColorSpace,
    );
    // ~1.5px crisp 2D pen line scaled subtly by authored PMX edgeSize
    const outlineWidth = 0.0018 * Math.min(1.2, Math.max(0.55, pm.edgeSize / 0.55));

    const outlineMat = new MeshBasicMaterial({
      name: `${pm.name}_outline`,
      color: new Color(0xffffff),
      side: BackSide,
      visible: edgeFlagOn,
    });
    if (edgeFlagOn) {
      configureAnime2DOutlineMaterial(outlineMat, animeUniforms, {
        thickness: outlineWidth,
        edgeColor: edgeCol,
        useCustomEdgeColor: hasNonBlackEdge ? 0.65 : 0.0,
      });
    }

    if (pm.textureIndex >= 0 && pm.textureIndex < data.textures.length) {
      const group = geometry.groups[i];
      loadTex(data.textures[pm.textureIndex], (readyTex) => {
        celMat.map = readyTex;
        if (outlineMat.visible) {
          outlineMat.map = readyTex;
        }

        if (!celMat.transparent && group && readyTex.image) {
          const usesAlpha = groupUsesAlphaCutout(
            readyTex.image as HTMLImageElement,
            uvAttr,
            indices,
            group.start,
            group.count,
          );
          if (usesAlpha) {
            celMat.transparent = true;
            celMat.alphaTest = 0.02;
            celMat.side = DoubleSide;
            // Disable outline on cutout decal/halo overlays so transparent cards never get ink boxes!
            outlineMat.visible = false;
          }
        }
        celMat.needsUpdate = true;
        outlineMat.needsUpdate = true;
      });
    }

    celMaterials.push(celMat);
    outlineMaterials.push(outlineMat);
  }

  await Promise.race([
    Promise.allSettled(texPromises),
    new Promise<void>((res) => setTimeout(res, 6000)),
  ]);
  if (signal?.aborted) {
    geometry.dispose();
    for (const m of celMaterials) m.dispose();
    for (const m of outlineMaterials) m.dispose();
    for (const t of loadedTextures.values()) t.dispose();
    throw new DOMException('Aborted', 'AbortError');
  }

  const group = new Group();
  const mesh = new SkinnedMesh(geometry, celMaterials);
  mesh.frustumCulled = false;

  for (let i = 0; i < bCount; i++) {
    const pIdx = parents[i];
    if (pIdx !== -1) {
      bones[pIdx].add(bones[i]);
    } else {
      mesh.add(bones[i]);
    }
  }
  mesh.updateMatrixWorld(true);
  const skeleton = new Skeleton(bones);
  mesh.bind(skeleton);

  // Shared-geometry & shared-skeleton 2D Ink Outline SkinnedMesh (zero extra buffer VRAM!)
  const outlineMesh = new SkinnedMesh(geometry, outlineMaterials);
  outlineMesh.frustumCulled = false;
  outlineMesh.bind(skeleton, mesh.bindMatrix);

  group.add(mesh);
  group.add(outlineMesh);

  // 5. Dynamic Hair / Twin-tails / Hat Ribbons Attached to Head/Neck
  const headIdx = data.bones.findIndex((b) => b.name === '頭');
  const neckIdx = data.bones.findIndex((b) => b.name === '首');
  const dynamicBoneIndices = new Set<number>();
  for (const rb of data.rigidBodies ?? []) {
    if (rb.type > 0 && rb.boneIndex >= 0 && rb.boneIndex < bCount) {
      dynamicBoneIndices.add(rb.boneIndex);
    }
  }

  const isDescendantOfHeadOrNeck = (idx: number): { ok: boolean; depth: number } => {
    let cur = parents[idx];
    let dynDepth = 1;
    let guard = 0;
    while (cur !== -1 && guard++ < 64) {
      if (dynamicBoneIndices.has(cur)) dynDepth++;
      if (cur === headIdx || cur === neckIdx) {
        return { ok: true, depth: dynDepth };
      }
      cur = parents[cur];
    }
    return { ok: false, depth: 0 };
  };

  const hairBones: DynamicHairBone[] = [];
  const ahogeBones: DynamicHairBone[] = [];
  for (const bi of dynamicBoneIndices) {
    const check = isDescendantOfHeadOrNeck(bi);
    if (!check.ok || check.depth > 4) continue;
    const bone = bones[bi];
    const entry: DynamicHairBone = {
      bone,
      restQuat: bone.quaternion.clone(),
      chainDepth: check.depth,
      phase: (bi * 1.6180339) % (Math.PI * 2),
    };
    // Ahoge / 呆毛 (Furina uses "DM_*" chain sitting above the crown)
    if (/^DM_|呆毛|アホ毛|ahoge/i.test(bone.name)) {
      ahogeBones.push(entry);
    } else {
      hairBones.push(entry);
    }
  }
  // Ahoge chains are often kinematic (no rigid body) — collect them by name too
  for (let bi = 0; bi < bCount; bi++) {
    const bone = bones[bi];
    if (/^DM_|呆毛|アホ毛|ahoge/i.test(bone.name) && !ahogeBones.some((a) => a.bone === bone)) {
      ahogeBones.push({
        bone,
        restQuat: bone.quaternion.clone(),
        chainDepth: 1 + (ahogeBones.length % 4),
        phase: (bi * 1.6180339) % (Math.PI * 2),
      });
    }
  }

  const hatBone = bonesByName.get('帽') ?? null;

  const headPosY = headIdx >= 0 ? data.bones[headIdx].position[1] : bboxMaxY * 0.82;
  const neckPosY = neckIdx >= 0 ? data.bones[neckIdx].position[1] : headPosY - 1.0;
  const crownY = Math.min(bboxMaxY, headPosY + 4.6);

  return {
    group,
    mesh,
    outlineMesh,
    animeUniforms,
    bonesByName,
    morphs: morphChannels,
    hairBones,
    ahogeBones,
    hatBone,
    metrics: {
      headY: headPosY,
      neckY: neckPosY,
      crownY,
      bboxMaxY,
    },
    dispose: () => {
      geometry.dispose();
      for (const m of celMaterials) m.dispose();
      for (const m of outlineMaterials) m.dispose();
      for (const t of loadedTextures.values()) t.dispose();
    },
  };
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 1;
  return Math.min(1, Math.max(0, v));
}
