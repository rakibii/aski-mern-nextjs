// A small in-memory stand-in for the parts of a Mongoose model that the
// payment code uses, so money rules can be tested without a database.
// Supports equality on dotted paths (null matches a missing field), $ne, $in,
// $nin, $gte, $lt, $exists, $or and $and in filters, and $set, $inc and
// $unset in updates. Unique fields throw a duplicate key error (code 11000)
// like MongoDB does.

import mongoose from "mongoose";

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;

export const clone = (value) => {
  if (Array.isArray(value)) return value.map(clone);
  if (isPlainObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, clone(entry)]));
  }
  return value;
};

const getPath = (doc, path) =>
  path.split(".").reduce((value, key) => (value == null ? undefined : value[key]), doc);

const setPath = (doc, path, value) => {
  const keys = path.split(".");
  let target = doc;
  keys.slice(0, -1).forEach((key) => {
    if (target[key] == null || typeof target[key] !== "object") target[key] = {};
    target = target[key];
  });
  target[keys[keys.length - 1]] = value;
};

const unsetPath = (doc, path) => {
  const keys = path.split(".");
  const parent = keys.length > 1 ? getPath(doc, keys.slice(0, -1).join(".")) : doc;
  if (parent && typeof parent === "object") delete parent[keys[keys.length - 1]];
};

const same = (a, b) => {
  if (a == null || b == null) return a == null && b == null;
  if (a instanceof Date || b instanceof Date) return new Date(a).getTime() === new Date(b).getTime();
  return String(a) === String(b);
};

const isOperatorObject = (value) =>
  isPlainObject(value) && Object.keys(value).length > 0 && Object.keys(value).every((key) => key.startsWith("$"));

const matchesCondition = (actual, condition) => {
  if (isOperatorObject(condition)) {
    return Object.entries(condition).every(([operator, operand]) => {
      switch (operator) {
        case "$ne":
          return !matchesCondition(actual, operand);
        case "$in":
          return operand.some((value) => matchesCondition(actual, value));
        case "$nin":
          return !operand.some((value) => matchesCondition(actual, value));
        case "$gte":
          return actual != null && actual >= operand;
        case "$lt":
          return actual != null && actual < operand;
        case "$exists":
          return (actual !== undefined) === Boolean(operand);
        default:
          throw new Error(`fakeStore: unsupported operator ${operator}`);
      }
    });
  }
  if (Array.isArray(actual) && !Array.isArray(condition)) {
    return actual.some((value) => same(value, condition));
  }
  return same(actual, condition);
};

export const matches = (doc, filter = {}) =>
  Object.entries(filter).every(([key, condition]) => {
    if (key === "$or") return condition.some((sub) => matches(doc, sub));
    if (key === "$and") return condition.every((sub) => matches(doc, sub));
    return matchesCondition(getPath(doc, key), condition);
  });

const applyUpdate = (doc, update) => {
  const operations = Object.keys(update).some((key) => key.startsWith("$")) ? update : { $set: update };
  for (const [operator, fields] of Object.entries(operations)) {
    for (const [path, value] of Object.entries(fields)) {
      if (operator === "$set") setPath(doc, path, clone(value));
      else if (operator === "$inc") setPath(doc, path, Number(getPath(doc, path) || 0) + Number(value));
      else if (operator === "$unset") unsetPath(doc, path);
      else throw new Error(`fakeStore: unsupported update ${operator}`);
    }
  }
};

