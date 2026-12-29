import mongoose from "mongoose";

const contactRequestSchema = new mongoose.Schema({
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  recipientId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  status: { type: String, enum: ["pending", "accepted", "declined", "cancelled"], default: "pending", index: true },
  respondedAt: { type: Date, default: null }
}, { timestamps: true, strict: "throw" });
contactRequestSchema.index({ senderId: 1, recipientId: 1 }, { unique: true });
contactRequestSchema.index({ recipientId: 1, status: 1, createdAt: -1 });
export const ContactRequest = mongoose.models.ContactRequest
  || mongoose.model("ContactRequest", contactRequestSchema);