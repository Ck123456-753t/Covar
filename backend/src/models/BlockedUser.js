import mongoose from "mongoose";

const blockedUserSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  blockedUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  reason: { type: String, maxlength: 240, default: null }
}, { timestamps: true, strict: "throw" });
blockedUserSchema.index({ ownerId: 1, blockedUserId: 1 }, { unique: true });
export const BlockedUser = mongoose.models.BlockedUser || mongoose.model("BlockedUser", blockedUserSchema);