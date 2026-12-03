export interface StickAxes { forward:number; strafe:number }

export function stickAxes(x:number,y:number):StickAxes {
  const radius=Math.hypot(x,y);
  if(radius<.12) return {forward:0,strafe:0};
  const amount=Math.min(1,(radius-.12)/.65)/radius;
  return {forward:-y*amount,strafe:x*amount};
}

export class WalkStick implements StickAxes {
  forward=0;
  strafe=0;
  private owner?:number;
  private x=0;
  private y=0;
  private radius=1;
  constructor(private readonly pad:HTMLElement,signal:AbortSignal) {
    const move=(event:PointerEvent)=>{
      if(event.pointerId!==this.owner)return;
      const axes=stickAxes((event.clientX-this.x)/this.radius,(event.clientY-this.y)/this.radius);
      this.forward=axes.forward;this.strafe=axes.strafe;
      pad.style.setProperty("--stick-x",this.strafe*60+"%");
      pad.style.setProperty("--stick-y",-this.forward*60+"%");
    };
    pad.addEventListener("pointerdown",event=>{
      if(this.owner!==undefined)return;
      event.preventDefault();
      const box=pad.getBoundingClientRect();
      this.owner=event.pointerId; this.radius=box.width/2;
      this.x=box.x+this.radius;this.y=box.y+box.height/2;
      pad.setPointerCapture(event.pointerId); move(event);
    },{signal});
    pad.addEventListener("pointermove",move,{signal});
    for(const type of ["pointerup","pointercancel","lostpointercapture"] as const)
      pad.addEventListener(type,event=>{if(event.pointerId===this.owner)this.clear();},{signal});
  }
  clear() {
    if(this.owner===undefined)return;
    const id=this.owner;this.owner=undefined;this.forward=this.strafe=0;
    if(this.pad.hasPointerCapture(id))this.pad.releasePointerCapture(id);
    this.pad.style.removeProperty("--stick-x");this.pad.style.removeProperty("--stick-y");
  }
}
