import PlatformSettingsModel from "../models/PlatformSettings.js";

// Features that can be switched on or off from the admin Settings page.
// Defaults match the launch plan: these are off until an admin turns them on.
export const FEATURES = {
  sessions: { label: "Live session booking and calendar", default: false },
  customOffers: { label: "Custom offers in chat", default: false },
  tutorQuiz: { label: "AI quiz in tutor applications", default: false },
  googleLogin: { label: "Google sign-in for students and tutors", default: false },
  deadlineExtensions: { label: "Deadline extension requests", default: false },
  broadcast: { label: "Broadcast messages (admin)", default: false },
  financeAnalytics: { label: "Finance analytics (admin)", default: false },
};

export const FEATURE_KEYS = Object.keys(FEATURES);

const CACHE_MS = 15 * 1000;
let cachedFlags = null;
let cachedAt = 0;

export const resolveFeatureFlags = (settings) =>
  Object.fromEntries(
    FEATURE_KEYS.map((key) => {
      const stored = settings?.features?.[key];
      return [key, typeof stored === "boolean" ? stored : FEATURES[key].default];
    })
  );

export const getFeatureFlags = async () => {
  if (cachedFlags && Date.now() - cachedAt < CACHE_MS) {
    return cachedFlags;
  }
  try {
    const settings = await PlatformSettingsModel.findOne().select("features").lean();
    cachedFlags = resolveFeatureFlags(settings);
    cachedAt = Date.now();
    return cachedFlags;
  } catch (error) {
    return resolveFeatureFlags(null);
  }
};

export const clearFeatureFlagCache = () => {
  cachedFlags = null;
  cachedAt = 0;
};

export const isFeatureEnabled = async (key) => {
  const flags = await getFeatureFlags();
  return flags[key] === true;
};

export const featureDisabledResponse = (key) => ({
  status: "failed",
  code: "FEATURE_DISABLED",
  feature: key,
  message: `${FEATURES[key]?.label || "This feature"} is currently turned off.`,
});

// Express middleware: blocks the route when the feature is switched off.
export const requireFeature = (key) => async (req, res, next) => {
  try {
    if (await isFeatureEnabled(key)) {
      return next();
    }
    return res.status(403).json(featureDisabledResponse(key));
  } catch (error) {
    return next(error);
  }
};
