import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";

import { Conversation } from "../models/Conversation.js";
import { ConversationMember } from "../models/ConversationMember.js";
import { Contact } from "../models/Contact.js";
import { Message } from "../models/Message.js";
import { requireAuth, requireConversationMember } from "../middleware/auth.js";
import { ApiError, asyncHandler, publicMessage } from "../utils/errors.js";
import { messageSchema, parseBody } from "../utils/validation.js";

const conversationSchema = z.object({
  type: z.enum(["direct", "group"]).default("direct"),
  participantId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  title: z.string().trim().min(1).max(120).optional(),
  memberIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(100).optional(),
  groupId: z.string().regex(/^[a-f\d]{24}$/i).optional()
});
const updateMessageSchema = z.object({ ciphertext: z.string().min(1).max(200000), nonce: z.string().min(1).max(512), protocolMetadata: z.record(z.string(), z.unknown()) });
const reactionSchema = z.object({ emoji: z.string().trim().min(1).max(32) });

function objectId(value, field = "id") {
  if (!mongoose.isValidObjectId(value)) throw new ApiError(400, "INVALID_ID", `Invalid ${field}.`);
  return new mongoose.Types.ObjectId(value);
}

function publicConversation(conversation, membership) {
  return {
    id: conversation._id.toString(),
    type: conversation.type,
    title: conversation.title,
    groupId: conversation.groupId?.toString() || null,
    createdBy: conversation.createdBy.toString(),
    lastMessageAt: conversation.lastMessageAt,
    pinned: conversation.pinnedBy?.some((id) => id.toString() === membership.userId.toString()) || false,
    archived: conversation.archivedBy?.some((id) => id.toString() === membership.userId.toString()) || false,
    disappearingSeconds: conversation.disappearingSeconds || 0,
    role: membership.role
  };
}

