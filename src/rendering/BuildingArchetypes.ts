import type { Building } from '../world/types'
import type { BuildingMaterial } from './BuildingMaterials'

export interface FacadeStyle {
  wall: BuildingMaterial
  frame: BuildingMaterial
  podium: BuildingMaterial
  glass: [BuildingMaterial, BuildingMaterial, BuildingMaterial]
  rhythm: number
  glazed: boolean
  finDepth?: number
  compactWindows?: boolean
}

const archetypes = {
  curtainWallOffice: {
    wall: 'curtainSpandrel', frame: 'aluminum', podium: 'stoneSpandrel',
    glass: ['glassGreen', 'glassBlue', 'glassPale'], rhythm: 2.57, glazed: true,
  },
  stoneCladOffice: {
    wall: 'limestone', frame: 'stoneSpandrel', podium: 'araGranite',
    glass: ['glassGrey', 'glassShadow', 'glassGreen'], rhythm: 3.02, glazed: false,
  },
  commercialComplex: {
    wall: 'curtainSpandrel', frame: 'aluminum', podium: 'stoneSpandrel',
    glass: ['glassBlue', 'glassGreen', 'glassPale'], rhythm: 2.86, glazed: true,
  },
  lowRiseRetail: {
    wall: 'brick', frame: 'tileAccent', podium: 'warmConcrete',
    glass: ['glassShadow', 'glassGrey', 'glassGreen'], rhythm: 2.18, glazed: false,
  },
  curvedFacade: {
    wall: 'gtFin', frame: 'gtFin', podium: 'araGranite',
    glass: ['gtGlass', 'glassBlue', 'glassShadow'], rhythm: 1.37, glazed: true, finDepth: 0.52,
  },
  metalPanelStructure: {
    wall: 'rainscreen', frame: 'rainscreenDark', podium: 'serviceWall',
    glass: ['glassGrey', 'glassPale', 'glassBlue'], rhythm: 1.76, glazed: false, compactWindows: true,
  },
} satisfies Record<string, FacadeStyle>

export type BuildingArchetype = keyof typeof archetypes

export function classifyBuilding(building: Building, seed: number): BuildingArchetype {
  switch (building.name) {
    case 'GT타워': return 'curvedFacade'
    case '삼성전자 서초사옥':
    case '대각빌딩':
    case '이즈타워': return 'curtainWallOffice'
    case '메리츠타워':
    case '통영빌딩':
    case '강남센터빌딩': return 'stoneCladOffice'
    case '아라타워':
    case '미진프라자':
    case '한결빌딩':
    case '모람센터': return 'commercialComplex'
    case '모델하우스': return 'lowRiseRetail'
  }
  if (building.height < 24 || building.levels <= 5) return 'lowRiseRetail'
  if (building.height > 83) return seed % 5 < 3 ? 'curtainWallOffice' : 'stoneCladOffice'
  return ([
    'metalPanelStructure', 'stoneCladOffice', 'commercialComplex', 'curtainWallOffice', 'stoneCladOffice',
  ] as const)[seed % 5]
}

export function archetypeStyle(kind: BuildingArchetype): FacadeStyle {
  return archetypes[kind]
}
