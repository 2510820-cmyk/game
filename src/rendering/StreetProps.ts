import { IntersectionSignal } from './IntersectionSignal'
import { registerStreetLamp } from './NightLights'
import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'
import type { Entrance } from '../world/types'
import { StreetPropBatch, type TextureRegion } from './StreetPropBatch'
import { getGangnamWayfinding, region, type WayfindingKey } from './GangnamWayfinding'
import { getStreetPropMaterials, seededRandom } from './StreetPropMaterials'

const sidewalk = .15
const fullTurn = Math.PI * 2

function frame(x: number, z: number, angle: number) {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return (u: number, y: number, v: number) => new Vector3(x + u * cos + v * sin, y + sidewalk, z - u * sin + v * cos)
}

function signRegion(tile: number): TextureRegion {
  const pad = .006
  return [tile % 4 / 4 + pad, (7 - Math.floor(tile / 4)) / 8 + pad, .25 - 2 * pad, .125 - 2 * pad]
}

export class StreetProps {
  private readonly batch = new StreetPropBatch()
  private readonly mat: ReturnType<typeof getStreetPropMaterials>

  constructor(
    private readonly scene: Scene,
    private readonly parent: TransformNode,
    private readonly shadows?: ShadowGenerator,
  ) {
    this.mat = getStreetPropMaterials(scene)
  }

  tree(x: number, z: number, seed: number) {
    const random = seededRandom(seed)
    const angle = random() * fullTurn
    const local = frame(x, z, angle)
    const mat = this.mat
    const geometry = this.batch
    const scale = .78 + random() * .38
    const treeHeight = 7.1 * scale
    const trunk = treeHeight * .52

    geometry.addBox(mat.dirt, local(0, .006, 0), new Vector3(1.3, .018, 1.3), angle)
    for (let i = -3; i <= 3; i++) {
      geometry.addBox(mat.iron, local(i * .177, .024, 0), new Vector3(.013, .025, 1.24), angle)
      geometry.addBox(mat.iron, local(0, .025, i * .177), new Vector3(1.24, .025, .013), angle)
    }

    geometry.addPipe(mat.bark, local(0, .01, 0), local(.14, trunk * .71, -.11), .41 * scale, true)
    geometry.addPipe(mat.bark, local(.14, trunk * .70, -.11), local(.25, trunk, .07), .30 * scale, true)
    geometry.addPipe(mat.bark, local(.25, trunk - .04, .07), local(.34, treeHeight * .91, -.25), .20 * scale, true)

    const amber = random() < .52
    const fringe = [
      [.32, treeHeight * .89, -.22],
    ]
    for (let branch = 0; branch < 7; branch++) {
      const azimuth = branch * 2.4 + random() * .38
      const radius = (1.42 + random() * .95) * scale
      const endX = Math.sin(azimuth) * radius
      const endZ = Math.cos(azimuth) * radius
      const crownY = treeHeight * (.68 + random() * .22)
      const elbow = [endX * .58, crownY - .74 * scale, endZ * .63]
      geometry.addPipe(mat.bark, local(.16, trunk * (.67 + branch * .045), 0),
        local(elbow[0], elbow[1], elbow[2]), .19 * scale, true)
      geometry.addPipe(mat.bark, local(elbow[0], elbow[1], elbow[2]),
        local(endX, crownY, endZ), .105 * scale, true)
      geometry.addPipe(mat.bark, local(elbow[0], elbow[1], elbow[2]),
        local(endX * .69 - endZ * .25, crownY + .27, endZ * .73 + endX * .25), .08 * scale, true)
      fringe.push([endX, crownY, endZ])
    }

    for (const [tipX, tipY, tipZ] of fringe) {
      for (let i = 0; i < 15; i++) {
        const a = random() * fullTurn
        const r = Math.sqrt(random()) * .79 * scale
        const tint = .85 + random() * .29
        const spread = (.83 + random() * .89) * scale
        const position = local(tipX + Math.cos(a) * r, tipY + (random() - .43) * 1.53 * scale, tipZ + Math.sin(a) * r)
        geometry.addPlate(mat.leaves, position, 1.57 * spread, 1.3 * spread,
          random() * fullTurn, (random() - .5) * Math.PI, (random() - .5) * Math.PI,
          amber ? [tint, tint * .83, tint * .50] : [tint * .85, tint, tint * .72])
      }
    }
  }

