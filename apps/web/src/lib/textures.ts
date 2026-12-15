import * as THREE from "three";

/** Procedural, tileable, greyscale patterns. They multiply the shape colour, so shapes can be recoloured. */
const noise = (x: number, y: number) => {
  const value = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return value - Math.floor(value);
};
const TAU = Math.PI * 2;
const stones = Array.from({ length: 18 }, (_, i) => [noise(i, 1), noise(i, 2), 0.7 + 0.3 * noise(i, 3)]);

function stone(u: number, v: number) {
  let first = 9;
  let second = 9;
  let shade = 1;
  for (const [x, y, tone] of stones) {
    const d = Math.hypot(Math.min(Math.abs(u - x), 1 - Math.abs(u - x)), Math.min(Math.abs(v - y), 1 - Math.abs(v - y)));
    if (d < first) [second, first, shade] = [first, d, tone];
    else if (d < second) second = d;
  }
  return second - first < 0.025 ? 0.4 : shade;
}

export const TEXTURES = {
  paint: { name: "Paint", color: "#4a90d9", shade: (u: number, v: number) => 0.86 + 0.08 * Math.sin(TAU * (9 * v + 0.15 * Math.sin(TAU * 2 * u))) + 0.06 * noise(Math.floor(u * 16), Math.floor(v * 96)) },
  wood: { name: "Wood", color: "#b5793c", shade: (u: number, v: number) => 0.62 + 0.38 * Math.abs(Math.sin(Math.PI * (7 * u + 0.5 * Math.sin(TAU * v) + 0.2 * Math.sin(TAU * 3 * v)))) },
  brick: {
    name: "Brick",
    color: "#c4533a",
    shade: (u: number, v: number) => {
      const row = Math.floor(v * 4);
      const column = (u * 2 + (row % 2) * 0.5) % 2;
      return (v * 4) % 1 < 0.1 || column % 1 < 0.05 ? 1.9 : 0.8 + 0.2 * noise(row, Math.floor(column));
    },
  },
  stone: { name: "Stone", color: "#a7a9ac", shade: stone },
  bark: { name: "Bark", color: "#7a5233", shade: (u: number, v: number) => 0.4 + 0.6 * Math.abs(Math.sin(Math.PI * (6 * u + 0.35 * Math.sin(TAU * 3 * v) + 0.3 * noise(Math.floor(u * 24), Math.floor(v * 12))))) },
  water: { name: "Water", color: "#35a7e0", shade: (u: number, v: number) => 0.8 + 0.5 * Math.max(0, Math.sin(TAU * (3 * v + 0.25 * Math.sin(TAU * 2 * u)))) ** 6 },
} as const;

export type TextureId = keyof typeof TEXTURES;

const canvases = new Map<TextureId, HTMLCanvasElement>();

export function textureCanvas(id: TextureId) {
  let canvas = canvases.get(id);
  if (!canvas) {
    const size = 128;
    canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d")!;
    const image = context.createImageData(size, size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const grey = Math.min(255, Math.round(TEXTURES[id].shade(x / size, y / size) * 220));
        image.data.set([grey, grey, grey, 255], (y * size + x) * 4);
      }
    }
    context.putImageData(image, 0, 0);
    canvases.set(id, canvas);
  }
  return canvas;
}

type CachedTextureEntry = { texture: THREE.Texture; users: number };
const textureCache = new Map<string, CachedTextureEntry>();
export const TEXTURE_READY_EVENT = "sketchforge-texture-ready";
export type TextureTiling = "repeat" | "mirror";

function wrapping(tiling: TextureTiling) {
  return tiling === "mirror" ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
}

function createPictureTexture(dataUrl: string, tiling: TextureTiling) {
  const image = new Image();
  const texture = new THREE.Texture(image);
  texture.wrapS = texture.wrapT = wrapping(tiling);
  texture.colorSpace = THREE.SRGBColorSpace;
  image.onload = () => {
    texture.needsUpdate = true;
    window.dispatchEvent(new Event(TEXTURE_READY_EVENT));
  };
  image.src = dataUrl;
  return texture;
}

function createPatternTexture(id: TextureId, tiling: TextureTiling) {
  const texture = new THREE.CanvasTexture(textureCanvas(id));
  texture.wrapS = texture.wrapT = wrapping(tiling);
  return texture;
}

function retainTextureForMaterial(material: THREE.Material, key: string, create: () => THREE.Texture) {
  let entry = textureCache.get(key);
  if (!entry) {
    entry = { texture: create(), users: 0 };
    textureCache.set(key, entry);
  }
  entry.users += 1;
  material.userData.sketchForgeTextureCacheKey = key;
  return entry.texture;
}

