// Runs every backend test, including the database tests, against a throwaway
// in-memory MongoDB replica set, never a shared database. A replica set is
// used because payment verification runs in transactions.
//
//   npm run test:db
//
// The first run downloads a MongoDB binary (cached afterwards).

import { readdirSync } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MongoMemoryReplSet } from "mongodb-memory-server";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const testDir = path.join(root, "tests");
const testFiles = readdirSync(testDir)
  .filter((name) => name.endsWith(".test.mjs"))
  .sort()
  .map((name) => path.join(testDir, name));

const replSet = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: "wiredTiger" },
});

let exitCode = 1;
try {
  exitCode = await new Promise((resolve) => {
    const child = spawn(process.execPath, ["--test", ...testFiles], {
      cwd: root,
      stdio: "inherit",
      env: {
        // Test-only signing keys, used when none are set (as in CI).
        JWT_ACCESS_TOKEN_SECRET_KEY: "test-access-token-secret",
        JWT_REFRESH_TOKEN_SECRET_KEY: "test-refresh-token-secret",
        ...process.env,
        // Overrides any DATABASE_URL from .env, so tests never reach a real database.
        DATABASE_URL: replSet.getUri(),
        // Lets the tests that opt in (see chatAfterPayment.test.mjs) use it.
        RUN_DB_TESTS: "1",
      },
    });
    child.on("exit", (code, signal) => resolve(code ?? (signal ? 1 : 0)));
  });
} finally {
  await replSet.stop();
}

process.exit(exitCode);