  supportTree(x: number, z: number, angle: number) {
    const local = frame(x, z, angle)
    // Three timber braces sit entirely within the planting bed.
    for (let i = 0; i < 3; i++) {
      const theta = i * fullTurn / 3
      const u = Math.cos(theta), v = Math.sin(theta)
      this.batch.addPipe(this.mat.wood, local(.7*u,.22,.7*v), local(.13*u,1.67,.13*v), .085)
    }
    this.batch.addPipe(this.mat.iron, local(0,1.53,0), local(0,1.62,0), .36)
  }

  lamp(x: number, z: number, angle: number, double = false) {
    const local = frame(x, z, angle)
    const mat = this.mat
    const geometry = this.batch
    const height = double ? 8.65 : 6.65
    geometry.addPipe(mat.iron, local(0, 0, 0), local(0, .56, 0), .31)
    geometry.addPipe(mat.pole, local(0, .48, 0), local(0, height, 0), .233, true)
    geometry.addBox(mat.lightSteel, local(0, .66, -.109), new Vector3(.11, .25, .018), angle)
    const sides = double ? [-1, 1] : [1]
    for (const side of sides) {
      geometry.addPipe(mat.pole, local(0, height - .67, 0), local(side * .68, height + .01, 0), .105)
      geometry.addPipe(mat.pole, local(side * .68, height + .01, 0), local(side * 1.46, height + .135, 0), .088)
      geometry.addBox(mat.lamp, local(side * 1.52, height + .14, 0), new Vector3(.67, .14, .37), angle)
      registerStreetLamp(this.scene, this.parent, local(side * 1.57, height + .04, 0))
      geometry.addBox(mat.lens, local(side * 1.57, height + .058, 0), new Vector3(.51, .029, .295), angle)
    }
  }

  signal(x: number, z: number, angle: number, direction: WayfindingKey) {
    const local = frame(x, z, angle)
    const mat = this.mat
    const geometry = this.batch
    const axis = direction==='east' || direction==='west' ? 'east' : 'north'
    const signal = IntersectionSignal.for(this.scene)
    const red = signal.lens(this.scene,axis,false), green = signal.lens(this.scene,axis,true)
    const crossing = axis === 'east' ? 'north' : 'east'
    geometry.addPipe(mat.iron, local(0, 0, 0), local(0, .25, 0), .45)
    geometry.addPipe(mat.pole, local(0, .15, 0), local(0, 6.62, 0), .28)
    geometry.addPipe(mat.pole, local(0, 6.4, 0), local(5.91, 6.4, 0), .132)
    geometry.addPipe(mat.pole, local(0, 5.25, 0), local(1.26, 6.40, 0), .104)
    geometry.addBox(mat.iron, local(.04, 1.09, -.17), new Vector3(.35, .55, .19), angle)
    geometry.addBox(mat.amber, local(0, .61, -.17), new Vector3(.302, .095, .041), angle)
    geometry.addBox(mat.iron, local(4.58, 6.061, -.03), new Vector3(1.86, .51, .39), angle)
    geometry.addPipe(mat.pole, local(3.89, 6.35, 0), local(3.89, 6.20, 0), .072)
    geometry.addPipe(mat.pole, local(5.24, 6.35, 0), local(5.24, 6.20, 0), .072)
    const lenses = [red, mat.amberLens, mat.darkGreen, green]
    for (let i = 0; i < lenses.length; i++) {
      const lensX = 3.91 + i * .445
      geometry.addPipe(mat.iron, local(lensX, 6.061, -.208), local(lensX, 6.061, -.282), .40)
      geometry.addPipe(lenses[i], local(lensX, 6.061, -.278), local(lensX, 6.061, -.303), .280)
      geometry.addBox(mat.iron, local(lensX, 6.24, -.34), new Vector3(.38, .071, .25), angle)
    }

    // Small pedestrian signal and the companion street-name panel.
    geometry.addBox(mat.iron, local(.23, 2.67, -.08), new Vector3(.32, .66, .31), angle)
    geometry.addPipe(signal.lens(this.scene,crossing,true), local(.23, 2.53, -.21), local(.23, 2.53, -.25), .16)
    geometry.addPipe(signal.lens(this.scene,crossing,false), local(.23, 2.80, -.21), local(.23, 2.80, -.25), .16)
    const wayfinding = getGangnamWayfinding(this.scene)
    geometry.addBox(mat.frame, local(1.56, 5.88, -.05), new Vector3(2.12, 1.08, .09), angle)
    geometry.addPlate(wayfinding, local(1.56, 5.88, -.098), 2.08, 1.04, angle, 0, 0, undefined, region(direction))
  }

