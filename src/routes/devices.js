import { Router } from "express";

import { Device } from "../models/Device.js";
import { Session } from "../models/Session.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler, ApiError } from "../utils/errors.js";
import { revokeUserSessions } from "../security/session.js";

export function createDevicesRouter() {
  const router = Router();
  router.use(requireAuth);
  router.get("/", asyncHandler(async (req, res) => {
    const devices = await Device.find({ userId: req.auth.userId, revokedAt: null })
      .select("name platform fingerprint verifiedAt lastSeenAt createdAt")
      .sort({ lastSeenAt: -1 }).lean();
    const sessions = await Session.find({ userId: req.auth.userId, revokedAt: null, expiresAt: { $gt: new Date() } })
      .select("deviceId lastSeenAt expiresAt userAgent createdAt").lean();
    res.set("Cache-Control", "no-store").json({ devices, sessions });
  }));
  router.delete("/:id", asyncHandler(async (req, res) => {
    const device = await Device.findOne({ _id: req.params.id, userId: req.auth.userId, revokedAt: null });
    if (!device) throw new ApiError(404, "DEVICE_NOT_FOUND", "Device not found.");
    await Device.updateOne({ _id: device._id }, { $set: { revokedAt: new Date() } });
    await Session.updateMany({ userId: req.auth.userId, deviceId: device._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
    res.status(204).end();
  }));
  router.post("/revoke-all", asyncHandler(async (req, res) => {
    await revokeUserSessions(req.auth.userId);
    res.status(204).end();
  }));
  return router;
}