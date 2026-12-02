/** Event-driven so key/touch release also works between slow WebGL frames. */
export class HornInput {
  private key = false;
  private pointer?: number;

  constructor(private button: HTMLButtonElement, private enabled: () => boolean,
    private sound: (held: boolean) => void, signal: AbortSignal) {
    const options = { signal };
    window.addEventListener("keydown", event => {
      if (event.code !== "KeyH" || event.repeat || this.key || !this.enabled()
          || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      this.key = true;
      this.update();
    }, options);
    window.addEventListener("keyup", event => {
      if (event.code !== "KeyH" || !this.key) return;
      this.key = false;
      this.update();
    }, options);
    button.addEventListener("pointerdown", event => {
      if (!this.enabled() || this.pointer !== undefined) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      this.pointer = event.pointerId;
      this.update();
    }, options);
    for (const type of ["lostpointercapture", "pointercancel", "pointerup"] as const) {
      button.addEventListener(type, event => {
        if (event.pointerId !== this.pointer) return;
        this.pointer = undefined;
        this.update();
      }, options);
    }
    button.addEventListener("contextmenu", event => event.preventDefault(), options);
    window.addEventListener("blur", () => this.clear(), options);
    signal.addEventListener("abort", () => this.clear(), {once:true});
  }

  private update() {
    const held = this.key || this.pointer !== undefined;
    this.button.dataset.held = String(held);
    this.sound(held);
  }

  clear() {
    if (!this.key && this.pointer === undefined) return;
    const id = this.pointer;
    this.key = false;
    this.pointer = undefined;
    if (id !== undefined && this.button.hasPointerCapture(id)) this.button.releasePointerCapture(id);
    this.update();
  }
}
