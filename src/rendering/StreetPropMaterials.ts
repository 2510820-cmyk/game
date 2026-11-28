import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import type { Scene } from '@babylonjs/core/scene'

export function seededRandom(seed: number) {
  let state = seed | 0
  return () => {
    state = state + 0x6d2b79f5 | 0
    let value = Math.imul(state ^ state >>> 15, state | 1)
    value ^= value + Math.imul(value ^ value >>> 7, value | 61)
    return ((value ^ value >>> 14) >>> 0) / 4294967296
  }
}

function barkTexture(scene: Scene) {
  const size = 128
  const random = seededRandom(12345)
  const texture = new DynamicTexture('bark-ridges', size, scene, true)
  const context = texture.getContext() as CanvasRenderingContext2D
  const data = context.createImageData(size, size)
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const grain = (Math.cos(x / 5 + Math.cos(z / 30)) + 1) * 7
      const flecks = Math.cos((x + Math.cos(z / 10) * 2) * 1.4) * 17
      const grey = 100 + grain + flecks + (random() - .5) * 24
      const pixel = (z * size + x) * 4
      data.data.set([grey + 8, grey - 2, grey - 10, 255], pixel)
    }
  }
  context.putImageData(data, 0, 0)
  texture.update()
  return texture
}

function leafTexture(scene: Scene) {
  const size = 256
  const random = seededRandom(17245182)
  const texture = new DynamicTexture('ginkgo-leaf-cluster', size, scene, true)
  const context = texture.getContext() as CanvasRenderingContext2D
  for (let i = 0; i < 260; i++) {
    const radius = Math.sqrt(random()) * 109
    const angle = random() * Math.PI * 2
    const x = size / 2 + Math.cos(angle) * radius
    const y = size / 2 + Math.sin(angle) * radius
    const width = 4 + random() * 5
    const height = width * (1 + random() * .6)
    const light = 28 + random() * 28
    context.save()
    context.translate(x, y)
    context.rotate(random() * 6.283)
    context.fillStyle = `hsl(${49 + random() * 35} 43% ${light}%)`
    context.beginPath()
    context.moveTo(0, height * .75)
    context.bezierCurveTo(-width * .38, height * .2, -width, 0, -width, -height * .52)
    context.bezierCurveTo(-width * .4, -height, width * .38, -height, width, -height * .52)
    context.bezierCurveTo(width, 0, width * .36, height * .2, 0, height * .75)
    context.fill()
    context.strokeStyle = 'rgba(218, 208, 140, .27)'
    context.lineWidth = .65
    context.beginPath()
    context.moveTo(0, height * .76)
    context.lineTo(0, -height * .51)
    context.stroke()
    context.restore()
  }
  texture.hasAlpha = true
  texture.update()
  return texture
}

function numberTexture(scene: Scene) {
  const texture = new DynamicTexture('metro-exit-numbers', { width: 1024, height: 64 }, scene, true)
  const context = texture.getContext() as CanvasRenderingContext2D
  context.fillStyle = '#f5b943'
  context.fillRect(0, 0, 1024, 64)
  context.fillStyle = '#222622'
  context.textAlign = 'center'
  context.font = 'bold 50px Arial, sans-serif'
  for (let number = 1; number <= 16; number++) {
    context.fillText(String(number), number * 64 - 32, 50, 58)
  }
  texture.update()
  return texture
}

function graniteTextures(scene: Scene) {
  const size = 128
  const random = seededRandom(92851)
  const albedo = new DynamicTexture('planter-stone-minerals', size, scene, true)
  const normal = new DynamicTexture('planter-stone-pores', size, scene, true)
  const albedoContext = albedo.getContext() as CanvasRenderingContext2D
  const normalContext = normal.getContext() as CanvasRenderingContext2D
  const grains = albedoContext.createImageData(size, size)
  const relief = normalContext.createImageData(size, size)
  const surface = Float32Array.from({ length: size * size }, () => random())
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const index = z * size + x
      const hue = surface[index]
      const mineral = hue > .94 ? 34 : hue < .065 ? -46 : (hue - .5) * 30
      const stone = 179 + mineral + 13 * Math.sin((x + .8 * z) * Math.PI / 16)
      grains.data.set([stone + 5, stone + 4, stone, 255], index * 4)
      const across = surface[z * size + (x + 1) % size] - hue
      const down = surface[(z + 1) % size * size + x] - hue
      relief.data.set([127 + across * 40, 127 + down * 40, 248, 255], index * 4)
    }
  }
  albedoContext.putImageData(grains, 0, 0)
  normalContext.putImageData(relief, 0, 0)
  albedo.update()
  normal.gammaSpace = false
  normal.level = .62
  normal.update()
  return { albedo, normal }
}

