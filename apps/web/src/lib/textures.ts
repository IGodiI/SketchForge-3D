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
const textures = new Map<TextureId, THREE.CanvasTexture>();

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

/** Projects the pattern from three sides, so it works on meshes without UV coordinates. */
export function applyTexture(material: THREE.MeshStandardMaterial, id: TextureId) {
  let texture = textures.get(id);
  if (!texture) {
    texture = new THREE.CanvasTexture(textureCanvas(id));
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    textures.set(id, texture);
  }
  const map = { value: texture };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.patternMap = map;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPatternPosition;\nvarying vec3 vPatternNormal;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPatternPosition = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));\nvPatternNormal = normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D patternMap;\nvarying vec3 vPatternPosition;\nvarying vec3 vPatternNormal;")
      .replace("#include <color_fragment>", `#include <color_fragment>
vec3 sides = pow(abs(normalize(vPatternNormal)), vec3(4.0));
sides /= sides.x + sides.y + sides.z;
vec3 p = vPatternPosition / 20.0;
diffuseColor.rgb *= (texture2D(patternMap, p.zy).r * sides.x + texture2D(patternMap, p.xz).r * sides.y + texture2D(patternMap, p.xy).r * sides.z) * 1.15;`);
  };
  material.customProgramCacheKey = () => "sketchforge-pattern";
}
