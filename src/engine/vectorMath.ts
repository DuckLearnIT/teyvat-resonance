import type { AudioFeatures, FeatureKey } from '../types/music';

export const FEATURE_KEYS: FeatureKey[] = [
  'energy',
  'valence',
  'calmness',
  'epicness',
  'acousticness',
  'melancholy',
  'tempo',
  'vocalPresence',
];

export function clamp01(val: number, lo = 0.02, hi = 0.98): number {
  return Math.max(lo, Math.min(hi, val));
}

export function cloneFeatures(f: AudioFeatures): AudioFeatures {
  return {
    energy: f.energy,
    valence: f.valence,
    calmness: f.calmness,
    epicness: f.epicness,
    acousticness: f.acousticness,
    melancholy: f.melancholy,
    tempo: f.tempo,
    vocalPresence: f.vocalPresence,
  };
}

export function createNeutralFeatures(fill = 0.5): AudioFeatures {
  return {
    energy: fill,
    valence: fill,
    calmness: fill,
    epicness: fill,
    acousticness: fill,
    melancholy: fill,
    tempo: fill,
    vocalPresence: fill,
  };
}

export function cosineSimilarity(a: AudioFeatures, b: AudioFeatures): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const k of FEATURE_KEYS) {
    dot += a[k] * b[k];
    normA += a[k] * a[k];
    normB += b[k] * b[k];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function rbfSimilarity(a: AudioFeatures, b: AudioFeatures, sigma = 0.55): number {
  let distSq = 0;
  for (const k of FEATURE_KEYS) {
    const d = a[k] - b[k];
    distSq += d * d;
  }
  return Math.exp(-distSq / (2 * sigma * sigma));
}

export function blendFeatures(
  a: AudioFeatures,
  b: AudioFeatures,
  weightB: number
): AudioFeatures {
  const wA = 1 - weightB;
  const out = createNeutralFeatures();
  for (const k of FEATURE_KEYS) {
    out[k] = clamp01(a[k] * wA + b[k] * weightB);
  }
  return out;
}
