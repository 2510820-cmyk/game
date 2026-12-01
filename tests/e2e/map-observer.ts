import {expect,type Page} from "@playwright/test";

/** Observe the transform actually passed to Canvas, including during camera orbit and chunk crossings. */
export async function observeMap(page:Page) {
  await page.addInitScript(()=>{
    const transform=CanvasRenderingContext2D.prototype.transform;
    CanvasRenderingContext2D.prototype.transform=function(...args) {
      if((this.canvas.id==="minimap" || this.canvas.id==="map-canvas")) this.canvas.dataset.drawMatrix=args.join(",");
      transform.apply(this,args);
    };
  });
}

export async function expectMapAtCar(page:Page) {
  await expect.poll(()=>page.evaluate(()=>{
    const map=document.querySelector<HTMLCanvasElement>("#minimap")!;
    const scene=document.querySelector<HTMLCanvasElement>("#viewport")!;
    if (!map.dataset.drawMatrix) return false;
    const [a,b,c,d,e,f]=map.dataset.drawMatrix.split(",").map(Number);
    const [x,,z]=scene.dataset.carPosition!.split(",").map(Number);
    const yaw=Number(scene.dataset.carYaw);
    return Math.hypot(a*x+c*z+e-map.clientWidth/2,b*x+d*z+f-map.clientHeight/2)<.05
      && Math.cos(Math.atan2(-b,a)-yaw)>.9999;
  })).toBe(true);
}
