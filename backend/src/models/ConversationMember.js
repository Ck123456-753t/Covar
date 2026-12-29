import mongoose from "mongoose";

const conversationMemberSchema = new mongoose.Schema({
  conversationId: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  role: { type: String, enum: ["member", "admin"], default: "member" },
  joinedAt: { type: Date, default: Date.now },
  leftAt: { type: Date, default: null },
  lastReadAt: { type: Date, default: null },
  mutedUntil: { type: Date, default: null }
}, { timestamps: true, strict: "throw" });
conversationMemberSchema.index({ conversationId: 1, userId: 1 }, { unique: true });
conversationMemberSchema.index({ userId: 1, leftAt: 1, updatedAt: -1 });
export const ConversationMember = mongoose.models.ConversationMember
  || mongoose.model("ConversationMember", conversationMemberSchema);