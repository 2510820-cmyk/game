import type { ChunkData, Road } from "../world/types";
import { chunkId } from "../world/WorldCoordinates";

type Street = "boulevard" | "street" | "alley" | "walkway";
export type DistrictZone = Street | "intersection" | "city";
interface Segment {
  x: number; z: number; dx: number; dz: number; length2: number; radius: number; street: Street;
}

function streetType(road: Road): Street {
  if (["primary","trunk","primary_link"].includes(road.kind)) return "boulevard";
  if (["footway","steps","pedestrian","path"].includes(road.kind)) return "walkway";
  if (["service","living_street","residential"].includes(road.kind)) return "alley";
  return "street";
}

function segments(data: ChunkData) {
  const result: Segment[] = [];
  for (const road of data.roads) {
    if (road.dataSource !== "osm") continue;
    const street = streetType(road);
    for (let i=1; i<road.points.length; i++) {
      const [x,z]=road.points[i-1], [endX,endZ]=road.points[i];
      const dx=endX-x, dz=endZ-z, length2=dx*dx+dz*dz;
      if (length2>.01) result.push({x,z,dx,dz,length2,radius:road.width/2,street});
    }
  }
  return result;
}

/** Cached geometry has the lifetime of its source chunk. No audio nodes per street. */
export class DistrictAcoustics {
  private readonly cache = new WeakMap<ChunkData,Segment[]>();
  zone: DistrictZone = "city";
  exposure = .25;
  private pending?: DistrictZone;
  private initialized = false;
  constructor(private readonly chunks: ReadonlyMap<string,ChunkData>, private readonly size: number) {}

  update(x: number, z: number) {
    let nearest: Street | undefined, best=Infinity, majorDistance=Infinity;
    let firstMajor: Segment | undefined, crossing=false;
    // Include roads across the seam, using only live, playable chunks.
    const reach=65;
    for (let i=Math.floor((x-reach)/this.size); i<=Math.floor((x+reach)/this.size); i++) {
      for (let j=Math.floor((z-reach)/this.size); j<=Math.floor((z+reach)/this.size); j++) {
        const data=this.chunks.get(chunkId(i,j));
        if (!data) continue;
        let indexed=this.cache.get(data);
        if (!indexed) { indexed=segments(data); this.cache.set(data,indexed); }
        for (const seg of indexed) {
          const dx=x-seg.x, dz=z-seg.z;
          const u=Math.max(0,Math.min(1,(dx*seg.dx+dz*seg.dz)/seg.length2));
          const distance=Math.hypot(dx-u*seg.dx,dz-u*seg.dz);
          const edge=Math.max(0,distance-seg.radius);
          // When geometries overlap, prefer the nearest centerline relative to its width.
          const score=edge+distance/(seg.radius+1)*.5;
          if (score<best) { best=score; nearest=seg.street; }
          if (seg.street!=="boulevard") continue;
          majorDistance=Math.min(majorDistance,edge);
          if (edge>2) continue;
          if (!firstMajor) firstMajor=seg;
          else if (Math.abs(firstMajor.dx*seg.dz-firstMajor.dz*seg.dx)>
            .65*Math.sqrt(firstMajor.length2*seg.length2)) crossing=true;
        }
      }
    }
    const zone: DistrictZone=crossing ? "intersection" : nearest && best<9 ? nearest : "city";
    // Two successive observations avoid zone chatter at adjacent road edges.
    if (!this.initialized || this.pending===zone) this.zone=zone;
    this.pending=zone;
    this.initialized=true;
    const nearby=Math.exp(-majorDistance/23);
    const floor=this.zone==="street" ? .36 : this.zone==="city" ? .20 : .10;
    this.exposure=Math.min(1,floor+.70*nearby+(this.zone==="intersection" ? .16 : 0));
  }
}
