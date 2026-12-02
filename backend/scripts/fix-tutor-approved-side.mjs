import dotenv from "dotenv";
import mongoose from "mongoose";
import connectDB from "../config/connectdb.js";
import NotificationModel from "../models/Notification.js";

dotenv.config();

// One-off fix for notifications created before tutor_approved was scoped to the
// teacher side. They were stored with side "any", which the bell shows on BOTH
// sides, so "You can now start bidding" turned up on the student dashboard.
// See utils/authSide.js for how sides are matched.

const main = async () => {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error("DATABASE_URL is not set. Add it to backend/.env and try again.");
    process.exit(1);
  }

  const dryRun = process.argv.includes("--dry-run");
  await connectDB(dbUrl);

  const filter = { type: "tutor_approved", side: "any" };
  const affected = await NotificationModel.countDocuments(filter);

  if (affected === 0) {
    console.log("Nothing to fix: no tutor_approved notifications are stored with side \"any\".");
  } else if (dryRun) {
    console.log(`Dry run: ${affected} tutor_approved notification(s) would change side from "any" to "tutor".`);
  } else {
    const result = await NotificationModel.updateMany(filter, { $set: { side: "tutor" } });
    console.log(`Updated ${result.modifiedCount} of ${affected} tutor_approved notification(s) to side "tutor".`);
  }

  await mongoose.connection.close();
  process.exit(0);
};

main().catch((error) => {
  console.error("Fix failed:", error);
  mongoose.connection.close().finally(() => process.exit(1));
});
