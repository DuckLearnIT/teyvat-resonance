declare module 'mmd-parser' {
  export interface PmxVertex {
    position: [number, number, number];
    normal: [number, number, number];
    uv: [number, number];
    skinIndices: number[];
    skinWeights: number[];
    type?: number;
    edgeRatio?: number;
  }

  export interface PmxFace {
    indices: [number, number, number];
  }

  export interface PmxMaterial {
    name: string;
    englishName?: string;
    diffuse: [number, number, number, number];
    specular: [number, number, number];
    shininess: number;
    ambient: [number, number, number];
    flag: number;
    edgeColor: [number, number, number, number];
    edgeSize: number;
    textureIndex: number;
    envTextureIndex: number;
    envFlag: number;
    toonFlag: number;
    toonIndex: number;
    faceCount: number;
  }

  export interface PmxBone {
    name: string;
    englishName?: string;
    position: [number, number, number];
    parentIndex: number;
    transformationClass?: number;
    flag?: number;
  }

  export interface PmxMorphElement {
    index: number;
    position?: [number, number, number];
    ratio?: number;
  }

  export interface PmxMorph {
    name: string;
    englishName?: string;
    panel?: number;
    type: number; // 0=group, 1=vertex, 2=bone, 3..7=uv, 8=material
    elementCount: number;
    elements: PmxMorphElement[];
  }

  export interface PmxRigidBody {
    name: string;
    boneIndex: number;
    type: number; // 0=kinematic/bone, 1=physics, 2=physics+bone
  }

  export interface ParsedPmx {
    metadata: {
      format: 'pmx' | 'pmd';
      modelName?: string;
      vertexCount: number;
      faceCount: number;
      textureCount: number;
      materialCount: number;
      boneCount: number;
      morphCount: number;
      rigidBodyCount: number;
    };
    vertices: PmxVertex[];
    faces: PmxFace[];
    textures: string[];
    materials: PmxMaterial[];
    bones: PmxBone[];
    morphs: PmxMorph[];
    rigidBodies: PmxRigidBody[];
  }

  export class Parser {
    parsePmx(buffer: ArrayBuffer, useRightHandCoordinateSystem?: boolean): ParsedPmx;
  }
}
