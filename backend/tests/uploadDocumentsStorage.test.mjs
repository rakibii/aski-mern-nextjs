import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import { Readable } from "stream";

// Force "S3 not configured" so files go to local disk in this test.
process.env.AWS_S3_BUCKET = "not-set";
process.env.NODE_ENV = "test";
process.env.BACKEND_PUBLIC_URL = "";
const {
  uploadTutorDocuments,
  uploadProposalFiles,
  storedFileName,
  storedFileUrl,
  proposalFileFilter,
} = await import("../config/s3Config.js");
const { uploadDocuments } = await import("../controllers/tutorController.js");

const fakeRequest = { protocol: "http", get: () => "localhost:8000" };

const store = (uploader, name, mimetype) =>
  new Promise((resolve, reject) =>
    uploader.storage._handleFile(
      fakeRequest,
      { fieldname: "f", originalname: name, mimetype, stream: Readable.from([Buffer.from("doc")]) },
      (err, info) => (err ? reject(err) : resolve(info))
    )
  );

test("tutor documents use the shared upload storage", () => {
  assert.equal(uploadDocuments, uploadTutorDocuments);
});

for (const [label, uploader, folder] of [
  ["tutor documents", uploadTutorDocuments, "tutor-documents"],
  ["proposal attachments", uploadProposalFiles, "proposals"],
]) {
  test(`${label} get a stored name and public URL`, async () => {
    const info = await store(uploader, "Cert.PDF", "application/pdf");
    try {
      assert.equal(storedFileName(info), info.filename);
      assert.equal(storedFileUrl(info), `http://localhost:8000/uploads/${folder}/${info.filename}`);
    } finally {
      fs.rmSync(info.path, { force: true });
    }
  });
}

test("storedFileName falls back to the S3 key", () => {
  assert.equal(storedFileName({ key: "proposals/proposal-1-2.pdf" }), "proposal-1-2.pdf");
});

test("proposal filter refuses SVG", async () => {
  const result = await new Promise((resolve) =>
    proposalFileFilter({}, { mimetype: "image/svg+xml" }, (err, ok) => resolve({ err, ok }))
  );
  assert.equal(result.ok, false);
});
