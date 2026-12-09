import type { Embedder } from "./dense";

type Pending = { resolve: (v: number[][]) => void; reject: (e: Error) => void };

/** Promise wrapper around the embedding Web Worker. */
export class BrowserEmbedder {
  private worker: Worker;
  private nextId = 1;
  private pending = new Map<number, Pending>();

  constructor(onProgress?: (pct: number) => void) {
    this.worker = new Worker(new URL("./embed.worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = (e) => {
      const msg = e.data;
      if (msg.type === "progress") return onProgress?.(msg.progress);
      const p = this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      if (msg.type === "error") p.reject(new Error(msg.message));
      else p.resolve(msg.vectors ?? []);
    };
  }

  private send(type: "load" | "embed", texts?: string[]): Promise<number[][]> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, type, texts });
    });
  }

  async load(): Promise<void> {
    await this.send("load");
  }

  embed: Embedder = (texts) => this.send("embed", texts);
}
