import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { touringSedan, vehicleDefinition } from "../src/vehicles/VehicleDefinition";

interface Gltf {
  nodes: {name: string; children?: number[]; mesh?: number}[];
  materials: {name: string; extensions?: Record<string, unknown>}[];
  meshes: {primitives: {attributes: Record<string, number>; material: number; indices: number}[]}[];
  accessors: {count: number}[];
  images: {bufferView: number}[];
}

test("both touring models preserve the physical rig, PBR slots and wheel atlas within their budgets", () => {
  for (const tier of ["high", "mobile"] as const) {
    const data = readFileSync("public/" + touringSedan.models[tier].exterior);
    expect(data.toString("ascii", 0, 4)).toBe("glTF");
    const gltf: Gltf = JSON.parse(data.toString("utf8", 20, 20 + data.readUInt32LE(12)));
    for (const wheel of ["fl", "fr", "rl", "rr"]) {
      const pivot = gltf.nodes.find(node => node.name === "steer_" + wheel);
      const roll = gltf.nodes.findIndex(node => node.name === "roll_" + wheel);
      expect(pivot?.children).toContain(roll);
      expect(gltf.nodes[roll].children?.some(i => gltf.nodes[i].mesh !== undefined)).toBe(true);
    }
    expect(gltf.nodes.some(node => node.name === "driver_steer")).toBe(true);
    for (const gauge of touringSedan.instruments ?? []) {
      const dial = gltf.nodes.find(node => node.name === gauge.node);
      expect(dial?.children?.some(i => gltf.nodes[i].mesh !== undefined)).toBe(true);
    }
    expect(gltf.materials.some(m => m.name === "Backlit instrument print")).toBe(true);
    const paint = gltf.materials.findIndex(m => m.name === touringSedan.finish.slot);
    expect(gltf.materials[paint].extensions).toHaveProperty("KHR_materials_clearcoat");
    const surfaces = gltf.meshes.flatMap(m => m.primitives);
    expect(surfaces.find(p => p.material === paint)?.attributes).toHaveProperty("TEXCOORD_0");
    expect(gltf.materials.map(m => m.name)).toContain("Instrument markings");
    expect(gltf.images.some(image => image.bufferView !== undefined)).toBe(true);
    const triangles = surfaces.reduce((n, p) => n + gltf.accessors[p.indices].count / 3, 0);
    expect(triangles).toBeLessThan(tier === "mobile" ? 62_000 : 370_000);
    expect(data.length).toBeLessThan(tier === "mobile" ? 4_300_000 : 14_000_000);
  }
});

test("old bookmarks and unknown vehicle keys select the same driveable rig", () => {
  for (const key of [null, "retired", touringSedan.id]) expect(vehicleDefinition(key)).toBe(touringSedan);
});

test("signal traffic keeps the touring silhouette and optics within the previous background geometry budget", () => {
  const data = readFileSync("public/assets/models/traffic-touring.glb");
  const gltf: Gltf = JSON.parse(data.toString("utf8", 20, 20 + data.readUInt32LE(12)));
  const parts = gltf.meshes.flatMap(mesh => mesh.primitives);
  expect(parts.map(part => gltf.materials[part.material].name)).toEqual(expect.arrayContaining([
    "Touring enamel", "Amber optics", "Ruby optics", "Clear laminated glazing", "Wheel and tire atlas",
  ]));
  const triangles = parts.reduce((total, part) => total + gltf.accessors[part.indices].count / 3, 0);
  expect(triangles).toBeLessThanOrEqual(6476);
  expect(gltf.nodes.some(node => node.name.startsWith("instrument_"))).toBe(false);
});
