import { Router } from "express";

import { ConversationMember } from "../models/ConversationMember.js";
import { Message } from "../models/Message.js";
import { Conversation } from "../models/Conversation.js";
import { requireAuth } from "../middleware/auth.js";
import { ApiError, asyncHandler, publicMessage } from "../utils/errors.js";
import { messageSchema, parseBody } from "../utils/validation.js";

export function createMessagesRouter() {
  const router = Router();
  router.use(requireAuth);
  router.post("/", asyncHandler(async (req, res) => {
    const conversationId = req.body?.conversationId;
    const membership = await ConversationMember.findOne({ conversationId, userId: req.auth.userId, leftAt: null });
    if (!membership) throw new ApiError(403, "CONVERSATION_ACCESS_DENIED", "You are not a member of this conversation.");
    const data = parseBody(messageSchema, req.body);
    const disappearingSeconds = data.disappearingSeconds || 0;
    const message = await Message.create({ conversationId, senderId: req.auth.userId, senderDeviceId: req.auth.deviceId || null, ciphertext: data.ciphertext, nonce: data.nonce, protocolMetadata: data.protocolMetadata, kind: data.kind, replyToMessageId: data.replyToMessageId || null, expiresAt: disappearingSeconds ? new Date(Date.now() + disappearingSeconds * 1000) : null });
    await Conversation.updateOne({ _id: conversationId }, { $set: { lastMessageAt: message.createdAt } });
    res.status(201).json({ accepted: true, message: publicMessage(message), delivery: "server_accepted" });
  }));
  return router;
}