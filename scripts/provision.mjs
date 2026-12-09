// Backward-compatible operator entry point. Prefer anki-mcp provision.
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
const result = spawnSync(process.execPath, [fileURLToPath(new URL("../dist/cli.js", import.meta.url)), "provision", "--config", process.argv[2] || "config.yaml"], {stdio:"inherit"});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
