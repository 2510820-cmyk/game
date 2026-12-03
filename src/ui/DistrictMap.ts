import type { ChunkData, WorldBounds } from "../world/types";
import type { VehicleTelemetry } from "../vehicles/VehicleTelemetry";
import { MapTile, mapTransform, overview } from "./MapTiles";

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const tau = Math.PI * 2;
const orientationKey = "gangnam:map:orientation";

export class DistrictMap {
  readonly sheet = byId<HTMLDialogElement>("large-map");
  private readonly mini = byId<HTMLCanvasElement>("minimap");
  private readonly full = byId<HTMLCanvasElement>("map-canvas");
  private readonly orientation = byId<HTMLSelectElement>("map-orientation");
  private readonly place = byId("map-place");
  private readonly tiles = new Map<string,MapTile>();
  private readonly last={canvas:null as HTMLCanvasElement|null,x:NaN,z:NaN,yaw:NaN,cx:NaN,cz:NaN,cy:NaN,scale:NaN,w:0,h:0,seated:false,zoom:0,rotation:NaN};
  private zoom = 1;
  private wide = false;
  private range = 100;
  private previousTime = 0;

  constructor(private readonly bounds: WorldBounds, private readonly chunkSize: number, private readonly chunks: ReadonlyMap<string,ChunkData>,
    startMap: () => void, endMap: () => void, redraw: () => void, signal: AbortSignal) {
    const options = {signal};
    try { if (localStorage.getItem(orientationKey) === "north") this.orientation.value = "north"; } catch { /* private storage */ }
    const save = () => {
      try { localStorage.setItem(orientationKey,this.orientation.value); } catch { /* session setting remains active */ }
    };
    this.orientation.addEventListener("change",save,options);
    byId("drive-settings").addEventListener("preferencesreset",()=>{ this.orientation.value = "heading"; save(); },options);
    byId("minimap-button").addEventListener("click",startMap,options);
    // A native close event is queued after the sheet disappears. Resume input
    // in the same interaction so the next key press reaches the game.
    const dismiss = () => {
      if (!this.sheet.open) return;
      this.sheet.close();
      endMap();
    };
    this.sheet.addEventListener("cancel",event => {
      event.preventDefault();
      dismiss();
    },options);
    byId("map-close").addEventListener("click",dismiss,options);
    for (const [id,factor] of [["map-in",1.5],["map-out",1/1.5]] as const) {
      byId(id).addEventListener("click",()=>{this.zoom = Math.max(1, Math.min(3.375,this.zoom * factor)); redraw(); },options);
    }
    window.addEventListener("keydown",event=>{
      if (event.code !== "KeyM" || event.repeat || (!this.sheet.open && byId("instruments").hidden)) return;
      event.preventDefault();
      if (this.sheet.open) dismiss(); else startMap();
    },options);
  }

  open() {
    this.zoom = 1;
    this.sheet.showModal();
  }

