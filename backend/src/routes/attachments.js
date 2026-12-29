import { Router } from "express";
import { z } from "zod";

import { Attachment } from "../models/Attachment.js";
import { requireAuth, requireConversationMember } from "../middleware/auth.js";
import { ApiError, asyncHandler } from "../utils/errors.js";
import { parseBody } from "../utils/validation.js";

const attachmentSchema = z.object({
  conversationId: z.string().regex(/^[a-f\d]{24}$/i),
  storageKey: z.string().trim().min(16).max(512),
  encryptedFileKey: z.string().min(1).max(4096),
  nonce: z.string().min(1).max(512),
  mimeType: z.string().trim().min(1).max(160),
  size: z.number().int().min(1).max(524288000),
  originalName: z.string().trim().min(1).max(255)
});

export function createAttachmentsRouter() {
  const router = Router();
  router.use(requireAuth);
  router.post("/", asyncHandler(async (req, res, next) => {
    const data = parseBody(attachmentSchema, req.body);
    req.params.conversationId = data.conversationId;
    await new Promise((resolve, reject) => requireConversationMember(req, res, (error) => error ? reject(error) : resolve()));
    const attachment = await Attachment.create({ ...data, ownerId: req.auth.userId });
    res.status(201).json({ attachment: { id: attachment._id.toString(), mimeType: attachment.mimeType, size: attachment.size, originalName: attachment.originalName, createdAt: attachment.createdAt } });
  }));
  router.get("/:id", asyncHandler(async (req, res) => {
    const attachment = await Attachment.findOne({ _id: req.params.id, ownerId: req.auth.userId }).select("mimeType size originalName nonce createdAt conversationId").lean();
    if (!attachment) throw new ApiError(404, "ATTACHMENT_NOT_FOUND", "Attachment not found.");
    res.set("Cache-Control", "no-store").json({ attachment });
  }));
  return router;
}