  /** Cantilever facing approaching traffic. Dimensions leave 5.2 m of clearance. */
  approachSign(x: number, z: number, yaw: number) {
    const local = frame(x, z, yaw)
    const steel = this.mat.lightSteel
    const pipe = (x1: number, y1: number, x2: number, y2: number, diameter: number) =>
      this.batch.addPipe(steel, local(x1, y1, 0), local(x2, y2, 0), diameter)
    this.batch.addBox(this.mat.granite, local(0, .18, 0), new Vector3(.74, .36, .74), yaw)
    pipe(0, .28, 0, 7.55, .28)
    for (const height of [6.85, 7.45]) pipe(0, height, -8.5, height, .14)
    for (let i = 0; i < 8; i++) pipe(-i, 6.85, -i - 1, 7.45, .075)
    const sign = getGangnamWayfinding(this.scene)
    for (const [offset, direction] of [[-2.7, 'north'], [-6.55, 'east']] as const) {
      this.batch.addBox(this.mat.frame, local(offset, 6.38, -.12), new Vector3(3.72, 1.89, .13), yaw)
      this.batch.addPlate(sign, local(offset, 6.38, -.192), 3.65, 1.82, yaw, 0, 0, undefined, region(direction))
    }
  }

  busPrioritySign(x: number, z: number, angle: number) {
    const local = frame(x, z, angle)
    const mat = this.mat
    const geometry = this.batch
    geometry.addPipe(mat.pole, local(0, 0, 0), local(0, 3.49, 0), .12)
    geometry.addBox(mat.timetableInk, local(0, 3.17, -.03), new Vector3(1.22, .63, .068), angle)
    geometry.addPlate(getGangnamWayfinding(this.scene), local(0, 3.17, -.069), 1.19, .595,
      angle, 0, 0, undefined, region('bus'))
  }

  medianRail(x: number, z: number, angle: number, length: number) {
    const local = frame(x, z, angle)
    const mat = this.mat
    const geometry = this.batch
    for (const height of [.35, .73]) {
      geometry.addPipe(mat.iron, local(-length / 2, height, 0), local(length / 2, height, 0), .043)
    }
    for (const along of [-length / 2, 0, length / 2]) {
      geometry.addPipe(mat.iron, local(along, 0, 0), local(along, .78, 0), .080)
      if (along !== 0) {
        geometry.addBox(mat.amber, local(along, .695, 0), new Vector3(.102, .11, .115), angle)
      }
    }
  }

