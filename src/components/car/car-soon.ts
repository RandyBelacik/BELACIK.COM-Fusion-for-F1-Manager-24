import { carGiven, carThere, type Solid } from "./car-solid";

let coming: Promise<void> | null = null;
/** Has the body built beside the page. Without a worker it is built when the first picture asks for it. Kept apart from the body itself: the worker imports that. */
export function carSoon(): Promise<void> {
  if (carThere() || typeof Worker === "undefined") return Promise.resolve();
  return (coming ??= new Promise((resolve) => {
    const worker = new Worker(new URL("./car-worker.ts", import.meta.url), { type: "module" });
    const over = () => { worker.terminate(); resolve(); };
    worker.onmessage = (e: MessageEvent<Solid>) => { carGiven(e.data); over(); };
    worker.onerror = (e) => { e.preventDefault(); over(); };
    worker.postMessage(null);
  }));
}
