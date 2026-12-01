import type { ChunkData, Point, WorldBounds } from "../world/types";

/** East = +x, north = +z. Heading increases clockwise from north. */
export function mapTransform(x: number, z: number, yaw: number, scale: number, w: number, h: number) {
  const a = Math.cos(yaw) * scale, b = -Math.sin(yaw) * scale;
  return { a, b, c: b, d: -a, e: w / 2 - a * x - b * z, f: h / 2 - b * x + a * z };
}

export function overview(bounds: WorldBounds, x: number, z: number, zoom: number, w: number, h: number) {
  const {minX, maxX, minZ, maxZ} = bounds;
  const scale = .89 * Math.min(w / (maxX - minX), h / (maxZ - minZ)) * zoom;
  const center = (p: number, lo: number, hi: number, half: number) =>
    hi - lo <= 2 * half ? (lo + hi) / 2 : Math.max(lo + half, Math.min(hi - half, p));
  return mapTransform(center(x,minX,maxX,w/(2*scale)), center(z,minZ,maxZ,h/(2*scale)), 0, scale, w, h);
}

function trace(path: Path2D, points: Point[], closed: boolean) {
  if (!points.length) return;
  path.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) path.lineTo(...points[i]);
  if (closed) path.closePath();
}

export class MapTile {
  readonly buildings = new Path2D();
  readonly green = new Path2D();
  readonly roads: {path: Path2D; width: number; color: string}[] = [];
  readonly labels: {name: string; point: Point; dx: number; dz: number; length: number}[] = [];

  constructor(readonly data: ChunkData) {
    for (const building of data.buildings) trace(this.buildings, building.footprint, true);
    for (const area of data.greenSpaces ?? []) trace(this.green, area.footprint, true);
    for (const road of data.roads) {
      const path = new Path2D();
      trace(path, road.points, false);
      const color = road.kind === "primary" ? "#81959c" :
        ["footway","pedestrian","steps","path"].includes(road.kind) ? "#515f58" : "#596d75";
      this.roads.push({path, width: road.width, color});
      if (!road.name || road.dataSource !== "osm") continue;
      for (let i=1; i<road.points.length; i++) {
        const [x,z] = road.points[i-1], [endX,endZ] = road.points[i];
        this.labels.push({name:road.name, point:[(x+endX)/2,(z+endZ)/2], dx:endX-x, dz:endZ-z, length:Math.hypot(endX-x,endZ-z)});
      }
    }
    this.labels.sort((a,b)=>b.length-a.length);
  }
}
