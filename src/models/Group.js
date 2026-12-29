import mongoose from "mongoose";

const groupSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  profilePictureAttachmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Attachment", default: null }
}, { timestamps: true, strict: "throw" });
groupSchema.index({ createdBy: 1, createdAt: -1 });
export const Group = mongoose.models.Group || mongoose.model("Group", groupSchema);