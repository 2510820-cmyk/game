import type { BuildingGeometry, FacadeEdge } from './BuildingGeometry'

/** Tenant fixtures sit between the rear wall and the glazing. Each bay shares
 * the district material batches, including merchandise and illuminated rails. */
export function shopWindow(g: BuildingGeometry, edge: FacadeEdge, bay: number, left: number, right: number, canopy: number) {
  const tenant = (Math.abs(Math.round(edge.start[0] + edge.start[1])) + bay) % 4
  const end = (left + right) / 2 + .34
  const width = end - left
  g.displayRoom(edge,left,end,.32,canopy-.26,.10,.88,[1,3,0,2][tenant])
  if (tenant < 2) {
    const books = tenant === 0
    for (const y of [.63, 1.19, 1.75]) {
      g.box(edge,left,end,y,y+.06,.12,.55,books?'wood':'aluminum')
      const count = Math.max(4,Math.floor(width / (books ? .14 : .24)))
      for (let i=0;i<count;i++) {
        const x = left + .04 + i*(width-.08)/count
        const h = books ? .23 + .035*((i+bay)%5) : .19 + .10*(i%2)
        g.box(edge,x,x+(width-.13)/count*.79,y+.06,y+.06+h,.20,.44,
          (['awningGreen','shopPorcelain','awningRed','araStone','glassBlue'] as const)[(bay+i)%5])
      }
    }
  } else if (tenant === 2) {
    g.box(edge,left,end,.23,.93,.12,.80,'wood')
    g.box(edge,left,end,.93,1.02,.13,.86,'araGranite')
    for (const t of [.21,.49,.77]) {
      const x = left + width*t
      g.box(edge,x-.14,x+.14,1.02,1.23,.31,.59,'shopPorcelain')
      g.box(edge,x-.015,x+.015,2.41,canopy-.15,.52,.55,'trim')
      g.box(edge,x-.15,x+.15,2.34,2.42,.38,.69,'shopWarm')
    }
  } else {
    g.box(edge,left+.07,end-.04,.17,.42,.13,.77,'limestone')
    g.box(edge,left+.16,end-.16,.42,1.07,.22,.57,'wood')
    const x = left + width*.5
    g.box(edge,x-.055,x+.055,1.07,1.74,.38,.52,'aluminum')
    g.box(edge,x-.27,x+.27,1.54,1.83,.33,.57,'plantLeaf')
    g.box(edge,x-.16,x+.13,1.77,1.97,.31,.54,'plantLeaf')
  }
  g.panel(edge,left,end,.36,canopy-.26,.89,'shopGlass')
  return [5,6,1,10][tenant]
}
