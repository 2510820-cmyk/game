import { shopWindow } from './ShopWindow'
import {BuildingGeometry, FacadeEdge} from './BuildingGeometry'

// Retail bays are authored for the wide setbacks on the west approach. Their
// tenant graphics are fictional. Reuse the district's stone, shop and glass atlas.
export function seochoArcade(g:BuildingGeometry, wall:FacadeEdge, height:number, office:boolean, terrace:boolean) {
  const length=wall.length
  const bays=Math.max(2,Math.round(length/4.4))
  const step=length/bays
  const canopy=Math.min(height-.65,3.65)
  g.box(wall,0,length,.02,.17,.012,1.65,'araGranite')
  g.panel(wall,0,length,.17,canopy,.035,'shopInterior')
  for(let i=0;i<bays;i++) {
    const left=i*step+.16, right=(i+1)*step-.16, middle=(left+right)/2
    g.box(wall,left-.16,left+.10,.17,height,.02,1.22,office?'stoneSpandrel':'araGranite')
    g.box(wall,left+.11,right,.18,.34,.05,.79,'araGranite')
    g.panel(wall,left+.15,right,1.52,canopy-.28,.08,i%2?'glassShadow':'glassGrey')
    const sign = shopWindow(g,wall,i,left+.15,right,canopy)
    g.box(wall,middle+.51,middle+.57,.20,canopy-.18,.07,.87,'aluminum')
    g.panel(wall,middle+.59,right-.06,.20,canopy-.18,.64,'glassGreen')
    g.box(wall,right-.24,right-.20,1.05,1.52,.64,.76,'aluminum')
    g.box(wall,left+.1,right,canopy-.23,canopy-.14,.06,.98,'shopWarm')
    // Alternate open cafe bays and recessed glazed entrances. The projecting
    // fabric valance, bracket and rail cast distinct silhouettes down the street.
    if (!office && i % 3 === 1) {
      const fabric = i % 2 ? 'awningGreen' : 'awningRed'
      g.box(wall,left,right,canopy-.31,canopy-.25,.08,1.35,fabric,-.31)
      g.box(wall,left,right,canopy-.75,canopy-.56,1.28,1.36,fabric)
      for (const edge of [left + .12, right - .12])
        g.box(wall,edge,edge+.045,canopy-.63,canopy-.58,.11,1.29,'aluminum',.04)
    }
    // Glazed projecting roof with a two-level folded fascia and exposed joists.
    g.box(wall,i*step,(i+1)*step,canopy,canopy+.10,0,1.80,'trim',-.12)
    g.box(wall,i*step,(i+1)*step,canopy-.20,canopy-.10,1.64,1.83,'aluminum')
    g.box(wall,left+.16,left+.23,canopy-.26,canopy-.11,.75,1.77,'charcoal')
    const signTop=Math.min(canopy+.96,height-.08)
    g.box(wall,left,right,canopy+.10,signTop,.02,.40,i%2?'charcoal':'araGranite')
    g.panel(wall,left+.28,right-.28,canopy+.15,signTop-.04,.415,'sign',false,{sign})
  }
  if (terrace) {
    // A deep two-storey street gallery. The glass returns and railings sit behind
    // the masonry piers so that the recess is visible along the boulevard.
    // A sheltered corner entrance projects into the setback, with visible
    // returns, soffit and a stone stair at walking eye height.
    if (length > 11) {
      const center = length * .5, half = Math.min(4.2,length*.24)
      g.box(wall,center-half,center+half,.17,.29,.20,2.52,'araGranite')
      g.box(wall,center-half+.15,center+half-.15,.28,.42,.20,1.94,'limestone')
      g.box(wall,center-half-.3,center+half+.3,canopy-.32,canopy+.12,.35,2.63,'charcoal')
      g.box(wall,center-half-.33,center+half+.33,canopy+.10,canopy+.18,.35,2.7,'aluminum')
      for (const x of [center-half,center+half-.28]) {
        g.box(wall,x,x+.28,.42,canopy-.30,1.56,1.88,'araGranite')
        g.box(wall,x+.06,x+.22,.46,canopy-.38,1.88,1.92,'wood')
      }
    }
    const floor = height + .22
    const lintel = floor + 6.4
    g.box(wall, 0, length, floor - .22, floor, .08, 1.95, 'limestone')
    g.box(wall, 0, length, lintel, lintel + .48, .08, 2.03, 'limestone')
    for (let i = 0; i < bays; i++) {
      const left = i * step, right = left + step
      g.panel(wall, left, right, floor, lintel, .14, 'glassGreen')
      g.box(wall, left, left + .4, floor, lintel, .15, 1.95, 'limestone')
      g.box(wall, left + .4, right, floor + 1, floor + 1.07, 1.5, 1.57, 'aluminum')
      g.box(wall, left + .4, right, floor, floor + .32, 1.4, 1.66, 'araGranite')
      for (let j = 1; j <= 3; j++) {
        const x = left + step * j / 4
        g.box(wall, x, x + .055, floor + .32, floor + 1, 1.50, 1.56, 'aluminum')
      }
    }
    return
  }
  for(let level=0;level<2;level++){
    const y=height+level*3.4+.32
    g.box(wall,0,length,y,y+.22,0,.72,'stoneSpandrel')
    for(let i=0;i<=bays;i++){
      const x=Math.min(length-.15,i*step)
      g.box(wall,x,x+.14,y+.19,y+3.35,.04,.65,office?'samsungSteel':'araGranite')
    }
  }
}
