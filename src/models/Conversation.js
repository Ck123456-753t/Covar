import mongoose from "mongoose";

const conversationSchema = new mongoose.Schema({
  type: { type: String, enum: ["direct", "group"], required: true },
  title: { type: String, trim: true, maxlength: 120, default: null },
  groupId: { type: mongoose.Schema.Types.ObjectId, ref: "Group", default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  lastMessageAt: { type: Date, default: null },
  lastMessagePreview: { type: String, default: null, select: false },
  archivedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  pinnedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  disappearingSeconds: { type: Number, enum: [3600, 86400, 604800, null], default: null }
}, { timestamps: true, strict: "throw" });
conversationSchema.index({ lastMessageAt: -1 });
conversationSchema.index({ type: 1, createdBy: 1, createdAt: -1 });
export const Conversation = mongoose.models.Conversation
  || mongoose.model("Conversation", conversationSchema);