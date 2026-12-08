// Operator-only setup. Never exposed as an MCP tool.
import fs from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import { Anki, MODEL } from "../dist/anki.js";
const file = path.resolve(process.argv[2] || "config.yaml");
const c = parse(fs.readFileSync(file, "utf8"), { maxAliasCount: 0 });
const anki = new Anki({
  ...c.anki,
  key: fs
    .readFileSync(path.resolve(path.dirname(file), c.anki.key_file), "utf8")
    .trim(),
});
const fields = ["Front", "Back", "Source", "SourceRevision", "OperationId"];
const models = await anki.api("modelNames");
if (!models.includes(MODEL))
  await anki.api("createModel", {
    modelName: MODEL,
    inOrderFields: fields,
    css: ".card { font-family: sans-serif; font-size: 22px; text-align: left; } .source { font-size: 12px; opacity: .7; }",
    cardTemplates: [
      {
        Name: "Recall",
        Front: "{{Front}}",
        Back: '{{FrontSide}}<hr id="answer">{{Back}}<hr><div class="source">Source: {{Source}}<br>Revision: {{SourceRevision}}</div>',
      },
    ],
  });
const actual = await anki.api("modelFieldNames", { modelName: MODEL });
if (JSON.stringify(actual) !== JSON.stringify(fields))
  throw Error("Existing model schema differs; do not overwrite");
for (const deck of c.anki.allowed_decks) await anki.api("createDeck", { deck });
console.log(
  "Managed model and allowed decks are ready. Initial account sync must be resolved by the operator.",
);
