import { BuildingGeometry, FacadeEdge } from './BuildingGeometry'

/** Street-facing plinth of the Samsung office complex. The survey supplies
 * the footprint; this lobby section is an architectural interpretation. */
export function seochoPortico(g: BuildingGeometry, wall: FacadeEdge, podium: number) {
  const bays = Math.max(2, Math.round(wall.length / 5.8))
  const width = wall.length / bays
  const entrance = Math.floor(bays / 2)
  for (let i = 0; i < bays; i++) {
    const left = i * width, right = left + width
    const door = i === entrance
    const projection = door ? -.60 : .08
    g.displayRoom(wall,left+.12,right-.12,.18,podium-.28,-2.8,projection,2)
    g.panel(wall,left+.13,right-.13,.19,podium-.30,projection+.025,'shopGlass')
    g.box(wall,left,right,podium-.31,podium-.12,-2.8,.68,'rainscreenDark')
    g.box(wall,left,right,.14,.19,-2.8,.68,'araGranite')
    for (const u of [.33,.67]) {
      const x = left + width*u
      g.box(wall,x-.035,x+.035,.19,podium-.28,projection+.04,projection+.14,'trim')
      if (door) g.box(wall,x+.09,x+.13,.87,1.56,projection+.14,projection+.23,'aluminum')
    }
    g.box(wall,left,right,2.65,2.72,projection+.05,projection+.14,'aluminum')
    // Folded bronze jambs expose both the polished nose and shadowed returns.
    g.box(wall,left,left+.37,.18,podium-.05,-.24,1.05,'stoneSpandrel')
    g.box(wall,left+.05,left+.32,.29,podium-.18,1.05,1.11,'rainscreenDark')
  }
  // Suspended elliptical canopy with a continuous fascia and radial soffit.
  const center = (entrance+.5)*width, span = Math.min(7,wall.length*.38)
  const rear = wall.at(center,0,0)
  const ring: [number,number][] = [[rear[0]-wall.dx*span,rear[2]-wall.dz*span]]
  for (let i=0;i<=16;i++) {
    const theta = Math.PI*i/16
    const p = wall.at(center-span*Math.cos(theta),0,.24+3.15*Math.sin(theta))
    ring.push([p[0],p[2]])
  }
  const end = wall.at(center+span,0,0)
  ring.push([end[0],end[2]])
  // Local distance and outward projection form a clockwise world X/Z frame.
  // This outline follows the outward arc first, so the roof winding is CCW.
  g.roof(ring,3.57,'rainscreen')
  g.roof(ring,3.29,'wood',true)
  for (let i=1;i<ring.length;i++) {
    const rim = new FacadeEdge(ring[i-1],ring[i])
    g.panel(rim,0,rim.length,3.29,3.57,0,'aluminum')
  }
}