  bollard(x: number, z: number) {
    const local = frame(x, z, 0)
    this.batch.addPipe(this.mat.iron, local(0, 0, 0), local(0, .88, 0), .145)
    this.batch.addPipe(this.mat.amber, local(0, .69, 0), local(0, .757, 0), .154)
    this.batch.addPipe(this.mat.lightSteel, local(0, 0, 0), local(0, .064, 0), .225)
  }

  plazaPlanter(x: number, z: number, angle: number, length = 4) {
    const local = frame(x, z, angle)
    const mat = this.mat
    const geometry = this.batch
    const depth = 1.48
    const box = (material: typeof mat.granite, u: number, y: number, v: number, w: number, h: number, d: number) =>
      geometry.addBox(material, local(u, y, v), new Vector3(w, h, d), angle)
    box(mat.iron, 0, .042, 0, length - .13, .084, depth - .13)
    box(mat.dirt, 0, .204, 0, length - .08, .285, depth - .08)

    // A recessed toe, individually jointed facing stones and cap rails frame the planting.
    const slabs = Math.ceil(length / 1.05)
    const slabWidth = length / slabs
    for (const side of [-1, 1]) {
      for (let slab = 0; slab < slabs; slab++) {
        const u = (slab + .5) * slabWidth - length / 2
        box(mat.planterStone, u, .204, side * (depth / 2 - .063), slabWidth - .011, .318, .124)
        box(mat.planterStone, u, .39, side * (depth / 2 - .079), slabWidth - .007, .053, .17)
      }
      box(mat.planterStone, side * (length / 2 - .073), .203, 0, .144, .317, depth - .246)
      box(mat.planterStone, side * (length / 2 - .083), .39, 0, .173, .053, depth - .323)
    }

    const random = seededRandom(Math.round(x * 49) ^ Math.round(z * 137))
    const shrubs = Math.ceil(length / .64)
    for (let shrub = 0; shrub < shrubs; shrub++) {
      const u = (shrub + .5) / shrubs * (length - .28) - (length - .28) / 2
      const v = (shrub % 2 ? -.17 : .18) + (random() - .5) * .15
      const crownY = .53 + random() * .19
      geometry.addPipe(mat.bark, local(u, .347, v), local(u + .045, crownY, v), .028, true)
      for (let leaf = 0; leaf < 13; leaf++) {
        const bearing = random() * fullTurn
        const radius = Math.sqrt(random()) * .32
        const position = local(u + Math.cos(bearing) * radius, crownY + (random() - .4) * .38,
          v + Math.sin(bearing) * radius)
        const width = .28 + random() * .27
        const shade = .72 + random() * .27
        geometry.addPlate(mat.leaves, position, width, width * .79,
          bearing, (random() - .5) * Math.PI, (random() - .5) * Math.PI,
          [shade * .79, shade, shade * .54])
      }
    }

    for (const u of [-length * .36, length * .05, length * .34]) {
      const v = u > 0 ? .32 : -.27
      for (let blade = 0; blade < 10; blade++) {
        const azimuth = blade * 2.4 + random() * .39
        const driftX = Math.cos(azimuth) * (.12 + random() * .19)
        const driftZ = Math.sin(azimuth) * (.12 + random() * .19)
        const height = .39 + random() * .41
        const baseX = u + driftX * .23
        const baseZ = v + driftZ * .23
        const midX = u + driftX * .52
        const midZ = v + driftZ * .52
        const bladeWidth = .016 + random() * .012
        const wx = -Math.sin(azimuth) * bladeWidth
        const wz = Math.cos(azimuth) * bladeWidth
        const midLeft = local(midX - wx * .68, .347 + height * .62, midZ - wz * .68)
        const midRight = local(midX + wx * .68, .347 + height * .62, midZ + wz * .68)
        geometry.addQuad(mat.grass, [
          local(baseX - wx, .347, baseZ - wz), local(baseX + wx, .347, baseZ + wz),
          midRight, midLeft,
        ])
        geometry.addQuad(mat.grass, [
          midLeft, midRight,
          local(u + driftX + wx * .15, .347 + height, v + driftZ + wz * .15),
          local(u + driftX - wx * .15, .347 + height, v + driftZ - wz * .15),
        ])
      }
    }
  }

