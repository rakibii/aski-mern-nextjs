import test from "node:test";
import assert from "node:assert/strict";

import PlatformSettingsModel from "../models/PlatformSettings.js";
import {
  FEATURE_KEYS,
  resolveFeatureFlags,
  requireFeature,
  clearFeatureFlagCache,
} from "../utils/featureFlags.js";

const stubStoredFeatures = (features) => {
  PlatformSettingsModel.findOne = () => ({
    select: () => ({ lean: async () => (features ? { features } : null) }),
  });
  clearFeatureFlagCache();
};

const runMiddleware = async (key) => {
  const result = { nextCalled: false, status: null, body: null };
  const res = {
    status(code) {
      result.status = code;
      return this;
    },
    json(body) {
      result.body = body;
      return this;
    },
  };
  await requireFeature(key)({}, res, () => {
    result.nextCalled = true;
  });
  return result;
};

test("all features are off by default", () => {
  const flags = resolveFeatureFlags(null);
  assert.deepEqual(Object.keys(flags), FEATURE_KEYS);
  assert.ok(Object.values(flags).every((value) => value === false));
});

test("stored switches override the defaults", () => {
  const flags = resolveFeatureFlags({ features: { sessions: true, broadcast: false } });
  assert.equal(flags.sessions, true);
  assert.equal(flags.broadcast, false);
  assert.equal(flags.customOffers, false);
});

test("a switched-off feature blocks its route with 403", async () => {
  stubStoredFeatures({ sessions: false });
  const result = await runMiddleware("sessions");
  assert.equal(result.nextCalled, false);
  assert.equal(result.status, 403);
  assert.equal(result.body.code, "FEATURE_DISABLED");
  assert.equal(result.body.feature, "sessions");
});

test("a switched-on feature lets the request through", async () => {
  stubStoredFeatures({ sessions: true });
  const result = await runMiddleware("sessions");
  assert.equal(result.nextCalled, true);
  assert.equal(result.status, null);
});

test("no saved settings yet means features stay off", async () => {
  stubStoredFeatures(null);
  const result = await runMiddleware("customOffers");
  assert.equal(result.nextCalled, false);
  assert.equal(result.status, 403);
});
