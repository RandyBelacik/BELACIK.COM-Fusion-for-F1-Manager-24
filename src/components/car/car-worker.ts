/// <reference lib="webworker" />
/** Web Worker that builds the body of the car, some hundred thousand numbers, beside the page. */
import { carSolid } from "./car-solid";

self.onmessage = () => {
  const solid = carSolid();
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(solid, [solid.corners.buffer as ArrayBuffer, solid.faces.buffer as ArrayBuffer]);
};
