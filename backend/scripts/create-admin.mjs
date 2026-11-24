// Create the first admin account (or reset an existing admin's password) on any
// database, without adding demo data. Safe to use on the live database.
//
//   cd backend
//   DATABASE_URL="<your database connection string>" npm run create-admin -- you@example.com
//
// The password is typed in the terminal (hidden) and never printed.
import dotenv from "dotenv";
import path from "path";
import readline from "readline";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "../.env") });

const { default: mongoose } = await import("mongoose");
const { default: bcrypt } = await import("bcryptjs");
const { default: UserModel } = await import("../models/User.js");

const MIN_PASSWORD_LENGTH = 12;
const SALT_ROUNDS = Number(process.env.SALT) || 10;

const ask = (question, { hidden = false } = {}) =>
  new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // Show the question, then hide what is typed.
      rl._writeToOutput = (text) => {
        if (!rl.questionShown) {
          rl.output.write(text);
          rl.questionShown = true;
        }
      };
    }
    rl.question(question, (answer) => {
      if (hidden) process.stdout.write("\n");
      rl.close();
      resolve(answer.trim());
    });
  });

const fail = (message) => {
  console.error(`\n${message}`);
  process.exitCode = 1;
};

const main = async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) return fail("Set DATABASE_URL to the database you want to use.");

  const email = (process.argv[2] || (await ask("Admin email: "))).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("That doesn't look like an email address.");

  const name = process.argv[3] || (await ask("Admin name (Enter for \"Admin\"): ")) || "Admin";

  const password = await ask(`Password (at least ${MIN_PASSWORD_LENGTH} characters, hidden): `, { hidden: true });
  if (password.length < MIN_PASSWORD_LENGTH) return fail(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  const confirm = await ask("Type the password again: ", { hidden: true });
  if (confirm !== password) return fail("The passwords don't match. Nothing was changed.");

  await mongoose.connect(databaseUrl);
  try {
    const existing = await UserModel.findOne({ email });
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    if (existing && !existing.roles?.includes("admin")) {
      return fail(
        `${email} already has a student or teacher account. Use a different email for the admin, so that account isn't turned into an admin.`
      );
    }

    if (existing) {
      await UserModel.updateOne({ _id: existing._id }, { $set: { password: passwordHash, status: "active" } });
      console.log(`\nPassword updated for admin ${email}.`);
      return;
    }

    await UserModel.create({
      name,
      email,
      password: passwordHash,
      roles: ["user", "admin"],
      adminRole: "super_admin",
      status: "active",
      onboardingStatus: "completed",
      is_verified: true,
    });
    console.log(`\nAdmin account created for ${email}. Sign in on the admin panel.`);
  } finally {
    await mongoose.disconnect();
  }
};

main().catch((error) => {
  fail(`Something went wrong: ${error.message}`);
});
