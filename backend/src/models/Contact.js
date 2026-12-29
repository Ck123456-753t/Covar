import mongoose from "mongoose";

const contactSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  contactId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  nickname: { type: String, trim: true, maxlength: 80, default: null },
  blocked: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
}, { strict: "throw", timestamps: false });
contactSchema.index({ ownerId: 1, contactId: 1 }, { unique: true });
contactSchema.index({ ownerId: 1, createdAt: -1 });
export const Contact = mongoose.models.Contact || mongoose.model("Contact", contactSchema);