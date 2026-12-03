import { writeFile } from "node:fs/promises";
import type { Page } from "@playwright/test";

interface Milestones {
  readyMs: number | null;
  gestureMs: number | null;
  contextCreatedMs: number | null;
  contextRunningMs: number | null;
  firstLoopMs: number | null;
}

declare global {
  interface Window { releaseResources: () => {
    marks: Milestones;
    pendingTimeouts: number;
    pendingIntervals: number;
    contextsCreated: number;
    contextsOpen: number;
  } }
}

/** Main-world timers and monotonic timestamps in a single navigation. No recorder or polling timer. */
export async function watchReleaseResources(page: Page) {
  await page.addInitScript(() => {
    const marks: Milestones = {
      readyMs: null, gestureMs: null, contextCreatedMs: null, contextRunningMs: null, firstLoopMs: null,
    };
    const opened = new Set<AudioContext>();
    let created = 0;
    const mark = (name: keyof Milestones) => { marks[name] ??= performance.now(); };
    document.addEventListener("DOMContentLoaded", () => {
      const canvas = document.getElementById("viewport");
      if (!canvas) return;
      const ready = new MutationObserver(() => {
        if (canvas.dataset.ready === "true") { mark("readyMs"); ready.disconnect(); }
      });
      if (canvas.dataset.ready === "true") mark("readyMs");
      else ready.observe(canvas, { attributes: true, attributeFilter: ["data-ready"] });
    }, { once: true });
    document.addEventListener("click", event => {
      if (event.isTrusted && event.target instanceof Element && event.target.closest("#enter-world")) mark("gestureMs");
    }, { capture: true });

    if (window.AudioContext) {
      window.AudioContext = new Proxy(window.AudioContext, {
        construct(target, args, actual) {
          const context: AudioContext = Reflect.construct(target, args, actual);
          created++;
          opened.add(context);
          mark("contextCreatedMs");
          const check = () => {
            if (context.state === "running") mark("contextRunningMs");
            if (context.state === "closed") {
              opened.delete(context);
              context.removeEventListener("statechange", check);
            }
          };
          context.addEventListener("statechange", check);
          check();
          return context;
        },
      });
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        const result = start.apply(this, args);
        if (this.loop && this.buffer) mark("firstLoopMs");
        return result;
      };
    }

    const browserWindow: Window = window;
    const timeouts = new Set<number>();
    const intervals = new Set<number>();
    const timeout = browserWindow.setTimeout.bind(window);
    browserWindow.setTimeout = function (handler, delay, ...args) {
      const id = timeout(typeof handler === "function" ? function (this: Window, ...callbackArgs: unknown[]) {
        timeouts.delete(id);
        return handler.apply(this, callbackArgs);
      } : handler, delay, ...args);
      // String callbacks are passed through to retain native execution semantics.
      if (typeof handler === "function") timeouts.add(id);
      return id;
    };
    const interval = browserWindow.setInterval.bind(window);
    browserWindow.setInterval = function (...args) {
      const id = interval(...args);
      intervals.add(id);
      return id;
    };
    for (const name of ["clearTimeout", "clearInterval"] as const) {
      const clear = browserWindow[name].bind(window);
      browserWindow[name] = id => {
        if (typeof id === "number") { timeouts.delete(id); intervals.delete(id); }
        clear(id);
      };
    }
    window.releaseResources = () => ({
      marks: { ...marks }, pendingTimeouts: timeouts.size, pendingIntervals: intervals.size,
      contextsCreated: created, contextsOpen: opened.size,
    });
  });

  const cdp = await page.context().newCDPSession(page);
  const samples: unknown[] = [];
  const browser = page.context().browser()?.version();
  return {
    async sample(label: string) {
      const [dom, heap, sample] = await Promise.all([
        cdp.send("Memory.getDOMCounters"),
        cdp.send("Runtime.getHeapUsage"),
        page.evaluate(() => {
          const canvas = document.querySelector<HTMLCanvasElement>("#viewport")!;
          const gl = canvas.getContext("webgl2");
          const debug = gl?.getExtension("WEBGL_debug_renderer_info");
          const frame = window.audioProbe?.read();
          return {
            timestampMs: performance.now(),
            path: location.pathname,
            quality: canvas.dataset.quality,
            renderer: debug ? gl?.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
            viewport: [innerWidth, innerHeight], framebuffer: [canvas.width, canvas.height],
            dpr: devicePixelRatio, ...window.releaseResources(),
            audioState: frame?.state, connectedAudioNodes: frame?.connectedNodes, activeLoops: frame?.allLoops,
            elements: document.querySelectorAll("*").length, canvases: document.querySelectorAll("canvas").length,
            player: canvas.dataset.playerState, renderResources: canvas.dataset.renderResources,
            havokBodies: canvas.dataset.carBodies, activeChunks: canvas.dataset.chunks,
          };
        }),
      ]);
      samples.push({ label, ...sample, cdp: { ...dom, heapUsedBytes: heap.usedSize } });
    },
    async save(path: string) {
      await writeFile(path, JSON.stringify({ browser, samples }, null, 2) + "\n");
    },
  };
}