/** Releases the image/GPU texture retained by a material when that material is discarded. */
export function releaseAppliedTexture(material: THREE.Material) {
  const key = material.userData.sketchForgeTextureCacheKey as string | undefined;
  if (!key) return;
  delete material.userData.sketchForgeTextureCacheKey;
  delete material.userData.sketchForgeCustomTexture;
  const entry = textureCache.get(key);
  if (!entry) return;
  entry.users = Math.max(0, entry.users - 1);
  if (entry.users > 0) return;
  textureCache.delete(key);
  const image = entry.texture.image;
  if (typeof HTMLImageElement !== "undefined" && image instanceof HTMLImageElement) {
    image.onload = null;
    image.onerror = null;
    image.src = "";
  }
  entry.texture.dispose();
}

/** Checks a picture chosen by the user and shrinks it to 256 x 256. */
export async function readTextureFile(file: File): Promise<string> {
  if (!["image/png", "image/jpeg"].includes(file.type)) throw new Error("Only PNG or JPG pictures.");
  if (file.size > 1024 * 1024) throw new Error("The file must be smaller than 1 MB.");
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width !== bitmap.height || bitmap.width < 64 || bitmap.width > 1024) {
      throw new Error(`The picture must be square, 64-1024 px. Yours is ${bitmap.width} x ${bitmap.height}.`);
    }
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The browser could not prepare the texture image.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 256, 256);
    context.drawImage(bitmap, 0, 0, 256, 256);
    return canvas.toDataURL("image/png");
  } finally {
    bitmap.close();
  }
}

/** Projects the pattern from three sides, so it works on meshes without UV coordinates. */
export function applyTexture(
  material: THREE.MeshStandardMaterial,
  options: { id: TextureId | "custom"; image?: string; size?: number; angle?: number; offsetX?: number; offsetY?: number; tiling?: TextureTiling; faces?: readonly string[] },
) {
  const { id, image, size = 20, angle = 0, offsetX = 0, offsetY = 0 } = options;
  // A material can only own one retained texture at a time.
  releaseAppliedTexture(material);
  delete material.userData.sketchForgeCustomTexture;
  // Built-in patterns join up at their edges; pictures are mirrored unless the user says theirs does.
  const tiling = options.tiling ?? (id === "custom" ? "mirror" : "repeat");
  if (id === "custom" && !image) return;
  const textureKey = id === "custom" ? `custom|${tiling}|${image}` : `pattern|${id}|${tiling}`;
  const patternMap = retainTextureForMaterial(material, textureKey, () =>
    id === "custom" ? createPictureTexture(image!, tiling) : createPatternTexture(id, tiling));
  material.userData.sketchForgeCustomTexture = id === "custom";
  const radians = (angle * Math.PI) / 180;
  const uniforms = {
    patternMap: { value: patternMap },
    patternFacesPos: { value: new THREE.Vector3(...(["right", "top", "front"] as const).map((face) => (!options.faces || options.faces.includes(face) ? 1 : 0)) as [number, number, number]) },
    patternFacesNeg: { value: new THREE.Vector3(...(["left", "bottom", "back"] as const).map((face) => (!options.faces || options.faces.includes(face) ? 1 : 0)) as [number, number, number]) },
    patternShift: { value: new THREE.Vector2(offsetX, offsetY) },
    patternSize: { value: size },
    patternTurn: { value: new THREE.Vector2(Math.cos(radians), Math.sin(radians)) },
    patternGain: { value: id === "custom" ? 1 : 1.15 },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPatternPosition;\nvarying vec3 vPatternNormal;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPatternPosition = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));\nvPatternNormal = normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
uniform sampler2D patternMap;
uniform float patternSize;
uniform vec2 patternShift;
uniform vec3 patternFacesPos;
uniform vec3 patternFacesNeg;
uniform vec2 patternTurn;
uniform float patternGain;
varying vec3 vPatternPosition;
varying vec3 vPatternNormal;
vec3 patternAt(vec2 millimetres) {
  vec2 p = (millimetres + patternShift) / patternSize;
  return texture2D(patternMap, mat2(patternTurn.x, patternTurn.y, -patternTurn.y, patternTurn.x) * p).rgb;
}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
vec3 sides = pow(abs(normalize(vPatternNormal)), vec3(4.0));
sides /= sides.x + sides.y + sides.z;
vec3 p = vPatternPosition;
vec3 painted = (patternAt(p.zy) * sides.x + patternAt(p.xz) * sides.y + patternAt(p.xy) * sides.z) * patternGain;
vec3 direction = normalize(vPatternNormal);
vec3 wPos = pow(max(direction, 0.0), vec3(6.0));
vec3 wNeg = pow(max(-direction, 0.0), vec3(6.0));
float onSelectedSide = (dot(wPos, patternFacesPos) + dot(wNeg, patternFacesNeg)) / (wPos.x + wPos.y + wPos.z + wNeg.x + wNeg.y + wNeg.z + 0.00001);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * painted, onSelectedSide);`);
  };
  material.customProgramCacheKey = () => "sketchforge-pattern";
}