  wayfindingKiosk(x: number, z: number, angle: number) {
    const local = frame(x, z, angle)
    const mat = this.mat
    const geometry = this.batch
    const sign = getGangnamWayfinding(this.scene)
    const box = (material: typeof mat.granite, u: number, y: number, v: number, w: number, h: number, d: number) =>
      geometry.addBox(material, local(u, y, v), new Vector3(w, h, d), angle)
    box(mat.planterStone, 0, .049, 0, 1.18, .088, .40)
    box(mat.iron, 0, .138, 0, 1.04, .093, .285)
    box(mat.kioskBody, 0, 1.24, 0, 1.035, 2.11, .227)
    box(mat.lightSteel, 0, 2.32, 0, 1.133, .055, .254)
    for (const edge of [-1, 1]) {
      box(mat.lightSteel, edge * .537, 1.25, 0, .043, 2.09, .244)
    }
    for (const side of [-1, 1]) {
      const facing = angle + (side < 0 ? 0 : Math.PI)
      box(mat.iron, 0, 1.35, side * .116, .993, 1.74, .018)
      box(mat.lightSteel, 0, .558, side * .127, .752, .018, .01)
      box(mat.lens, 0, 2.224, side * .128, .894, .022, .022)
      geometry.addPlate(sign, local(0, 1.948, side * .131), .976, .488, facing, 0, 0, undefined, region('station'))
      geometry.addPlate(sign, local(0, 1.44, side * .131), .929, .4645, facing, 0, 0, undefined,
        region(side < 0 ? 'east' : 'west'))
      geometry.addPlate(sign, local(0, .935, side * .131), .929, .4645, facing, 0, 0, undefined,
        region(side < 0 ? 'north' : 'south'))
      for (const screwX of [-.43, .43]) {
        geometry.addPipe(mat.lightSteel, local(screwX, .555, side * .126), local(screwX, .555, side * .137), .026)
      }
    }
  }

  planterBench(x: number, z: number, angle: number) {
    const local = frame(x, z, angle)
    const mat = this.mat
    const box = (material: typeof mat.granite, u: number, y: number, v: number, w: number, h: number, d: number) =>
      this.batch.addBox(material, local(u, y, v), new Vector3(w, h, d), angle)

    box(mat.granite, 0, .24, .25, 2.62, .48, .86)
    box(mat.dirt, 0, .486, .25, 2.43, .02, .66)
    for (const leg of [-1.06, 1.06]) {
      box(mat.iron, leg, .21, -.43, .19, .41, .44)
    }
    for (let slat = 0; slat < 5; slat++) {
      box(mat.wood, 0, .435, -.66 + slat * .093, 2.55, .053, .079)
    }

    const random = seededRandom(291773)
    for (let leaf = 0; leaf < 28; leaf++) {
      const position = local((random() - .5) * 2.42, .53 + random() * .39, .27 + (random() - .5) * .59)
      const spread = .36 + .25 * random()
      this.batch.addPlate(mat.leaves, position, spread, spread * .82,
        random() * fullTurn, random() * Math.PI, random() * Math.PI, [.9, .98, .78])
    }
  }

