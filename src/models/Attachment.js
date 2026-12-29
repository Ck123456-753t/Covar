import mongoose from "mongoose";

const attachmentSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  conversationId: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", required: true, index: true },
  storageKey: { type: String, required: true, unique: true, select: false },
  encryptedFileKey: { type: String, required: true, select: false, maxlength: 4096 },
  nonce: { type: String, required: true, maxlength: 512 },
  mimeType: { type: String, required: true, maxlength: 160 },
  size: { type: Number, required: true, min: 1, max: 524288000 },
  originalName: { type: String, required: true, maxlength: 255 },
  expiresAt: { type: Date, default: null, index: true }
}, { timestamps: true, strict: "throw" });
attachmentSchema.index({ conversationId: 1, createdAt: -1 });
export const Attachment = mongoose.models.Attachment || mongoose.model("Attachment", attachmentSchema);