function createStreetPropMaterials(scene: Scene) {
  function pbr(name: string, color: string, roughness = .72, metallic = 0) {
    const material = new PBRMaterial('street-' + name, scene)
    material.albedoColor = Color3.FromHexString(color).toLinearSpace()
    material.metallic = metallic
    material.roughness = roughness
    return material
  }

  const bark = pbr('bark', '#e9e4d5', .89)
  bark.albedoTexture = barkTexture(scene)

  const leaves = pbr('leaves', '#e8e7d2', .83)
  leaves.albedoTexture = leafTexture(scene)
  leaves.useAlphaFromAlbedoTexture = true
  leaves.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST
  leaves.alphaCutOff = .38
  leaves.backFaceCulling = false
  leaves.twoSidedLighting = true
  leaves.emissiveColor = new Color3(.033, .037, .014)

  const glazing = pbr('metro-glazing', '#83aaa6', .15, .15)
  glazing.alpha = .43
  glazing.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND

  const canopyGlass = pbr('subway-vault-glass', '#98bac3', .21, .06)
  canopyGlass.alpha = .26
  canopyGlass.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND
  canopyGlass.backFaceCulling = false

  const sign = pbr('street-name-sign', '#ffffff', .65)
  sign.albedoTexture = new Texture(import.meta.env.BASE_URL + 'assets/textures/storefront-signs.png', scene)
  sign.emissiveTexture = sign.albedoTexture
  sign.emissiveColor = new Color3(.8, .8, .8)
  sign.emissiveIntensity = .35

  const exitNumber = pbr('metro-exit-number', '#ffffff', .64)
  exitNumber.albedoTexture = numberTexture(scene)

  const lens = pbr('lamp-diffuser', '#e8e6d8', .42)
  lens.emissiveColor = new Color3(.27, .24, .16)

  const red = pbr('red-light', '#cf3336', .32)
  red.emissiveColor = new Color3(.75, .014, .009)
  const green = pbr('green-light', '#2bae65', .35)
  green.emissiveColor = new Color3(.017, .45, .13)
  const darkRed = pbr('inactive-red-light', '#52272d', .55)
  const darkGreen = pbr('inactive-green-light', '#173d34', .53)

  const planterStone = pbr('flamed-planter-stone', '#d8d6ca', .87)
  const { albedo: minerals, normal: pores } = graniteTextures(scene)
  planterStone.albedoTexture = minerals
  planterStone.bumpTexture = pores

  const grass = pbr('planter-sedge', '#879354', .93)
  grass.backFaceCulling = false
  grass.twoSidedLighting = true

  return {
    bark, leaves, glazing, canopyGlass, sign, exitNumber, lens, red, green, darkRed, darkGreen, planterStone, grass,
    pole: pbr('painted-galvanized-steel', '#6a7779', .57, .52),
    lightSteel: pbr('brushed-metal', '#a6b0ae', .43, .68),
    iron: pbr('blackened-metal', '#333e3f', .73, .41),
    amber: pbr('safety-yellow', '#d6a132', .61),
    lamp: pbr('lamp-housing', '#454e54', .44, .4),
    amberLens: pbr('inactive-amber-light', '#614b2c', .55),
    granite: pbr('metro-granite', '#737775', .7),
    step: pbr('worn-metro-stone', '#a3a5a1', .84),
    stairwell: pbr('metro-stairwell', '#283230', .96),
    roof: pbr('metro-canopy', '#4c666a', .42, .52),
    vaultSteel: pbr('subway-vault-blue-steel', '#42687c', .48, .46),
    ivory: pbr('transit-satin-ivory', '#d9deda', .66, .16),
    frame: pbr('sign-frame', '#173e35', .5, .12),
    kioskBody: pbr('kiosk-enamel', '#254840', .5, .19),
    dirt: pbr('tree-bed', '#6a5750', .98),
    wood: pbr('oiled-bench-slats', '#987555', .77),
    timetable: pbr('timetable-paper', '#d4dcd7', .81),
    timetableInk: pbr('timetable-blue', '#2c6280', .78),
  }
}

const sceneMaterials = new WeakMap<Scene, ReturnType<typeof createStreetPropMaterials>>()

export function getStreetPropMaterials(scene: Scene) {
  const current = sceneMaterials.get(scene)
  if (current) return current
  const materials = createStreetPropMaterials(scene)
  sceneMaterials.set(scene, materials)
  return materials
}
