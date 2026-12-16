import { start } from "../core/app.ts";
import { three } from "./adapter.ts";

start("three", three).catch((error) => {
  document.body.textContent = String(error);
  console.error(error);
});
