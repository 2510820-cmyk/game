import { angleDelta, clamp } from "../player/PlayerMovement";

export const wheelLimit = Math.PI * .75;
export class WheelInput {
  angle = 0;
  private previous?: number;
  begin(bearing:number) { this.previous=bearing; }
  move(bearing:number) {
    if(this.previous===undefined) return;
    this.angle=clamp(this.angle+angleDelta(bearing,this.previous),-wheelLimit,wheelLimit);
    this.previous=bearing;
  }
  release() { this.previous=undefined; }
  clear() { this.release(); this.angle=0; }
  advance(dt:number, returnRate:number, sensitivity:number) {
    if(this.previous===undefined) this.angle*=Math.exp(-dt*returnRate);
    if(Math.abs(this.angle)<.001) this.angle=0;
    return Math.sign(this.angle)*clamp((Math.abs(this.angle)/wheelLimit-.035)/.965*sensitivity,0,1);
  }
}

export class DriveTouch {
  readonly wheel = new WheelInput();
  steering=0;
  private readonly pointers = new Map<number,HTMLElement>();
  private wheelId?:number;
  private centerX=0;
  private centerY=0;
  private painted=NaN;
  private readonly steeringControl:HTMLElement;
  private readonly gas:HTMLElement;
  private readonly brake:HTMLElement;
  constructor(panel:HTMLElement, signal:AbortSignal) {
    const options={signal};
    this.steeringControl=panel.querySelector("#drive-wheel")!;
    this.gas=panel.querySelector("#drive-throttle")!;
    this.brake=panel.querySelector("#drive-brake")!;
    for(const el of [this.steeringControl,this.gas,this.brake]) {
      el.addEventListener("pointerdown",e=>{
        if(this.pointers.has(e.pointerId) || (el===this.steeringControl && this.wheelId!==undefined)) return;
        e.preventDefault(); el.setPointerCapture(e.pointerId); this.pointers.set(e.pointerId,el); el.dataset.held="true";
        if(el===this.steeringControl) {
          this.wheelId=e.pointerId;
          const rect=el.getBoundingClientRect();
          this.centerX=rect.x+rect.width/2; this.centerY=rect.y+rect.height/2;
          this.wheel.begin(this.bearing(e));
        }
      },options);
      el.addEventListener("pointermove",e=>{
        if(e.pointerId===this.wheelId) this.wheel.move(this.bearing(e));
      },options);
      for(const kind of ["pointerup","lostpointercapture","pointercancel"] as const)
        el.addEventListener(kind,e=>this.release(e.pointerId,el),options);
      el.addEventListener("contextmenu",e=>e.preventDefault(),options);
    }
  }
  private bearing(e:PointerEvent) { return Math.atan2(e.clientY-this.centerY,e.clientX-this.centerX); }
  private release(id:number,el:HTMLElement) {
    if(!this.pointers.delete(id)) return;
    if(id===this.wheelId) { this.wheel.release(); this.wheelId=undefined; }
    if(!Array.from(this.pointers.values()).includes(el)) el.dataset.held="false";
  }
  get reverse() { return this.brake.dataset.held==="true"; }
  get accelerate() { return this.gas.dataset.held==="true"; }
  advance(dt:number,returnRate=7,sensitivity=1) {
    this.steering=this.wheel.advance(dt,returnRate,sensitivity);
    const degrees=Math.round(this.wheel.angle*180/Math.PI*10)/10;
    if(degrees!==this.painted) {
      this.steeringControl.style.setProperty("--wheel-angle",degrees+"deg");
      this.steeringControl.setAttribute("aria-valuenow",String(Math.round(degrees)));
      this.painted=degrees;
    }
  }
  clear() {
    for(const [id,el] of this.pointers) {
      this.release(id,el);
      if(el.hasPointerCapture(id)) el.releasePointerCapture(id);
    }
    this.wheel.clear(); this.advance(0);
  }
}
