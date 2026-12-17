// Copies the browser build of the sql.js WebAssembly binary into public/ so the import page can load it.
// Runs before `dev` and `build`; the copy is not committed (see .gitignore).
import { copyFile, mkdir } from "node:fs/promises";

await mkdir("public/sqljs", { recursive: true });
await copyFile("node_modules/sql.js/dist/sql-wasm-browser.wasm", "public/sqljs/sql-wasm-browser.wasm");
