// Express 4 does not catch errors thrown by async route handlers: a rejected
// promise becomes an unhandledRejection instead of a 500 response. This module
// wraps every handler Express registers so a rejected promise is passed to
// next(error) and reaches the error middleware like any other error.
//
// Import it once, before any router is created (see app.js).
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const Layer = require("express/lib/router/layer.js");

const PATCHED = Symbol.for("aski.expressAsyncErrors");

const wrap = (fn) => {
  if (typeof fn !== "function" || fn[PATCHED]) return fn;

  const wrapped = function asyncErrorWrapper(...args) {
    const result = fn.apply(this, args);
    if (result && typeof result.catch === "function") {
      // Error handlers get (err, req, res, next); others get (req, res, next).
      const next = args.length === 4 ? args[3] : args[args.length - 1];
      result.catch((error) => {
        if (typeof next === "function") next(error);
      });
    }
    return result;
  };

  // Express decides whether a function is an error handler from its arity, so
  // the wrapper must report the same number of parameters as the original.
  Object.defineProperty(wrapped, "length", { value: fn.length });
  Object.defineProperty(wrapped, "name", { value: fn.name || "asyncErrorWrapper" });
  wrapped[PATCHED] = true;
  return wrapped;
};

if (!Layer.prototype[PATCHED]) {
  Object.defineProperty(Layer.prototype, "handle", {
    configurable: true,
    enumerable: true,
    get() {
      return this.__asyncHandle;
    },
    set(fn) {
      this.__asyncHandle = wrap(fn);
    },
  });
  Layer.prototype[PATCHED] = true;
}

export default wrap;
