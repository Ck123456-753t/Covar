import { Router } from "express";

import { User } from "../models/User.js";
import { UserSettings } from "../models/UserSettings.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler, safeUser } from "../utils/errors.js";
import { normalizeName } from "../utils/normalize.js";
import { parseBody, profileSchema } from "../utils/validation.js";

export function createUsersRouter() {
  const router = Router();
  router.use(requireAuth);
  router.get("/me", asyncHandler(async (req, res) => {
    const settings = await UserSettings.findOne({ userId: req.auth.userId }).lean();
    res.set("Cache-Control", "no-store").json({ user: safeUser(req.auth.user), settings });
  }));
  router.patch("/me", asyncHandler(async (req, res) => {
    const data = parseBody(profileSchema, req.body);
    const updates = {};
    if (data.firstName !== undefined) updates.firstName = normalizeName(data.firstName);
    if (data.lastName !== undefined) updates.lastName = normalizeName(data.lastName);
    if (updates.firstName || updates.lastName) {
      updates.displayName = `${updates.firstName || req.auth.user.firstName} ${updates.lastName || req.auth.user.lastName}`;
    }
    if (data.avatarUrl !== undefined) updates.avatarUrl = data.avatarUrl;
    const user = await User.findByIdAndUpdate(req.auth.userId, { $set: updates }, { new: true, runValidators: true });
    res.json({ user: safeUser(user) });
  }));
  return router;
}