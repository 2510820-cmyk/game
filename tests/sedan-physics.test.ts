import { RoadSound } from "../src/audio/RoadSound";
import { readFile } from "node:fs/promises";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { expect, it } from "vitest";
import { PHYSICS_STEP, PhysicsWorld } from "../src/physics/PhysicsWorld";
import { SedanPhysics, type SedanControls } from "../src/vehicles/SedanPhysics";

const parking: SedanControls = { brake: true, throttle: 0, steering: 0 };
const forward: SedanControls = { brake: false, throttle: 1, steering: 0 };
const reverse: SedanControls = { brake: false, throttle: -1, steering: 0 };

async function withSedan(
  run: (sedan: SedanPhysics, world: PhysicsWorld, advance: (time: number, controls: SedanControls, dt?: number) => void) => void,
) {
  const engine = new NullEngine(), scene = new Scene(engine);
  const binary = await readFile(new URL("./HavokPhysics.wasm", import.meta.resolve("@babylonjs/havok")));
  const world = await PhysicsWorld.create(scene, () => HavokPhysics({ wasmBinary: Uint8Array.from(binary).buffer }));
  const ground = world.box("test road", new Vector3(0, -0.5, 0), new Vector3(220, 1, 220));
  const sedan = new SedanPhysics(world, Vector3.Zero(), 0);

  function advance(time: number, controls: SedanControls, dt = PHYSICS_STEP) {
    sedan.setControls(controls);
    for (let frame = 0; frame < Math.round(time / dt); frame++) {
      world.advance(dt, sedan.beforeStep, sedan.afterStep);
    }
  }

  try {
    run(sedan, world, advance);
    sedan.dispose();
    expect(world.engine.getBodies()).toEqual([ground.body]);
  } finally {
    sedan.dispose();
    world.dispose();
    scene.dispose();
    engine.dispose();
  }
}

it("uses sprung tires, automatic shifts and service braking with actual Havok", async () => {
  await withSedan((sedan, _, advance) => {
    advance(1, parking);
    expect(sedan.groundedWheels).toBe(4);
    expect(sedan.root.position.y).toBeCloseTo(0, 1);
    for (const wheel of sedan.wheels) {
      expect(wheel.compression).toBeGreaterThan(0.08);
      expect(wheel.compression).toBeLessThan(0.15);
    }

    advance(4, forward);
    expect(sedan.gear).toBe("D");
    expect(sedan.gearNumber).toBeGreaterThan(1);
    expect(sedan.telemetry.gear).toBe("D"+sedan.gearNumber);
    expect(sedan.telemetry.kmh).toBe(Math.round(sedan.horizontalSpeed*3.6));
    expect(sedan.telemetry.rpm).toBe(sedan.rpm);
    expect(sedan.telemetry.load).toBeGreaterThan(.1);
    expect(sedan.rpm).toBeGreaterThan(2500);
    expect(sedan.speed).toBeGreaterThan(11);
    expect(sedan.root.position.z).toBeGreaterThan(20);

    advance(0.8, { ...forward, throttle: 0.45, steering: 0.9 });
    expect(sedan.root.position.x).toBeGreaterThan(1);
    expect(sedan.root.rotationQuaternion!.toEulerAngles().y).toBeGreaterThan(0.2);
    expect(sedan.wheels[1].steering).toBeGreaterThan(sedan.wheels[0].steering);
    expect(sedan.wheels[2].steering).toBe(0);
    expect(Math.abs(sedan.wheels[0].rotation)).toBeGreaterThan(0.01);

    advance(2.8, parking);
    expect(sedan.horizontalSpeed).toBeLessThan(0.3);
    expect(sedan.braking).toBe(true);
    advance(1.7, reverse);
    expect(sedan.speed).toBeLessThan(-2.5);
    expect(sedan.gear).toBe("R");
    expect(sedan.telemetry.kmh).toBeGreaterThan(0);
    expect(sedan.telemetry.forwardSpeed).toBeLessThan(0);
  });
});