  draw(x: number, z: number, yaw: number, car: VehicleTelemetry, seated: boolean) {
    const expanded = this.sheet.open;
    const canvas = expanded ? this.full : this.mini;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2,devicePixelRatio);
    if (canvas.width !== Math.round(w*dpr)) canvas.width = Math.round(w*dpr);
    if (canvas.height !== Math.round(h*dpr)) canvas.height = Math.round(h*dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let tilesChanged=false;
    for (const id of this.tiles.keys()) if (!this.chunks.has(id)) {this.tiles.delete(id);tilesChanged=true;}
    for (const [id,data] of this.chunks) {
      if (this.tiles.get(id)?.data !== data) {this.tiles.set(id,new MapTile(data,this.chunkSize,this.bounds));tilesChanged=true;}
    }
    const now = performance.now();
    const dt = Math.min(.5,(now-this.previousTime)/1000);
    this.previousTime = now;
    this.wide = seated && car.kmh > (this.wide ? 25 : 35);
    this.range += ((this.wide ? 166 : 100)-this.range)*(1-Math.exp(-3*dt));
    const rotation = !expanded && this.orientation.value === "heading" ? yaw : 0;
    const last=this.last;
    // Sub-pixel changes are accumulated against the last painted world pose.
    if(!tilesChanged && last.canvas===canvas && last.w===canvas.width && last.h===canvas.height &&
       last.zoom===this.zoom && last.seated===seated && last.rotation===rotation &&
       Math.abs(x-last.x)<.002 && Math.abs(z-last.z)<.002 && Math.abs(yaw-last.yaw)<.0001 &&
       Math.abs(last.scale-this.range)<.004 && (seated || (Math.abs(car.x-last.cx)<.002 &&
       Math.abs(car.z-last.cz)<.002 && Math.abs(car.yaw-last.cy)<.0001)))return;
    last.canvas=canvas;last.x=x;last.z=z;last.yaw=yaw;last.rotation=rotation;last.scale=this.range;
    last.cx=car.x;last.cz=car.z;last.cy=car.yaw;last.seated=seated;last.zoom=this.zoom;last.w=canvas.width;last.h=canvas.height;
    const matrix = expanded ? overview(this.bounds,x,z,this.zoom,w,h) :
      mapTransform(x,z,rotation,Math.min(w,h)/this.range,w,h);
    const {a,b,c,d,e,f} = matrix;
    const pixels = (px: number,pz: number) => ({x:a*px+c*pz+e, y:b*px+d*pz+f});
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.fillStyle = "#111b21";
    ctx.fillRect(0,0,w,h);
    ctx.save();
    ctx.transform(a,b,c,d,e,f);
    const bounds = this.bounds;
    ctx.beginPath();
    ctx.rect(bounds.minX,bounds.minZ,bounds.maxX-bounds.minX,bounds.maxZ-bounds.minZ);
    ctx.clip();
    ctx.fillStyle = "#273438";
    ctx.fillRect(bounds.minX,bounds.minZ,bounds.maxX-bounds.minX,bounds.maxZ-bounds.minZ);
    for (const layer of ["land","streets"] as const) {
      for (const tile of this.tiles.values()) ctx.drawImage(tile[layer],tile.x,tile.z,tile.width,tile.height);
    }
    ctx.strokeStyle = "#e3c59a"; ctx.lineWidth = 1.4 / Math.hypot(a,b);
    ctx.setLineDash([4,3]);
    ctx.strokeRect(bounds.minX,bounds.minZ,bounds.maxX-bounds.minX,bounds.maxZ-bounds.minZ);
    ctx.restore();

    const player = pixels(x,z);
    const occupied: {x:number;y:number;half:number}[] = [{...player,half:10}];
    const named = new Set<string>();
    const label = (name:string, px:number, py:number) => {
      const half = ctx.measureText(name).width/2 + 2;
      if (named.has(name) || px-half<1 || px+half>w-1 || py<13 || py>h-4 ||
        occupied.some(p=>Math.abs(px-p.x)<half+p.half && Math.abs(py-p.y)<14)) return;
      ctx.lineWidth=3; ctx.strokeStyle="#223034"; ctx.fillStyle="#f3f1e5";
      ctx.strokeText(name,px,py); ctx.fillText(name,px,py);
      occupied.push({x:px,y:py,half}); named.add(name);
    };
    ctx.textAlign="center"; ctx.font = expanded ? "600 12px system-ui" : "600 10px system-ui";
    let nearest = Infinity, place = "강남역 일대";
    for (const tile of this.tiles.values()) {
      for (const entry of tile.data.entrances) {
        const p = pixels(...entry.position);
        if (p.x<0 || p.y<0 || p.x>w || p.y>h) continue;
        ctx.fillStyle="#85cbb4"; ctx.fillRect(p.x-4,p.y-4,8,8);
        ctx.fillStyle="#153b31"; ctx.fillRect(p.x-2,p.y-1,4,2);
        if (expanded) label(entry.name,p.x,p.y-7);
      }
      for (const road of tile.labels) {
        const dx=x-road.point[0], dz=z-road.point[1];
        const t=Math.max(-.5,Math.min(.5,(dx*road.dx+dz*road.dz)/(road.length**2 || 1)));
        const dist = Math.hypot(dx-t*road.dx,dz-t*road.dz);
        if (dist<nearest) { nearest=dist; place=road.name; }
        const p = pixels(...road.point);
        if (road.length>14) label(road.name,p.x,p.y);
      }
    }
    if (!seated) {
      const p = pixels(car.x,car.z);
      ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(car.yaw-rotation);
      ctx.fillStyle="#f6cb83"; ctx.fillRect(-3.5,-6,7,12);
      ctx.fillStyle="#443b32"; ctx.fillRect(-2.5,-3,5,3); ctx.restore();
    }
    ctx.save(); ctx.translate(player.x,player.y); ctx.rotate(yaw-rotation);
    ctx.beginPath(); ctx.moveTo(0,-8); ctx.lineTo(6,6); ctx.lineTo(0,3); ctx.lineTo(-6,6); ctx.closePath();
    ctx.strokeStyle="#14282d"; ctx.lineWidth=2.6; ctx.stroke(); ctx.fillStyle="#fff4dc"; ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(w-14,14); ctx.fillStyle="#16232a"; ctx.beginPath(); ctx.arc(0,0,11,0,tau); ctx.fill();
    ctx.rotate(-rotation); ctx.fillStyle="#e8b574"; ctx.beginPath(); ctx.moveTo(0,-10); ctx.lineTo(-2,-6); ctx.lineTo(2,-6); ctx.fill();
    ctx.restore(); ctx.fillStyle="#faf9ef"; ctx.font="bold 9px system-ui"; ctx.fillText("N",w-14,17);
    if (this.place.textContent !== place) this.place.textContent = place;
    if (expanded) {
      byId<HTMLButtonElement>("map-out").disabled = this.zoom<=1;
      byId<HTMLButtonElement>("map-in").disabled = this.zoom>=3.375;
    }
  }
}
