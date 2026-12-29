import { Router } from "express";
import { z } from "zod";

import { Contact } from "../models/Contact.js";
import { ContactRequest } from "../models/ContactRequest.js";
import { Notification } from "../models/Notification.js";
import { BlockedUser } from "../models/BlockedUser.js";
import { User } from "../models/User.js";
import { requireAuth } from "../middleware/auth.js";
import { ApiError, asyncHandler } from "../utils/errors.js";
import { normalizeEmail } from "../utils/normalize.js";
import { parseBody } from "../utils/validation.js";

const requestSchema = z.object({ email: z.string().trim().email().max(254) });
const nicknameSchema = z.object({ nickname: z.string().trim().min(1).max(80).nullable() });

export function createContactsRouter() {
  const router = Router();
  router.use(requireAuth);
  router.get("/", asyncHandler(async (req, res) => {
    const contacts = await Contact.find({ ownerId: req.auth.userId }).populate("contactId", "firstName lastName displayName email phone avatarUrl lastSeenAt").sort({ createdAt: -1 }).lean();
    res.set("Cache-Control", "no-store").json({ contacts });
  }));
  router.post("/requests", asyncHandler(async (req, res) => {
    const data = parseBody(requestSchema, req.body);
    const recipient = await User.findOne({ email: normalizeEmail(data.email), status: "active" });
    if (!recipient) throw new ApiError(404, "USER_NOT_FOUND", "No active account matches that email.");
    if (recipient._id.equals(req.auth.userId)) throw new ApiError(400, "SELF_CONTACT_REQUEST", "You cannot add yourself.");
    const existing = await ContactRequest.findOne({ senderId: req.auth.userId, recipientId: recipient._id, status: "pending" });
    if (existing) throw new ApiError(409, "REQUEST_ALREADY_PENDING", "A request is already pending.");
    const request = await ContactRequest.findOneAndUpdate(
      { senderId: req.auth.userId, recipientId: recipient._id },
      { $set: { status: "pending", respondedAt: null } },
      { upsert: true, new: true, runValidators: true }
    );
    await Notification.create({ userId: recipient._id, type: "contact_request", title: "New contact request", body: `${req.auth.user.displayName} wants to connect.`, resourceId: request._id });
    res.status(201).json({ request: { id: request._id.toString(), status: request.status } });
  }));
  router.get("/requests", asyncHandler(async (req, res) => {
    const [received, sent] = await Promise.all([
      ContactRequest.find({ recipientId: req.auth.userId, status: "pending" }).populate("senderId", "displayName email phone avatarUrl").sort({ createdAt: -1 }).lean(),
      ContactRequest.find({ senderId: req.auth.userId, status: "pending" }).populate("recipientId", "displayName email phone avatarUrl").sort({ createdAt: -1 }).lean()
    ]);
    res.set("Cache-Control", "no-store").json({ received, sent });
  }));
  router.post("/requests/:id/accept", asyncHandler(async (req, res) => {
    const request = await ContactRequest.findOneAndUpdate({ _id: req.params.id, recipientId: req.auth.userId, status: "pending" }, { $set: { status: "accepted", respondedAt: new Date() } }, { new: true });
    if (!request) throw new ApiError(404, "REQUEST_NOT_FOUND", "Request not found.");
    await Promise.all([
      Contact.updateOne({ ownerId: req.auth.userId, contactId: request.senderId }, { $setOnInsert: { ownerId: req.auth.userId, contactId: request.senderId } }, { upsert: true }),
      Contact.updateOne({ ownerId: request.senderId, contactId: req.auth.userId }, { $setOnInsert: { ownerId: request.senderId, contactId: req.auth.userId } }, { upsert: true })
    ]);
    res.json({ status: "accepted" });
  }));
  router.post("/requests/:id/decline", asyncHandler(async (req, res) => {
    const request = await ContactRequest.findOneAndUpdate({ _id: req.params.id, recipientId: req.auth.userId, status: "pending" }, { $set: { status: "declined", respondedAt: new Date() } }, { new: true });
    if (!request) throw new ApiError(404, "REQUEST_NOT_FOUND", "Request not found.");
    res.json({ status: "declined" });
  }));
  router.patch("/:id", asyncHandler(async (req, res) => {
    const data = parseBody(nicknameSchema, req.body);
    const contact = await Contact.findOneAndUpdate({ _id: req.params.id, ownerId: req.auth.userId }, { $set: { nickname: data.nickname } }, { new: true });
    if (!contact) throw new ApiError(404, "CONTACT_NOT_FOUND", "Contact not found.");
    res.json({ contact });
  }));
  router.delete("/:id", asyncHandler(async (req, res) => {
    const result = await Contact.deleteOne({ _id: req.params.id, ownerId: req.auth.userId });
    if (!result.deletedCount) throw new ApiError(404, "CONTACT_NOT_FOUND", "Contact not found.");
    res.status(204).end();
  }));
  router.post("/:id/block", asyncHandler(async (req, res) => {
    const contact = await Contact.findOne({ _id: req.params.id, ownerId: req.auth.userId }).lean();
    if (!contact) throw new ApiError(404, "CONTACT_NOT_FOUND", "Contact not found.");
    await BlockedUser.updateOne({ ownerId: req.auth.userId, blockedUserId: contact.contactId }, { $set: { ownerId: req.auth.userId, blockedUserId: contact.contactId } }, { upsert: true });
    await Contact.updateOne({ _id: contact._id }, { $set: { blocked: true } });
    res.json({ blocked: true });
  }));
  router.delete("/:id/block", asyncHandler(async (req, res) => {
    const contact = await Contact.findOne({ _id: req.params.id, ownerId: req.auth.userId }).lean();
    if (!contact) throw new ApiError(404, "CONTACT_NOT_FOUND", "Contact not found.");
    await BlockedUser.deleteOne({ ownerId: req.auth.userId, blockedUserId: contact.contactId });
    await Contact.updateOne({ _id: contact._id }, { $set: { blocked: false } });
    res.json({ blocked: false });
  }));
  return router;
}