  busShelter(x: number, z: number, angle: number) {
    const local = frame(x, z, angle)
    const mat = this.mat
    const geometry = this.batch
    const piece = (material: typeof mat.pole, u: number, y: number, v: number, w: number, h: number, d: number) =>
      geometry.addBox(material, local(u, y, v), new Vector3(w, h, d), angle)

    piece(mat.roof, 0, 2.60, 0, 4.76, .12, 1.75)
    piece(mat.iron, 0, 2.53, -.827, 4.78, .137, .064)
    piece(mat.lens, 0, 2.515, -.41, 3.35, .029, .083)
    piece(mat.glazing, .13, 1.46, .676, 4.10, 1.81, .029)
    piece(mat.iron, 0, .48, .683, 4.31, .075, .064)
    for (const u of [-2.18, 2.18]) {
      piece(mat.pole, u, 1.28, .671, .116, 2.56, .113)
      piece(mat.iron, u, .069, .671, .232, .126, .234)
    }
    piece(mat.pole, -2.18, 1.27, -.652, .116, 2.53, .113)
    piece(mat.glazing, -2.18, 1.46, .014, .029, 1.78, 1.28)
    for (const u of [-.85, .96]) {
      piece(mat.iron, u, .244, .339, .096, .488, .42)
    }
    for (let i = 0; i < 4; i++) {
      piece(mat.wood, .06, .474, .14 + i * .096, 2.32, .039, .081)
    }
    for (let i = 0; i < 3; i++) {
      piece(mat.wood, .06, .65 + i * .086, .517, 2.32, .061, .057)
    }

    // Printed stop identification and a route panel are distinct from the glazing.
    piece(mat.frame, -.04, 2.30, .613, 1.60, .43, .046)
    geometry.addPlate(mat.sign, local(-.04, 2.30, .587), 1.55, .392, angle, 0, 0, undefined, signRegion(24))
    piece(mat.iron, 1.66, 1.52, .607, .655, .769, .048)
    piece(mat.timetable, 1.66, 1.52, .579, .575, .687, .013)
    piece(mat.timetableInk, 1.66, 1.80, .570, .575, .125, .012)
    for (let i = 0; i < 6; i++) {
      const y = 1.68 - i * .079
      piece(mat.timetableInk, 1.475, y, .569, .105, .037, .011)
      piece(mat.pole, 1.72, y, .569, .254, .011, .010)
    }
  }

