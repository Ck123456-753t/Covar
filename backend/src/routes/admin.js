import { Router } from "express";

import { User } from "../models/User.js";
import { SecurityEvent } from "../models/SecurityEvent.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { asyncHandler } from "../utils/errors.js";

export function createAdminRouter() {
  const router = Router();
  router.use(requireAuth, requireRole("admin"));
  router.get("/stats", asyncHandler(async (_req, res) => {
    const [users, activeUsers, securityEvents] = await Promise.all([
      User.countDocuments(), User.countDocuments({ status: "active" }), SecurityEvent.countDocuments({ createdAt: { $gte: new Date(Date.now() - 86400000) } })
    ]);
    res.set("Cache-Control", "no-store").json({ users, activeUsers, securityEventsLast24Hours: securityEvents, privateContentAccess: false });
  }));
  router.get("/users", asyncHandler(async (req, res) => {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit || "50", 10) || 50, 1), 100);
    const users = await User.find().select("firstName lastName displayName email phone role status createdAt lastSeenAt").sort({ createdAt: -1 }).limit(limit).lean();
    res.set("Cache-Control", "no-store").json({ users });
  }));
  router.patch("/users/:id/status", asyncHandler(async (req, res) => {
    const status = ["active", "suspended", "closed"].includes(req.body?.status) ? req.body.status : null;
    if (!status) return res.status(400).json({ error: "INVALID_STATUS" });
    const user = await User.findByIdAndUpdate(req.params.id, { $set: { status } }, { new: true }).select("firstName lastName displayName email status").lean();
    res.json({ user });
  }));
  router.get("/security-events", asyncHandler(async (req, res) => {
    const events = await SecurityEvent.find().select("userId type createdAt metadata").sort({ createdAt: -1 }).limit(100).lean();
    res.set("Cache-Control", "no-store").json({ events });
  }));
  return router;
}