import { Ray } from "@babylonjs/core/Culling/ray";
import { readFileSync } from "node:fs";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Scene } from "@babylonjs/core/scene";
import { expect, test, vi } from "vitest";
import { SedanVisual } from "../src/vehicles/SedanVisual";

vi.mock("@babylonjs/core/Loading/sceneLoader", async (actual) => {
  const loader = await actual<typeof import("@babylonjs/core/Loading/sceneLoader")>();
  return {
    ...loader,
    LoadAssetContainerAsync: (_url: string, scene: Scene) =>
      loader.LoadAssetContainerAsync(new Uint8Array(readFileSync("public/assets/models/driving-sedan.glb")), scene,
        { pluginExtension: ".glb" }),
  };
});

test("the tracked sedan art binds four independent wheels to the physics ground anchor", async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const anchor = new TransformNode("test-car-physics", scene);
    anchor.position.set(20, 0, 40);
    const visual = await SedanVisual.load(scene, anchor);
    const frontLeft = scene.getTransformNodeByName("steer_fl")!;
    const rearRight = scene.getTransformNodeByName("steer_rr")!;
    const frontRoll = scene.getTransformNodeByName("roll_fl")!;
    const rearRoll = scene.getTransformNodeByName("roll_rr")!;
    frontLeft.computeWorldMatrix(true);
    rearRight.computeWorldMatrix(true);

    expect(visual.meshes.some(mesh => mesh.material?.name === "Satin titanium paint")).toBe(true);
    expect(visual.meshes.every(mesh => !mesh.checkCollisions)).toBe(true);
    expect(frontLeft.getAbsolutePosition().x).toBeCloseTo(19.20);
    expect(frontLeft.getAbsolutePosition().z).toBeCloseTo(41.39);
    expect(rearRight.getAbsolutePosition().x).toBeCloseTo(20.80);
    expect(rearRight.getAbsolutePosition().z).toBeCloseTo(38.61);
    expect(frontRoll.getChildMeshes().length).toBeGreaterThan(1);
    const tire = frontRoll.getChildMeshes().find(mesh => mesh.material?.name === "Tire and molded trim")!;
    tire.computeWorldMatrix(true);
    expect(tire.getBoundingInfo().boundingBox.minimumWorld.y).toBeCloseTo(0, 2);

    visual.updateWheels([
      { steering: .29, rotation: 1.2, height: .35 },
      { steering: .22, rotation: 1.3, height: .33 },
      { steering: 0, rotation: 1.4, height: .34 },
      { steering: 0, rotation: 1.45, height: .37 },
    ]);
    frontLeft.computeWorldMatrix(true);
    expect(frontLeft.getDirection(Vector3.Forward()).x).toBeGreaterThan(.2);
    expect(frontLeft.position.y).toBeCloseTo(.35);
    expect(frontRoll.rotation.x).toBeCloseTo(1.2);
    expect(rearRoll.rotation.x).toBeCloseTo(1.45);
    expect(rearRight.rotation.y).toBeCloseTo(0);

    visual.dispose();
    expect(frontLeft.isDisposed()).toBe(true);
    expect(anchor.isDisposed()).toBe(false);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

test("optional wheel dimensions change pivot spacing and resting height", async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const anchor = new TransformNode("test-car-dimensions", scene);
    const visual = await SedanVisual.load(scene, anchor,
      { frontAxleZ: 1.42, rearAxleZ: -1.41, trackHalfWidth: .83, tireRadius: .36 });
    const front = scene.getTransformNodeByName("steer_fl")!;
    const rear = scene.getTransformNodeByName("steer_rl")!;
    expect(front.position.x).toBeCloseTo(.83);
    expect(front.position.z).toBeCloseTo(1.42);
    expect(rear.position.z).toBeCloseTo(-1.41);
    visual.update(.20, .14);
    expect(front.position.y).toBeCloseTo(.36);
    expect(front.rotation.y).toBeCloseTo(-.20);
    visual.dispose();
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

test("the driver's forward view clears the dashboard and the wheel turns around its mounted column", async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const anchor = new TransformNode("car", scene);
    const visual = await SedanVisual.load(scene, anchor);
    for (const mesh of visual.meshes) mesh.computeWorldMatrix(true);
    const eye = new Vector3(-.38, 1.22, -.12);
    const forward = new Ray(eye, Vector3.Forward(), 4);
    const clearPanes = visual.meshes.filter(mesh => mesh.material?.name === "Clear laminated glazing");
    expect(clearPanes.length).toBeGreaterThan(0);
    expect(clearPanes.every(mesh => mesh.material!.alpha < .15)).toBe(true);
    expect(scene.pickWithRay(forward, mesh => clearPanes.includes(mesh))?.hit).toBe(true);
    expect(scene.pickWithRay(forward, mesh => visual.meshes.includes(mesh) && !clearPanes.includes(mesh))?.hit).toBe(false);
    const handwheel = scene.getTransformNodeByName("driver_steer")!;
    const top = new Vector3(0, 0, -.15);
    const upright = Vector3.TransformCoordinates(top, handwheel.computeWorldMatrix(true));
    visual.update(.24, 0);
    const rightTurn = Vector3.TransformCoordinates(top, handwheel.computeWorldMatrix(true));
    expect(rightTurn.x).toBeGreaterThan(upright.x + .05);
    visual.dispose();
    expect(handwheel.isDisposed()).toBe(true);
  } finally { scene.dispose(); engine.dispose(); }
});
