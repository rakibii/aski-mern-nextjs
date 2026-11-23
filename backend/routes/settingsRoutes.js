import express from "express";
import { getFeatureFlags } from "../utils/featureFlags.js";

const router = express.Router();

// Public: which optional features are switched on (no personal data).
router.get("/features", async (req, res) => {
  try {
    const features = await getFeatureFlags();
    return res.status(200).json({ status: "success", data: features });
  } catch (error) {
    return res.status(500).json({ status: "failed", message: "Unable to load features" });
  }
});

export default router;