export function createConversationsRouter() {
  const router = Router();
  router.use(requireAuth);

  router.get("/", asyncHandler(async (req, res) => {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit || "30", 10) || 30, 1), 50);
    const query = { userId: req.auth.userId, leftAt: null };
    if (req.query.cursor && mongoose.isValidObjectId(req.query.cursor)) query._id = { $lt: req.query.cursor };
    const memberships = await ConversationMember.find(query).sort({ _id: -1 }).limit(limit + 1).lean();
    const hasNext = memberships.length > limit;
    const page = memberships.slice(0, limit);
    const conversations = await Conversation.find({ _id: { $in: page.map((membership) => membership.conversationId) } }).lean();
    const byId = new Map(conversations.map((conversation) => [conversation._id.toString(), conversation]));
    res.set("Cache-Control", "no-store").json({
      conversations: page.map((membership) => {
        const conversation = byId.get(membership.conversationId.toString());
        return conversation ? publicConversation(conversation, { ...membership, userId: req.auth.userId }) : null;
      }).filter(Boolean),
      nextCursor: hasNext ? page.at(-1)._id.toString() : null
    });
  }));

  router.get("/search", asyncHandler(async (req, res) => {
    const query = String(req.query.q || "").trim();
    if (query.length < 2) return res.json({ conversations: [], messages: [] });
    const memberships = await ConversationMember.find({ userId: req.auth.userId, leftAt: null }).select("conversationId").lean();
    const conversationIds = memberships.map(({ conversationId }) => conversationId);
    const [conversations, messages] = await Promise.all([
      Conversation.find({ _id: { $in: conversationIds }, $or: [{ title: { $regex: query, $options: "i" } }] }).limit(30).lean(),
      Message.find({ conversationId: { $in: conversationIds }, ciphertext: { $regex: query, $options: "i" } }).select("conversationId senderId createdAt").sort({ createdAt: -1 }).limit(30).lean()
    ]);
    res.set("Cache-Control", "no-store").json({ conversations, messages });
  }));

  router.post("/", asyncHandler(async (req, res) => {
    const data = parseBody(conversationSchema, req.body);
    const participantIds = data.type === "direct"
      ? [req.auth.userId, objectId(data.participantId, "participantId")]
      : [req.auth.userId, ...(data.memberIds || []).map((id) => objectId(id, "memberId"))];
    if (data.type === "direct" && participantIds[0].equals(participantIds[1])) throw new ApiError(400, "INVALID_PARTICIPANT", "A conversation needs another participant.");
    if (data.type === "direct") {
      const existingMemberships = await ConversationMember.aggregate([
        { $match: { userId: { $in: participantIds }, leftAt: null } },
        { $group: { _id: "$conversationId", users: { $addToSet: "$userId" }, count: { $sum: 1 } } },
        { $match: { count: 2 } }
      ]);
      const existing = existingMemberships.find((candidate) => candidate.users.every((id) => participantIds.some((participant) => participant.equals(id))));
      if (existing) {
        const conversation = await Conversation.findById(existing._id).lean();
        return res.status(200).json({ conversation: publicConversation(conversation, { userId: req.auth.userId, role: "member" }) });
      }
    }
    const conversation = await Conversation.create({ type: data.type, title: data.title || null, groupId: data.groupId || null, createdBy: req.auth.userId });
    await ConversationMember.insertMany(participantIds.map((userId, index) => ({ conversationId: conversation._id, userId, role: index === 0 ? "admin" : "member" })));
    res.status(201).json({ conversation: publicConversation(conversation, { userId: req.auth.userId, role: "admin" }) });
  }));

  router.get("/:conversationId/messages", requireConversationMember, asyncHandler(async (req, res) => {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit || "40", 10) || 40, 1), 100);
    const query = { conversationId: objectId(req.params.conversationId, "conversationId") };
    if (req.query.cursor && mongoose.isValidObjectId(req.query.cursor)) query._id = { $lt: req.query.cursor };
    const messages = await Message.find(query).sort({ _id: -1 }).limit(limit + 1).lean();
    const hasNext = messages.length > limit;
    const page = messages.slice(0, limit).reverse();
    res.set("Cache-Control", "no-store").json({ messages: page.map(publicMessage), nextCursor: hasNext ? messages[limit]._id.toString() : null });
  }));

  router.post("/:conversationId/messages", requireConversationMember, asyncHandler(async (req, res) => {
    const data = parseBody(messageSchema, req.body);
    const disappearingSeconds = data.disappearingSeconds || 0;
    const message = await Message.create({
      conversationId: objectId(req.params.conversationId, "conversationId"),
      senderId: req.auth.userId,
      senderDeviceId: req.auth.deviceId || null,
      ciphertext: data.ciphertext,
      nonce: data.nonce,
      protocolMetadata: data.protocolMetadata,
      kind: data.kind,
      replyToMessageId: data.replyToMessageId || null,
      expiresAt: disappearingSeconds ? new Date(Date.now() + disappearingSeconds * 1000) : null
    });
    await Conversation.updateOne({ _id: req.params.conversationId }, { $set: { lastMessageAt: message.createdAt } });
    res.status(201).json({ accepted: true, message: publicMessage(message), delivery: "server_accepted" });
  }));

  router.patch("/:conversationId/messages/:messageId", requireConversationMember, asyncHandler(async (req, res) => {
    const data = parseBody(updateMessageSchema, req.body);
    const message = await Message.findOneAndUpdate({ _id: objectId(req.params.messageId, "messageId"), conversationId: req.params.conversationId, senderId: req.auth.userId, deletedAt: null }, { $set: { ...data, editedAt: new Date() } }, { new: true, runValidators: true });
    if (!message) throw new ApiError(404, "MESSAGE_NOT_FOUND", "Message not found or cannot be edited.");
    res.json({ message: publicMessage(message) });
  }));

  router.delete("/:conversationId/messages/:messageId", requireConversationMember, asyncHandler(async (req, res) => {
    const message = await Message.findOneAndUpdate({ _id: objectId(req.params.messageId, "messageId"), conversationId: req.params.conversationId, senderId: req.auth.userId, deletedAt: null }, { $set: { deletedAt: new Date(), ciphertext: "", nonce: "", protocolMetadata: {} } }, { new: true });
    if (!message) throw new ApiError(404, "MESSAGE_NOT_FOUND", "Message not found or cannot be deleted.");
    res.json({ deleted: true, message: publicMessage(message) });
  }));

  router.post("/:conversationId/messages/:messageId/reactions", requireConversationMember, asyncHandler(async (req, res) => {
    const data = parseBody(reactionSchema, req.body);
    const message = await Message.findOne({ _id: objectId(req.params.messageId, "messageId"), conversationId: req.params.conversationId });
    if (!message) throw new ApiError(404, "MESSAGE_NOT_FOUND", "Message not found.");
    message.reactions = (message.reactions || []).filter((reaction) => reaction.userId.toString() !== req.auth.userId.toString());
    message.reactions.push({ userId: req.auth.userId, emoji: data.emoji, at: new Date() });
    await message.save();
    res.json({ reactions: message.reactions });
  }));

  router.post("/:conversationId/read", requireConversationMember, asyncHandler(async (req, res) => {
    await ConversationMember.updateOne({ _id: req.membership._id }, { $set: { lastReadAt: new Date() } });
    await Message.updateMany({ conversationId: req.params.conversationId, senderId: { $ne: req.auth.userId }, "readBy.userId": { $ne: req.auth.userId } }, { $push: { readBy: { userId: req.auth.userId, at: new Date() } } });
    res.json({ read: true });
  }));

  router.post("/:conversationId/pin", requireConversationMember, asyncHandler(async (req, res) => {
    await Conversation.updateOne({ _id: req.params.conversationId }, { $addToSet: { pinnedBy: req.auth.userId } });
    res.json({ pinned: true });
  }));
  router.delete("/:conversationId/pin", requireConversationMember, asyncHandler(async (req, res) => {
    await Conversation.updateOne({ _id: req.params.conversationId }, { $pull: { pinnedBy: req.auth.userId } });
    res.json({ pinned: false });
  }));
  router.post("/:conversationId/archive", requireConversationMember, asyncHandler(async (req, res) => {
    await Conversation.updateOne({ _id: req.params.conversationId }, { $addToSet: { archivedBy: req.auth.userId } });
    res.json({ archived: true });
  }));
  router.delete("/:conversationId/archive", requireConversationMember, asyncHandler(async (req, res) => {
    await Conversation.updateOne({ _id: req.params.conversationId }, { $pull: { archivedBy: req.auth.userId } });
    res.json({ archived: false });
  }));
  router.patch("/:conversationId/disappearing", requireConversationMember, asyncHandler(async (req, res) => {
    const value = Number(req.body?.seconds || 0);
    if (![0, 3600, 86400, 604800].includes(value)) throw new ApiError(400, "INVALID_DISAPPEARING_SETTING", "Choose 1 hour, 24 hours, 7 days, or never.");
    await Conversation.updateOne({ _id: req.params.conversationId }, { $set: { disappearingSeconds: value || null } });
    res.json({ disappearingSeconds: value });
  }));
  return router;
}