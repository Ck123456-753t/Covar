import { Router } from "express";

import { Notification } from "../models/Notification.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler } from "../utils/errors.js";

export function createNotificationsRouter() {
  const router = Router();
  router.use(requireAuth);
  router.get("/", asyncHandler(async (req, res) => {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit || "30", 10) || 30, 1), 50);
    const notifications = await Notification.find({ userId: req.auth.userId }).sort({ createdAt: -1 }).limit(limit).lean();
    res.set("Cache-Control", "no-store").json({ notifications });
  }));
  router.post("/:id/read", asyncHandler(async (req, res) => {
    await Notification.updateOne({ _id: req.params.id, userId: req.auth.userId }, { $set: { readAt: new Date() } });
    res.status(204).end();
  }));
  router.post("/read-all", asyncHandler(async (req, res) => {
    await Notification.updateMany({ userId: req.auth.userId, readAt: null }, { $set: { readAt: new Date() } });
    res.status(204).end();
  }));
  return router;
}