// One-time data fix for the December 2026 code review (run once after deploy).
//
//   node scripts/fix-data-2026-12.mjs           shows what would change
//   node scripts/fix-data-2026-12.mjs --apply   makes the changes
//
// 1. H13: every account that is not an admin gets the "user" role, so
//    teachers who signed up with Google can use the student side.
// 2. H4: assignments created from a custom offer were left in "draft"; the
//    paid ones move to "in_progress" so the tutor can submit work.
// 3. C3: gateway invoices that already credited escrow are added to the
//    invoice registry, so an old invoice can never be applied again.
//    Invoices found on two different records are listed for manual review.
//
// The script is safe to run more than once.

import dotenv from "dotenv";
import mongoose from "mongoose";
import connectDB from "../config/connectdb.js";
import UserModel from "../models/User.js";
import AssignmentModel from "../models/Assignment.js";
import SessionModel from "../models/Session.js";
import TransactionModel from "../models/Transaction.js";
import PaymentInvoiceModel from "../models/PaymentInvoice.js";

dotenv.config();

const apply = process.argv.includes("--apply");

const log = (message) => console.log(`${apply ? "" : "[dry run] "}${message}`);

const fixStudentRoles = async () => {
  const filter = { roles: { $nin: ["admin", "user", "student"] } };
  const count = await UserModel.countDocuments(filter);
  log(`Accounts without the "user" role (not admins): ${count}`);
  if (apply && count > 0) {
    const result = await UserModel.updateMany(filter, { $addToSet: { roles: "user" } });
    console.log(`  updated ${result.modifiedCount}`);
  }
};

const fixPaidDraftAssignments = async () => {
  const filter = {
    status: "draft",
    paymentStatus: "paid",
    assignedTutor: { $ne: null },
    isActive: { $ne: false },
  };
  const stuck = await AssignmentModel.find(filter).select("_id title").lean();
  log(`Paid assignments stuck in draft: ${stuck.length}`);
  stuck.forEach((assignment) => console.log(`  ${assignment._id} ${assignment.title || ""}`));
  if (apply && stuck.length > 0) {
    const result = await AssignmentModel.updateMany(
      { ...filter, _id: { $in: stuck.map((assignment) => assignment._id) } },
      { $set: { status: "in_progress" } }
    );
    console.log(`  updated ${result.modifiedCount}`);
  }
};

const cleanId = (value) => (typeof value === "string" ? value.trim() : "");

const collectAppliedInvoices = async () => {
  const invoices = new Map();
  const conflicts = [];

  const add = (entry) => {
    const invoiceId = cleanId(entry.invoiceId);
    if (!invoiceId || !entry.relatedTo?.id) return;
    const existing = invoices.get(invoiceId);
    if (!existing) {
      invoices.set(invoiceId, { ...entry, invoiceId });
      return;
    }
    const sameRecord =
      existing.relatedTo.model === entry.relatedTo.model &&
      String(existing.relatedTo.id) === String(entry.relatedTo.id);
    if (!sameRecord) {
      conflicts.push({ invoiceId, first: existing.relatedTo, second: entry.relatedTo });
    }
  };

  // Escrow holds that completed were paid by their invoice.
  const holds = await TransactionModel.find({
    type: "escrow_hold",
    status: "completed",
    gatewayId: { $nin: [null, ""] },
    "relatedTo.model": { $in: ["Assignment", "Session"] },
  })
    .select("gatewayId relatedTo userId amount createdAt")
    .lean();
  holds.forEach((hold) =>
    add({
      invoiceId: hold.gatewayId,
      relatedTo: { model: hold.relatedTo.model, id: hold.relatedTo.id },
      userId: hold.userId,
      amount: hold.amount,
      appliedAt: hold.createdAt,
    })
  );

  // Paid, refunded or disputed work keeps the invoice that paid it.
  const assignments = await AssignmentModel.find({
    paymentStatus: { $in: ["paid", "refunded", "disputed"] },
    "paymentGateway.invoiceId": { $nin: [null, ""] },
  })
    .select("paymentGateway.invoiceId student paymentAmount updatedAt")
    .lean();
  assignments.forEach((assignment) =>
    add({
      invoiceId: assignment.paymentGateway.invoiceId,
      relatedTo: { model: "Assignment", id: assignment._id },
      userId: assignment.student,
      amount: assignment.paymentAmount,
      appliedAt: assignment.updatedAt,
    })
  );

  const sessions = await SessionModel.find({
    paymentStatus: { $in: ["paid", "refunded"] },
    "paymentGateway.invoiceId": { $nin: [null, ""] },
  })
    .select("paymentGateway.invoiceId student price amount updatedAt")
    .lean();
  sessions.forEach((session) =>
    add({
      invoiceId: session.paymentGateway.invoiceId,
      relatedTo: { model: "Session", id: session._id },
      userId: session.student,
      amount: session.price ?? session.amount,
      appliedAt: session.updatedAt,
    })
  );

  return { invoices: Array.from(invoices.values()), conflicts };
};

const backfillInvoiceRegistry = async () => {
  const { invoices, conflicts } = await collectAppliedInvoices();
  const registered = new Set(
    (await PaymentInvoiceModel.find({ invoiceId: { $in: invoices.map((entry) => entry.invoiceId) } })
      .select("invoiceId")
      .lean()).map((entry) => entry.invoiceId)
  );
  const missing = invoices.filter((entry) => !registered.has(entry.invoiceId));
  log(`Applied invoices found: ${invoices.length}; not yet in the registry: ${missing.length}`);

  if (conflicts.length > 0) {
    console.log(`Invoices found on more than one record (check these by hand): ${conflicts.length}`);
    conflicts.forEach((conflict) =>
      console.log(
        `  ${conflict.invoiceId}: ${conflict.first.model} ${conflict.first.id} and ${conflict.second.model} ${conflict.second.id}`
      )
    );
  }

  if (apply && missing.length > 0) {
    const result = await PaymentInvoiceModel.bulkWrite(
      missing.map((entry) => ({
        updateOne: {
          filter: { invoiceId: entry.invoiceId },
          update: {
            $setOnInsert: {
              invoiceId: entry.invoiceId,
              provider: "uddoktapay",
              relatedTo: entry.relatedTo,
              userId: entry.userId,
              amount: Number.isFinite(Number(entry.amount)) ? Number(entry.amount) : undefined,
              source: "backfill_2026_12",
              appliedAt: entry.appliedAt || new Date(),
            },
          },
          upsert: true,
        },
      })),
      { ordered: false }
    );
    console.log(`  registered ${result.upsertedCount}`);
  }
};

const main = async () => {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error("DATABASE_URL is missing");
    process.exit(1);
  }

  await connectDB(dbUrl);
  if (apply) {
    // The unique invoice index must exist before the registry is filled.
    await PaymentInvoiceModel.createIndexes();
  }

  await fixStudentRoles();
  await fixPaidDraftAssignments();
  await backfillInvoiceRegistry();

  if (!apply) {
    console.log("No changes made. Run again with --apply to make them.");
  }
};

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
