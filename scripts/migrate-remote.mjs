// Applies D1 migrations to the demo, staging or production. The database is found by
// name, and created if it does not exist yet, so its ID never has to be
// written into the repository. Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.
import { execFileSync } from "node:child_process";

const NAMES = {
  demo: "rapihin-demo",
  staging: "rapihin-staging",
  production: "rapihin",
};
const [, , mode] = process.argv;
const name = NAMES[mode];
if (!name) {
  console.error(
    "Usage: node scripts/migrate-remote.mjs demo|staging|production"
  );
  process.exit(1);
}

const cf = (...args) =>
  execFileSync("bunx", ["cf", ...args], { encoding: "utf8" });

const parse = (text) => {
  const value = JSON.parse(text);
  return Array.isArray(value) ? value : (value.result ?? []);
};

const idOf = (entry) => entry?.uuid ?? entry?.id;

let database = parse(cf("d1", "list")).find((entry) => entry.name === name);
if (!database) {
  console.log(`Creating D1 database ${name}.`);
  database = JSON.parse(cf("d1", "create", "--name", name));
  database = database.result ?? database;
}
const id = idOf(database);
if (!id) {
  console.error(`Could not read the ID of D1 database ${name}.`);
  process.exit(1);
}
execFileSync(
  "bunx",
  ["cf", "d1", "migrations", "apply", id, "--dir", "migrations"],
  {
    stdio: "inherit",
  }
);
