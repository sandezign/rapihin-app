// Creates .env with a random auth secret if there is none, then applies local migrations.
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

if (existsSync(".env")) {
  console.log(".env already exists, leaving it unchanged.");
} else {
  const secret = randomBytes(32).toString("base64url");
  const env = readFileSync(".env.example", "utf8").replace(
    "BETTER_AUTH_SECRET=",
    `BETTER_AUTH_SECRET=${secret}`
  );
  writeFileSync(".env", env, { mode: 0o600 });
  console.log("Created .env with a random BETTER_AUTH_SECRET.");
}
execSync("bun run db:migrate:local", { stdio: "inherit" });
