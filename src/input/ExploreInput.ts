import { WalkStick } from "./WalkStick";
const navigationCodes = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight",
  "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight", "Space", "KeyC", "KeyF", "KeyQ", "KeyE", "Escape",
]);

export class ExploreInput {
  readonly stick:WalkStick;
  readonly keys = new Set<string>();
  private readonly pressed = new Set<string>();
  private drag: { pointerId: number; x: number; y: number } | undefined;
  private lookX = 0;
  private lookY = 0;
  private active = false;
  private locked = false;
  private firstRelativeMove = false;
  private lastClientX = NaN;
  private lastClientY = NaN;
  private readonly events = new AbortController();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    touch: HTMLElement,
    onPause: () => void,
    onCameraToggle: () => void,
  ) {
    this.stick=new WalkStick(touch.querySelector(".dpad")!,this.events.signal);
    const options = { signal: this.events.signal };
    const press = (code: string, repeat = false) => {
      if (!this.active || !navigationCodes.has(code)) return;
      if (repeat) return;
      if (!this.keys.has(code)) this.pressed.add(code);
      this.keys.add(code);
      if (code === "Escape") onPause();
      if (code === "KeyC") onCameraToggle();
    };
    window.addEventListener("keydown", event => {
      if (!this.active || !navigationCodes.has(event.code)) return;
      event.preventDefault();
      press(event.code, event.repeat);
    }, options);
    window.addEventListener("keyup", event => this.keys.delete(event.code), options);
    window.addEventListener("blur", () => {
      if (this.active) onPause();
    }, options);
    document.addEventListener("pointerlockchange", () => {
      const wasLocked = this.locked;
      this.locked = document.pointerLockElement === this.canvas;
      this.firstRelativeMove = this.locked && !wasLocked;
      if (wasLocked && !this.locked && this.active) onPause();
    }, options);
    canvas.addEventListener("pointerdown", event => {
      if (!this.active || this.locked || this.drag) return;
      canvas.setPointerCapture(event.pointerId);
      this.drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    }, options);
    window.addEventListener("pointermove", event => {
      if (!this.locked && event.pointerType === "mouse") {
        this.lastClientX = event.clientX;
        this.lastClientY = event.clientY;
      }
      if (!this.active) return;
      if (this.locked) {
        if (this.firstRelativeMove && (event.movementX || event.movementY)) {
          this.firstRelativeMove = false;
          // Some Chromium backends report the pre-lock cursor jumping to the origin.
          // Keep genuine first movements, including small deltas after a keyboard start.
          if (Math.abs(event.movementX + this.lastClientX) <= 1 &&
              Math.abs(event.movementY + this.lastClientY) <= 1 &&
              Math.hypot(event.movementX, event.movementY) > 4) return;
        }
        this.lookX += event.movementX;
        this.lookY += event.movementY;
      } else if (this.drag?.pointerId === event.pointerId) {
        this.lookX += event.clientX - this.drag.x;
        this.lookY += event.clientY - this.drag.y;
        this.drag.x = event.clientX;
        this.drag.y = event.clientY;
      }
    }, options);
    const endDrag = (event: PointerEvent) => {
      if (this.drag?.pointerId === event.pointerId) this.drag = undefined;
    };
    canvas.addEventListener("lostpointercapture", endDrag, options);
    window.addEventListener("pointerup", endDrag, options);
    window.addEventListener("pointercancel", endDrag, options);
    for (const button of touch.querySelectorAll<HTMLButtonElement>(".touch-actions button[data-key]")) {
      const code = button.dataset.key!;
      button.addEventListener("pointerdown", event => {
        button.setPointerCapture(event.pointerId);
        press(code);
      }, options);
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
        button.addEventListener(type, () => this.keys.delete(code), options);
      }
    }
  }

  start() {
    this.active = true;
    this.canvas.focus({ preventScroll: true });
    if (matchMedia("(pointer: coarse)").matches) return;
    try {
      void this.canvas.requestPointerLock?.()?.catch(() => undefined);
    } catch {
      // Drag-to-look stays available when an embed blocks pointer lock.
    }
  }

  releasePointer() {
    this.locked = false;
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  stop() {
    this.active = false;
    this.clear();
    this.releasePointer();
  }

  clear() {
    this.stick.clear();
    this.keys.clear();
    this.pressed.clear();
    this.lookX = this.lookY = 0;
    this.drag = undefined;
  }

  consumePress(code: string) { return this.pressed.delete(code); }

  consumeLook() {
    const delta = { x: this.lookX, y: this.lookY };
    this.lookX = this.lookY = 0;
    return delta;
  }

  dispose() {
    this.stop();
    this.events.abort();
  }
}
