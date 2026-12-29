import { Router } from "express";

import { UserSettings } from "../models/UserSettings.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler } from "../utils/errors.js";
import { parseBody, settingsSchema } from "../utils/validation.js";

export function createPrivacyRouter() {
  const router = Router();
  router.use(requireAuth);
  router.get("/settings", asyncHandler(async (req, res) => {
    const settings = await UserSettings.findOne({ userId: req.auth.userId }).lean();
    res.set("Cache-Control", "no-store").json({ settings });
  }));
  router.patch("/settings", asyncHandler(async (req, res) => {
    const data = parseBody(settingsSchema, req.body);
    const settings = await UserSettings.findOneAndUpdate(
      { userId: req.auth.userId },
      { $set: data },
      { new: true, upsert: true, runValidators: true }
    ).lean();
    res.json({ settings });
  }));
  return router;
}