export const createFakeModel = ({ name = "documents", unique = [] } = {}) => {
  const docs = [];

  const indexOf = (id) => docs.findIndex((doc) => same(doc._id, id));

  const assertUnique = (candidate, ignoreIndex = -1) => {
    unique.forEach((field) => {
      const value = getPath(candidate, field);
      if (value == null) return;
      const clash = docs.findIndex(
        (doc, index) => index !== ignoreIndex && same(getPath(doc, field), value)
      );
      if (clash >= 0) {
        throw Object.assign(
          new Error(`E11000 duplicate key error collection: ${name} index: ${field}_1 dup key`),
          { code: 11000 }
        );
      }
    });
  };

  // A document as the code sees it: a copy with toObject() and save().
  const hydrate = (raw) => {
    const doc = clone(raw);
    Object.defineProperty(doc, "toObject", { value: () => clone(doc) });
    Object.defineProperty(doc, "save", {
      value: async () => {
        const plain = clone(doc);
        const index = indexOf(doc._id);
        assertUnique(plain, index);
        if (index >= 0) docs[index] = plain;
        else docs.push(plain);
        return doc;
      },
    });
    return doc;
  };

  // A chainable, awaitable query.
  const query = (run) => {
    const state = { lean: false, sort: null };
    const chain = {
      session: () => chain,
      select: () => chain,
      populate: () => chain,
      lean: () => {
        state.lean = true;
        return chain;
      },
      sort: (spec) => {
        state.sort = spec;
        return chain;
      },
      then: (resolve, reject) => Promise.resolve().then(() => run(state)).then(resolve, reject),
    };
    return chain;
  };

  const output = (raw, state) => (raw ? (state.lean ? clone(raw) : hydrate(raw)) : null);

  const findMatching = (filter, state) => {
    const found = docs.filter((doc) => matches(doc, filter));
    if (state.sort) {
      const [[field, direction]] = Object.entries(state.sort);
      found.sort((a, b) => (getPath(a, field) > getPath(b, field) ? direction : -direction));
    }
    return found;
  };

  return {
    docs,
    insert: (raw) => {
      const plain = clone({ _id: new mongoose.Types.ObjectId(), ...raw });
      assertUnique(plain);
      docs.push(plain);
      return plain;
    },
    get: (id) => docs[indexOf(id)],
    findById: (id) => query((state) => output(docs[indexOf(id)], state)),
    findOne: (filter = {}) => query((state) => output(findMatching(filter, state)[0], state)),
    find: (filter = {}) =>
      query((state) => findMatching(filter, state).map((doc) => output(doc, state))),
    exists: async (filter = {}) => {
      const doc = docs.find((entry) => matches(entry, filter));
      return doc ? { _id: doc._id } : null;
    },
    findOneAndUpdate: (filter, update, options = {}) =>
      query((state) => {
        const index = docs.findIndex((doc) => matches(doc, filter));
        if (index < 0) return null;
        const before = clone(docs[index]);
        const next = clone(docs[index]);
        applyUpdate(next, update);
        assertUnique(next, index);
        docs[index] = next;
        return output(options.new ? next : before, state);
      }),
    updateOne: async (filter, update) => {
      const index = docs.findIndex((doc) => matches(doc, filter));
      if (index < 0) return { matchedCount: 0, modifiedCount: 0 };
      const next = clone(docs[index]);
      applyUpdate(next, update);
      assertUnique(next, index);
      docs[index] = next;
      return { matchedCount: 1, modifiedCount: 1 };
    },
    updateMany: async (filter, update) => {
      let count = 0;
      docs.forEach((doc, index) => {
        if (!matches(doc, filter)) return;
        const next = clone(doc);
        applyUpdate(next, update);
        docs[index] = next;
        count += 1;
      });
      return { matchedCount: count, modifiedCount: count };
    },
    create: async (input) => {
      const list = Array.isArray(input) ? input : [input];
      const created = list.map((raw) => {
        const plain = clone({ _id: new mongoose.Types.ObjectId(), ...raw });
        assertUnique(plain);
        docs.push(plain);
        return hydrate(plain);
      });
      return Array.isArray(input) ? created : created[0];
    },
  };
};

// Transactions run the callback once; the fake has no rollback.
export const fakeMongoose = {
  startSession: async () => ({
    withTransaction: async (callback) => {
      await callback();
    },
    endSession: () => {},
  }),
};
