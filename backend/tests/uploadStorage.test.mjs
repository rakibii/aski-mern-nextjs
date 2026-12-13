import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import { Readable } from "stream";

// Force "S3 not configured" before the module reads the settings
process.env.AWS_S3_BUCKET = "not-set";
process.env.NODE_ENV = "test";
// A real backend/.env may set a public URL; dotenv never overrides a value
// that is already set, so an empty one keeps the request's host in the URL.
process.env.BACKEND_PUBLIC_URL = "";
const { uploadChatFiles, isS3Configured } = await import("../config/s3Config.js");

const fakeRequest = { protocol: "http", get: () => "localhost:8000" };

test("without S3, chat files are saved locally with a public URL", async () => {
  assert.equal(isS3Configured(), false);

  const file = {
    fieldname: "files",
    originalname: "Notes.TXT",
    mimetype: "text/plain",
    stream: Readable.from([Buffer.from("hello from the chat test")]),
  };

  const info = await new Promise((resolve, reject) =>
    uploadChatFiles.storage._handleFile(fakeRequest, file, (err, result) => (err ? reject(err) : resolve(result)))
  );

  try {
    assert.match(info.filename, /^\d+-\d+\.txt$/);
    assert.equal(info.location, `http://localhost:8000/uploads/chat-files/${info.filename}`);
    assert.equal(info.key, `chat-files/${info.filename}`);
    assert.equal(fs.readFileSync(info.path, "utf8"), "hello from the chat test");
  } finally {
    fs.rmSync(info.path, { force: true });
  }
});
