import { Router } from "express";
import { z } from "zod";

import { Group } from "../models/Group.js";
import { GroupMember } from "../models/GroupMember.js";
import { Conversation } from "../models/Conversation.js";
import { ConversationMember } from "../models/ConversationMember.js";
import { User } from "../models/User.js";
import { requireAuth } from "../middleware/auth.js";
import { ApiError, asyncHandler } from "../utils/errors.js";
import { parseBody } from "../utils/validation.js";

const groupSchema = z.object({ name: z.string().trim().min(1).max(120), memberIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(100).default([]) });
const memberSchema = z.object({ userId: z.string().regex(/^[a-f\d]{24}$/i) });

export function createGroupsRouter() {
  const router = Router();
  router.use(requireAuth);
  router.get("/", asyncHandler(async (req, res) => {
    const memberships = await GroupMember.find({ userId: req.auth.userId, removedAt: null }).populate("groupId").lean();
    res.set("Cache-Control", "no-store").json({ groups: memberships.map(({ groupId, role, joinedAt }) => ({ ...groupId, id: groupId._id.toString(), role, joinedAt })) });
  }));
  router.post("/", asyncHandler(async (req, res) => {
    const data = parseBody(groupSchema, req.body);
    const memberIds = [...new Set([req.auth.userId.toString(), ...data.memberIds])];
    const activeCount = await User.countDocuments({ _id: { $in: memberIds }, status: "active" });
    if (activeCount !== memberIds.length) throw new ApiError(400, "INVALID_GROUP_MEMBER", "One or more members are unavailable.");
    const group = await Group.create({ name: data.name, createdBy: req.auth.userId });
    const conversation = await Conversation.create({ type: "group", title: group.name, groupId: group._id, createdBy: req.auth.userId });
    await Promise.all([
      GroupMember.insertMany(memberIds.map((userId) => ({ groupId: group._id, userId, role: userId === req.auth.userId.toString() ? "admin" : "member" }))),
      ConversationMember.insertMany(memberIds.map((userId) => ({ conversationId: conversation._id, userId, role: userId === req.auth.userId.toString() ? "admin" : "member" })))
    ]);
    res.status(201).json({ group: { id: group._id.toString(), name: group.name, conversationId: conversation._id.toString() } });
  }));
  router.get("/:id", asyncHandler(async (req, res) => {
    const membership = await GroupMember.findOne({ groupId: req.params.id, userId: req.auth.userId, removedAt: null });
    if (!membership) throw new ApiError(403, "GROUP_ACCESS_DENIED", "You are not a member of this group.");
    const group = await Group.findById(req.params.id).lean();
    const members = await GroupMember.find({ groupId: req.params.id, removedAt: null }).populate("userId", "displayName firstName lastName avatarUrl").lean();
    res.set("Cache-Control", "no-store").json({ group, members });
  }));
  router.post("/:id/members", asyncHandler(async (req, res) => {
    const data = parseBody(memberSchema, req.body);
    const admin = await GroupMember.findOne({ groupId: req.params.id, userId: req.auth.userId, role: "admin", removedAt: null });
    if (!admin) throw new ApiError(403, "GROUP_ADMIN_REQUIRED", "Only group administrators can manage membership.");
    const user = await User.findOne({ _id: data.userId, status: "active" });
    if (!user) throw new ApiError(404, "USER_NOT_FOUND", "User not found.");
    const membership = await GroupMember.findOneAndUpdate({ groupId: req.params.id, userId: data.userId }, { $set: { role: "member", removedAt: null } }, { upsert: true, new: true });
    const conversation = await Conversation.findOne({ groupId: req.params.id });
    if (conversation) await ConversationMember.findOneAndUpdate({ conversationId: conversation._id, userId: data.userId }, { $set: { role: "member", leftAt: null } }, { upsert: true });
    res.status(201).json({ membership });
  }));
  router.delete("/:id/members/:userId", asyncHandler(async (req, res) => {
    const admin = await GroupMember.findOne({ groupId: req.params.id, userId: req.auth.userId, role: "admin", removedAt: null });
    if (!admin) throw new ApiError(403, "GROUP_ADMIN_REQUIRED", "Only group administrators can manage membership.");
    if (req.params.userId === req.auth.userId.toString()) throw new ApiError(400, "INVALID_GROUP_MEMBER", "Transfer administration before removing yourself.");
    await GroupMember.updateOne({ groupId: req.params.id, userId: req.params.userId }, { $set: { removedAt: new Date() } });
    const conversation = await Conversation.findOne({ groupId: req.params.id });
    if (conversation) await ConversationMember.updateOne({ conversationId: conversation._id, userId: req.params.userId }, { $set: { leftAt: new Date() } });
    res.status(204).end();
  }));
  return router;
}