it("brakes prior to direction reversal and hits static Havok bodies", async () => {
  await withSedan((sedan, world, advance) => {
    advance(1.4, forward);
    const initial = sedan.speed;
    expect(initial).toBeGreaterThan(3);
    advance(0.15, reverse);
    expect(sedan.speed).toBeGreaterThan(0.5);
    expect(sedan.speed).toBeLessThan(initial);
    expect(sedan.braking).toBe(true);
    advance(2.4, reverse);
    expect(sedan.speed).toBeLessThan(-2);

    const face = new Vector3(0, 1.2, 10);
    const wall = world.box("test concrete barrier", face, new Vector3(6, 2.4, 0.3));
    advance(4.6, forward);
    expect(sedan.root.position.z).toBeGreaterThan(6.9);
    expect(sedan.root.position.z).toBeLessThan(8);
    expect(sedan.horizontalSpeed).toBeLessThan(0.5);
    expect(sedan.telemetry.impactSerial).toBeGreaterThan(0);
    const contact = sedan.telemetry.impactSerial;
    expect(sedan.telemetry.impactImpulse).toBeGreaterThan(160);
    advance(2, forward);
    expect(sedan.telemetry.impactSerial).toBe(contact);
    wall.dispose();
  });
});

it("advances the same physical distance at different rendering frame rates", async () => {
  const outcomes: number[][] = [];
  for (const dt of [0.01, 0.04]) {
    await withSedan((sedan, _, advance) => {
      advance(2, forward, dt);
      outcomes.push([sedan.root.position.z, sedan.speed]);
    });
  }
  expect(outcomes[0][0]).toBeGreaterThan(6);
  expect(outcomes[0][0]).toBeCloseTo(outcomes[1][0], 3);
  expect(outcomes[0][1]).toBeCloseTo(outcomes[1][1], 3);
});

it("drives normal and grip-limited brake audio from measured Havok deceleration", async () => {
  const runs = [];
  for (const pedal of [.25, 1]) {
    const peaks = { deceleration: 0, saturation: 0, brake: 0, scrub: 0 };
    await withSedan((sedan, _, advance) => {
      advance(1, parking);
      advance(3, forward);
      const road = new RoadSound();
      for (let step = 0; step < 60; step++) {
        advance(PHYSICS_STEP, { throttle: 0, steering: 0, brake: pedal });
        const t = sedan.telemetry;
        road.update(t, "asphalt");
        peaks.deceleration = Math.max(peaks.deceleration, t.deceleration);
        peaks.saturation = Math.max(peaks.saturation, t.brakeSaturation);
        peaks.brake = Math.max(peaks.brake, road.brake);
        peaks.scrub = Math.max(peaks.scrub, road.scrub);
      }
    });
    runs.push(peaks);
  }
  const [service, hard] = runs;
  expect(service.brake).toBeGreaterThan(0);
  expect(service.scrub).toBe(0);
  expect(hard.deceleration).toBeGreaterThan(service.deceleration);
  expect(hard.brake).toBeGreaterThan(service.brake);
  expect(hard.saturation).toBeGreaterThan(.4);
  expect(hard.scrub).toBeGreaterThan(.3);
});

it('keeps a surveyed sedan fixed while the district physics clock runs, then restores momentum',async()=>{
  await withSedan((sedan,world,advance)=>{
    advance(1,parking);advance(2,forward)
    const p=sedan.root.position.clone(), speed=sedan.speed
    expect(speed).toBeGreaterThan(3)
    sedan.holdForSurvey(true)
    for(let i=0;i<180;i++)world.advance(PHYSICS_STEP)
    sedan.afterStep()
    expect(Vector3.Distance(sedan.root.position,p)).toBeLessThan(.01)
    sedan.holdForSurvey(false)
    advance(.15,forward)
    expect(sedan.speed).toBeGreaterThan(speed*.85)
    expect(Vector3.Distance(sedan.root.position,p)).toBeGreaterThan(.3)
  })
})
