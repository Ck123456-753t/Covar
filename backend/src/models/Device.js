import mongoose from "mongoose";

const deviceSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  platform: { type: String, trim: true, maxlength: 80, default: "web" },
  identityKey: { type: String, required: true, select: false, maxlength: 4096 },
  signedPreKey: { type: String, required: true, select: false, maxlength: 4096 },
  fingerprint: { type: String, required: true, trim: true, maxlength: 256 },
  verifiedAt: { type: Date, default: null },
  revokedAt: { type: Date, default: null, index: true },
  lastSeenAt: { type: Date, default: Date.now }
}, { timestamps: true, strict: "throw" });

deviceSchema.index({ userId: 1, fingerprint: 1 }, { unique: true });
deviceSchema.index({ userId: 1, revokedAt: 1, lastSeenAt: -1 });

export const Device = mongoose.models.Device || mongoose.model("Device", deviceSchema);