  entrance(entrance: Entrance) {
    const [x, z] = entrance.position
    const angle = entrance.bearing
    const local = frame(x, z, angle)
    const mat = this.mat
    const geometry = this.batch
    const ref = Number(entrance.ref ?? entrance.name.match(/(\d+)번/)?.[1])
    const barrelVault = ref === 8 || ref === 11 || ref === 12
    const canopyFrame = barrelVault ? (ref === 11 ? mat.lightSteel : mat.vaultSteel) : mat.pole
    const slab = (material: typeof mat.granite, u: number, y: number, v: number, w: number, h: number, d: number) =>
      geometry.addBox(material, local(u, y, v), new Vector3(w, h, d), angle)

    slab(mat.stairwell, 0, .035, .81, 2.53, .07, 5.08)
    slab(mat.granite, 0, .44, 3.45, 3.23, .88, .32)
    for (let i = 0; i < 8; i++) {
      const rise = .52 - Math.max(0, i - 1) * .068
      slab(mat.step, 0, rise * .5, -.964 + i * .32, 2.48, rise, .319)
      slab(mat.iron, 0, rise + .006, -.803 + i * .32, 2.46, .011, .033)
    }
    for (let i = 0; i < 3; i++) {
      const rise = .19 + i * .115
      slab(mat.step, 0, rise * .5, -1.91 + i * .315, 2.83, rise, .313)
    }

    for (const s of [-1, 1]) {
      slab(mat.granite, s * 1.42, .44, .80, .274, .88, 5.48)
      slab(mat.lightSteel, s * 1.42, .9, .80, .317, .063, 5.5)
      slab(mat.glazing, s * 1.43, 1.73, 1.20, .025, 1.59, 4.67)
      geometry.addPipe(mat.lightSteel, local(s * 1.20, 1.02, -1.90), local(s * 1.20, 1.36, -.92), .052)
      geometry.addPipe(mat.lightSteel, local(s * 1.20, 1.36, -.92), local(s * 1.20, .99, 2.79), .052)
      for (const v of [-1.59, -.06, 1.56, 3.39]) {
        slab(canopyFrame, s * 1.43, 1.72, v, .09, 1.78, .109)
      }
      slab(canopyFrame, s * 1.46, 2.61, 1.01, .111, .103, 5.23)
    }

    if (barrelVault) {
      const roofPoint = (panel: number, v: number) => {
        const path = panel / 8 * Math.PI
        return local(-1.56 * Math.cos(path), 2.62 + .67 * Math.sin(path), v)
      }
      const front = -1.76
      const back = 3.62
      for (let panel = 0; panel < 8; panel++) {
        geometry.addQuad(mat.canopyGlass, [roofPoint(panel, front), roofPoint(panel + 1, front),
          roofPoint(panel + 1, back), roofPoint(panel, back)])
        geometry.addPipe(canopyFrame, roofPoint(panel, front), roofPoint(panel, back), .045)
        for (const v of [front, -.47, .88, 2.23, back]) {
          geometry.addPipe(canopyFrame, roofPoint(panel, v), roofPoint(panel + 1, v), .083)
        }
      }
      geometry.addPipe(canopyFrame, roofPoint(8, front), roofPoint(8, back), .065)
      this.stationMarker(x, z, angle, ref)
    } else {
      slab(mat.roof, 0, 2.77, .94, 3.20, .11, 5.32)
      slab(mat.lightSteel, 0, 2.72, -1.716, 3.23, .118, .074)
    }
    slab(mat.lens, 0, 2.704, -.02, 1.72, .035, .092)
    slab(mat.lens, 0, 2.704, 2.07, 1.72, .035, .092)

    slab(mat.pole, -1.42, 2.94, -1.57, .09, .38, .07)
    slab(mat.frame, -1.42, 3.21, -1.57, .81, .31, .10)
    geometry.addPlate(mat.sign, local(-1.42, 3.21, -1.622), .78, .285, angle, 0, 0, undefined, signRegion(24))
    geometry.addPlate(mat.sign, local(-1.42, 3.21, -1.518), .78, .285, angle + Math.PI, 0, 0, undefined, signRegion(24))

    slab(mat.frame, 0, 2.448, -1.668, 2.84, .42, .09)
    geometry.addPlate(mat.sign, local(.23, 2.45, -1.717), 1.20, .39, angle, 0, 0, undefined, signRegion(24))
    if (Number.isInteger(ref) && ref > 0 && ref <= 16) {
      geometry.addPlate(mat.exitNumber, local(-.72, 2.45, -1.719), .366, .366,
        angle, 0, 0, undefined, [(ref - 1) / 16 + .001, .016, 1 / 16 - .002, .968])
    }
  }

  private stationMarker(x: number, z: number, angle: number, exit: number) {
    const local = frame(x, z, angle)
    const mat = this.mat
    const geometry = this.batch
    const wayfinding = getGangnamWayfinding(this.scene)
    const u = 1.90
    const v = -2.12
    geometry.addBox(mat.granite, local(u, .075, v), new Vector3(.60, .15, .35), angle)
    geometry.addBox(mat.lightSteel, local(u, 1.27, v), new Vector3(.44, 2.54, .19), angle)
    geometry.addBox(mat.frame, local(u, 2.37, v), new Vector3(.78, .76, .22), angle)
    for (const side of [-1, 1]) {
      const facing = side === -1 ? angle : angle + Math.PI
      geometry.addPlate(wayfinding, local(u, 2.51, v + side * .114), .752, .376, facing, 0, 0, undefined, region('station'))
      geometry.addPlate(mat.exitNumber, local(u, 2.17, v + side * .115), .24, .24, facing, 0, 0, undefined,
        [(exit - 1) / 16 + .001, .016, 1 / 16 - .002, .968])
    }
  }

  finish() {
    this.batch.finish(this.scene, this.parent, this.shadows,
      this.mat.granite, this.mat.planterStone, this.mat.kioskBody)
  }
}
