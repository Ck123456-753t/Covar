import mongoose from "mongoose";

const securityEventSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
  type: { type: String, required: true, maxlength: 120 },
  ipHash: { type: String, maxlength: 128, default: null },
  userAgent: { type: String, maxlength: 512, default: null },
  metadata: { type: mongoose.Schema.Types.Mixed, default: null }
}, { timestamps: true, strict: "throw" });
securityEventSchema.index({ createdAt: -1 });
export const SecurityEvent = mongoose.models.SecurityEvent
  || mongoose.model("SecurityEvent", securityEventSchema);