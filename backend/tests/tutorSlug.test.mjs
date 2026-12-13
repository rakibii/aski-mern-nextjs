import test from "node:test";
import assert from "node:assert/strict";

import UserModel from "../models/User.js";
import { slugifyName, ensureTutorSlug } from "../utils/tutorSlug.js";

const queryOf = (value) => {
  const query = {
    select: () => query,
    lean: () => query,
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  };
  return query;
};

const stub = (t, obj, key, impl) => {
  const original = obj[key];
  obj[key] = impl;
  t.after(() => {
    obj[key] = original;
  });
};

test("slugifyName makes a readable, url-safe slug", () => {
  assert.equal(slugifyName("Ashikur Jaman RAKIB"), "ashikur-jaman-rakib");
  assert.equal(slugifyName("  Zoë  Ñandú! "), "zoe-nandu");
  assert.equal(slugifyName(""), "tutor");
  assert.equal(slugifyName("রাকিব"), "tutor");
});

test("ensureTutorSlug keeps an existing slug", async (t) => {
  stub(t, UserModel, "findById", () =>
    queryOf({ _id: "u1", name: "Ashikur Jaman Rakib", publicSlug: "ashikur-jaman-rakib" })
  );
  stub(t, UserModel, "findOneAndUpdate", () => {
    throw new Error("should not write");
  });
  assert.equal(await ensureTutorSlug("u1"), "ashikur-jaman-rakib");
});

test("ensureTutorSlug adds one character when the name is taken", async (t) => {
  const taken = new Set(["ashikur-jaman-rakib"]);
  let saved = null;
  stub(t, UserModel, "findById", () => queryOf({ _id: "u2", name: "Ashikur Jaman Rakib" }));
  stub(t, UserModel, "exists", ({ publicSlug }) => Promise.resolve(taken.has(publicSlug)));
  stub(t, UserModel, "findOneAndUpdate", (_filter, update) => {
    saved = update.$set.publicSlug;
    return queryOf({ publicSlug: saved });
  });
  assert.equal(await ensureTutorSlug("u2"), "ashikur-jaman-rakib2");
  assert.equal(saved, "ashikur-jaman-rakib2");
});

test("ensureTutorSlug moves on after a duplicate-key race", async (t) => {
  let calls = 0;
  stub(t, UserModel, "findById", () => queryOf({ _id: "u3", name: "Sam" }));
  stub(t, UserModel, "exists", () => Promise.resolve(false));
  stub(t, UserModel, "findOneAndUpdate", (_filter, update) => {
    calls += 1;
    if (calls === 1) {
      const error = new Error("dup");
      error.code = 11000;
      throw error;
    }
    return queryOf({ publicSlug: update.$set.publicSlug });
  });
  assert.equal(await ensureTutorSlug("u3"), "sam2");
});
