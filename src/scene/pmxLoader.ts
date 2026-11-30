import { Parser, type ParsedPmx } from 'mmd-parser';
import {
  Bone,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshToonMaterial,
  NearestFilter,
  Quaternion,
  RepeatWrapping,
  RGBAFormat,
  Skeleton,
  SkinnedMesh,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Uint16BufferAttribute,
  Uint32BufferAttribute,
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
  gentleEye: number[];
  smileMouth: number[];
}

export interface LoadedPmxCharacter {
  mesh: SkinnedMesh;
  bonesByName: Map<string, Bone>;
  morphs: CharacterMorphChannels;
  hairBones: DynamicHairBone[];
  metrics: {
    headY: number;
    neckY: number;
    crownY: number;
    bboxMaxY: number;
  };
  dispose: () => void;
}

let sharedParser: Parser | null = null;
let sharedGradientMap: DataTexture | null = null;

function getParser(): Parser {
  if (!sharedParser) {
    sharedParser = new Parser();
  }
  return sharedParser;
}

/** Soft 4-band HoYoverse anime cel-shading ramp so room shadows stay warm & readable. */
function getAnimeToonRamp(): DataTexture {
  if (sharedGradientMap) return sharedGradientMap;
  const data = new Uint8Array([
    162, 168, 184, 255,
    194, 198, 210, 255,
    230, 232, 238, 255,
    255, 255, 255, 255,
  ]);
  const tex = new DataTexture(data, 4, 1, RGBAFormat);
  tex.minFilter = NearestFilter;
  tex.magFilter = NearestFilter;
  tex.colorSpace = SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedGradientMap = tex;
  return tex;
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
  { bucket: 'happyEye', regex: /^(にこり)$/i, panel: 2 }, // Only if in Eye panel (2), not Brow (1)!
  { bucket: 'gentleEye', regex: /^(なごみ|なごみ1)$/i },
  { bucket: 'smileMouth', regex: /^(口角上げ|にやり|にやり２|ω)$/i },
];

/**
 * Checks whether triangles in a material group sample semi-transparent/cutout texels
 * (e.g. Furina's `spa_h.png` hair halo overlay or Firefly's `表情.png` expression sheet).
 */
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
    // Downsample large 2K/4K textures to max 512x512 for ultra-fast <1ms alpha inspection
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

  // Sample up to 240 triangles evenly across the group for O(1) speed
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

  // 1. Build Vertex Buffers & Metrics
  const positions = new Float32Array(vCount * 3);
  const normals = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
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

  // 2. Build Compact Relative Morph Targets (ONLY expression morphs we animate -> 16x less VRAM!)
  const morphChannels: CharacterMorphChannels = {
    blink: [],
    happyEye: [],
    gentleEye: [],
    smileMouth: [],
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
        // Keep at most 1 primary morph per bucket so weights don't double-stack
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
  // Break any accidental cycles in PMX bone parents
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

  // 4. Build HoYoverse Room-Lit Anime Materials + Texture Cache
  const texLoader = new TextureLoader();
  texLoader.setCrossOrigin('anonymous');
  let tgaLoader: TGALoader | null = null;
  const loadedTextures = new Map<string, Texture>();
  const gradientMap = getAnimeToonRamp();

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

  const materials: MeshToonMaterial[] = [];
  for (let i = 0; i < data.metadata.materialCount; i++) {
    const pm = data.materials[i];
    const opacity = clamp01(pm.diffuse[3]);
    const isDoubleSided = (pm.flag & 0x1) === 1 || opacity < 1;
    const isEyeOrGem = /目|眼|神之眼|星目|光/.test(pm.name);
    const isSkinOrFace = /颜|脸|肌|皮肤|眉|口|齿/.test(pm.name);

    const color = new Color().setRGB(
      clamp01(pm.diffuse[0] * 0.92 + 0.08),
      clamp01(pm.diffuse[1] * 0.92 + 0.08),
      clamp01(pm.diffuse[2] * 0.92 + 0.08),
      SRGBColorSpace,
    );

    const mat = new MeshToonMaterial({
      name: pm.name,
      color,
      opacity,
      transparent: opacity < 1,
      alphaTest: opacity === 0 ? 1 : 0,
      side: isDoubleSided ? DoubleSide : FrontSide,
      gradientMap,
    });

    if (pm.textureIndex >= 0 && pm.textureIndex < data.textures.length) {
      const group = geometry.groups[i];
      loadTex(data.textures[pm.textureIndex], (readyTex) => {
        mat.map = readyTex;
        if (isEyeOrGem) {
          mat.emissive = new Color(0xffffff);
          mat.emissiveMap = readyTex;
          mat.emissiveIntensity = 0.28;
        } else if (isSkinOrFace) {
          mat.emissive = new Color(0xffe8dc);
          mat.emissiveMap = readyTex;
          mat.emissiveIntensity = 0.08;
        } else {
          mat.emissive = new Color(0xd8e6f2);
          mat.emissiveMap = readyTex;
          mat.emissiveIntensity = 0.06;
        }

        if (!mat.transparent && group && readyTex.image) {
          const usesAlpha = groupUsesAlphaCutout(
            readyTex.image as HTMLImageElement,
            uvAttr,
            indices,
            group.start,
            group.count,
          );
          if (usesAlpha) {
            mat.transparent = true;
            mat.alphaTest = 0.02;
            mat.side = DoubleSide;
          }
        }
        mat.needsUpdate = true;
      });
    }

    materials.push(mat);
  }

  // Wait up to 6s for initial diffuse textures so no character mounts with a black outfit
  await Promise.race([
    Promise.allSettled(texPromises),
    new Promise<void>((res) => setTimeout(res, 6000)),
  ]);
  if (signal?.aborted) {
    geometry.dispose();
    for (const m of materials) m.dispose();
    for (const t of loadedTextures.values()) t.dispose();
    throw new DOMException('Aborted', 'AbortError');
  }

  const mesh = new SkinnedMesh(geometry, materials);
  mesh.frustumCulled = false; // Foreground skinned pose shifts vertices away from bind origin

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

  // 5. Identify Dynamic Hair / Ribbon / Hat / Ear Physics Bones Attached to Head/Neck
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
  for (const bi of dynamicBoneIndices) {
    const check = isDescendantOfHeadOrNeck(bi);
    if (!check.ok || check.depth > 4) continue; // Top 4 links per strand give silky sway with minimal CPU
    const bone = bones[bi];
    hairBones.push({
      bone,
      restQuat: bone.quaternion.clone(),
      chainDepth: check.depth,
      phase: (bi * 1.6180339) % (Math.PI * 2),
    });
  }

  const headPosY = headIdx >= 0 ? data.bones[headIdx].position[1] : bboxMaxY * 0.82;
  const neckPosY = neckIdx >= 0 ? data.bones[neckIdx].position[1] : headPosY - 1.0;
  const crownY = Math.min(bboxMaxY, headPosY + 3.6);

  return {
    mesh,
    bonesByName,
    morphs: morphChannels,
    hairBones,
    metrics: {
      headY: headPosY,
      neckY: neckPosY,
      crownY,
      bboxMaxY,
    },
    dispose: () => {
      geometry.dispose();
      for (const m of materials) m.dispose();
      for (const t of loadedTextures.values()) t.dispose();
    },
  };
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 1;
  return Math.min(1, Math.max(0, v));
}
