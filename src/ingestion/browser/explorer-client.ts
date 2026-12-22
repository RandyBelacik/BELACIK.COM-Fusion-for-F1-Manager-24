import type { ExplorerApi, ExplorerMethod, ExplorerRequest, ExplorerResponse } from "./explorer-protocol";

/** Promise wrapper around the explorer worker. `restart` ends a runaway query by replacing the worker. */
export class ExplorerClient {
  private worker: Worker;
  private next = 1;
  private readonly waiting = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>();

  constructor() {
    this.worker = this.spawn();
  }

  call<M extends ExplorerMethod>(method: M, args: ExplorerApi[M][0]): Promise<ExplorerApi[M][1]> {
    const id = this.next++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve: resolve as (v: never) => void, reject });
      this.worker.postMessage({ id, method, args } as ExplorerRequest);
    });
  }

  dispose() {
    this.worker.terminate();
    for (const w of this.waiting.values()) w.reject(new Error("Stopped."));
    this.waiting.clear();
  }

  restart() {
    this.dispose();
    this.worker = this.spawn();
  }

  private spawn(): Worker {
    const w = new Worker(new URL("./explorer-worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<ExplorerResponse>) => {
      const job = this.waiting.get(e.data.id);
      if (!job) return;
      this.waiting.delete(e.data.id);
      if (e.data.ok) job.resolve(e.data.result as never);
      else job.reject(new Error(e.data.error));
    };
    w.onerror = (e) => {
      for (const job of this.waiting.values()) job.reject(new Error(e.message || "The save could not be read in this browser."));
      this.waiting.clear();
    };
    return w;
  }
}
