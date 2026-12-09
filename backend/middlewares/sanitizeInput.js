// Blocks MongoDB query-operator injection from request input.
//
// Handlers often pass request values straight into Mongoose filters, for
// example findOne({ email, otp }). A JSON body such as {"otp": {"$ne": "0"}}
// would then turn into a query operator and match any document. This removes
// every object key that starts with "$" (and the special keys __proto__,
// constructor and prototype) from req.body, req.query and req.params before
// any route runs, so request input can only ever be plain values.
//
// mongoose.set('sanitizeFilter', true) is not used because it also rewrites
// the app's own filters ({ status: { $in: [...] } }) into equality checks.

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export const stripOperatorKeys = (value, depth = 0) => {
  if (depth > 20 || value === null || typeof value !== "object") {
    return value;
  }

  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      value[index] = stripOperatorKeys(value[index], depth + 1);
    }
    return value;
  }

  // Leave non-plain objects (Buffers, Dates, uploaded file objects) alone.
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    return value;
  }

  for (const key of Object.keys(value)) {
    if (key.startsWith("$") || FORBIDDEN_KEYS.has(key)) {
      delete value[key];
      continue;
    }
    value[key] = stripOperatorKeys(value[key], depth + 1);
  }
  return value;
};

const sanitizeInput = (req, res, next) => {
  if (req.body && typeof req.body === "object") {
    stripOperatorKeys(req.body);
  }
  if (req.query && typeof req.query === "object") {
    stripOperatorKeys(req.query);
  }
  if (req.params && typeof req.params === "object") {
    stripOperatorKeys(req.params);
  }
  next();
};

export default sanitizeInput;
