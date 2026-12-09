import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "anki-package-"));
const run = (cmd, args, cwd = dir) =>
  execFileSync(cmd, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
try {
  const [pack] = JSON.parse(
    run("npm", ["pack", "--json", "--pack-destination", dir], process.cwd()),
  );
  for (const { path: p } of pack.files)
    assert.match(
      p,
      /^(dist\/[^/]+\.js|config\/[^/]+\.example\.yaml|docs\/|skills\/|README.md$|SECURITY.md$|NOTICE.md$|LICENSE$|CHANGELOG.md$|package.json$)/,
      `Unexpected package file: ${p}`,
    );
  run("npm", ["init", "-y"]);
  run("npm", [
    "install",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    path.join(dir, pack.filename),
  ]);
  const bin = path.join(dir, "node_modules/.bin/anki-mcp");
  assert.match(run(bin, ["--help"]), /provision/);
  const config = path.join(dir, "server.yaml");
  run(bin, ["init", "--config", config]);
  assert.match(fs.readFileSync(config, "utf8"), /writes: false/);
  assert.deepEqual(
    JSON.parse(run(bin, ["token", "list", "--config", config])),
    [],
  );
  // Ensure the installed package supplies its advertised operator action.
  assert.ok(
    fs.existsSync(
      path.join(dir, "node_modules/@ma7dev/anki-mcp/dist/provision.js"),
    ),
  );
  console.log(
    `Installed and verified ${pack.name}@${pack.version}; ${pack.files.length} allowlisted files`,
  );
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
