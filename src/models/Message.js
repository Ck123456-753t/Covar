import mongoose from "mongoose";

const messageSchema = new mongoose.Schema({
  conversationId: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", required: true, index: true },
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  senderDeviceId: { type: mongoose.Schema.Types.ObjectId, ref: "Device", default: null },
  ciphertext: { type: String, required: true, maxlength: 200000 },
  nonce: { type: String, required: true, maxlength: 512 },
  protocolMetadata: { type: mongoose.Schema.Types.Mixed, required: true },
  kind: { type: String, enum: ["text", "voice", "photo", "video", "document"], default: "text" },
  replyToMessageId: { type: mongoose.Schema.Types.ObjectId, ref: "Message", default: null },
  editedAt: { type: Date, default: null },
  deletedAt: { type: Date, default: null },
  deliveredTo: [{ userId: mongoose.Schema.Types.ObjectId, at: Date }],
  readBy: [{ userId: mongoose.Schema.Types.ObjectId, at: Date }],
  reactions: [{ userId: mongoose.Schema.Types.ObjectId, emoji: String, at: Date }],
  expiresAt: { type: Date, default: null, index: true }
}, { timestamps: true, strict: "throw" });
messageSchema.index({ conversationId: 1, createdAt: -1 });
messageSchema.index({ conversationId: 1, _id: -1 });
messageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const Message = mongoose.models.Message || mongoose.model("Message", messageSchema);