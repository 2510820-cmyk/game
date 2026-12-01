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
  readonly land = document.createElement("canvas");
  readonly streets = document.createElement("canvas");
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly height: number;
  readonly labels: {name: string; point: Point; dx: number; dz: number; length: number}[] = [];

  constructor(readonly data: ChunkData, size: number, bounds: WorldBounds) {
    // Buildings belong to one chunk but can extend into the next. Preserve the whole footprint.
    let x0=data.x*size, z0=data.z*size, x1=x0+size, z1=z0+size;
    const include = ([x,z]:Point, margin:number) => {
      x0=Math.min(x0,x-margin); x1=Math.max(x1,x+margin);
      z0=Math.min(z0,z-margin); z1=Math.max(z1,z+margin);
    };
    for (const item of [...data.buildings,...data.greenSpaces ?? []]) {
      for (const point of item.footprint) include(point,1);
    }
    for (const road of data.roads) for (const point of road.points) include(point,road.width/2);
    this.x=Math.max(bounds.minX,Math.floor(x0));
    this.z=Math.max(bounds.minZ,Math.floor(z0));
    this.width=Math.max(1,Math.min(bounds.maxX,Math.ceil(x1))-this.x);
    this.height=Math.max(1,Math.min(bounds.maxZ,Math.ceil(z1))-this.z);
    // Bound the raster budget even for an unusually large cross-chunk building.
    const density=Math.min(2,768/Math.max(this.width,this.height));
    const layer=(canvas:HTMLCanvasElement)=>{
      canvas.width=Math.ceil(this.width*density); canvas.height=Math.ceil(this.height*density);
      const ctx=canvas.getContext("2d")!;
      ctx.scale(canvas.width/this.width,canvas.height/this.height);
      ctx.translate(-this.x,-this.z);
      return ctx;
    };
    const land=layer(this.land), streets=layer(this.streets);
    const buildings=new Path2D(), green=new Path2D();
    for (const building of data.buildings) trace(buildings,building.footprint,true);
    for (const area of data.greenSpaces ?? []) trace(green,area.footprint,true);
    land.fillStyle="#344e45"; land.fill(green);
    land.fillStyle="#404e53"; land.fill(buildings);
    land.strokeStyle="#526168"; land.lineWidth=.45; land.stroke(buildings);
    streets.lineCap="round"; streets.lineJoin="round";
    for (const road of data.roads) {
      const path = new Path2D();
      trace(path, road.points, false);
      streets.strokeStyle = road.kind === "primary" ? "#81959c" :
        ["footway","pedestrian","steps","path"].includes(road.kind) ? "#515f58" : "#596d75";
      streets.lineWidth=road.width; streets.stroke(path);
      if (!road.name || road.dataSource !== "osm") continue;
      for (let i=1; i<road.points.length; i++) {
        const [x,z] = road.points[i-1], [endX,endZ] = road.points[i];
        this.labels.push({name:road.name, point:[(x+endX)/2,(z+endZ)/2], dx:endX-x, dz:endZ-z, length:Math.hypot(endX-x,endZ-z)});
      }
    }
    this.labels.sort((a,b)=>b.length-a.length);
  }
}
