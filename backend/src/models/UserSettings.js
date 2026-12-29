import mongoose from "mongoose";

const userSettingsSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  theme: { type: String, enum: ["system", "light", "dark"], default: "system" },
  readReceipts: { type: Boolean, default: true },
  onlineStatus: { type: Boolean, default: true },
  typingIndicators: { type: Boolean, default: true },
  pushNotifications: { type: Boolean, default: true },
  securityNotifications: { type: Boolean, default: true },
  showProfileToContacts: { type: Boolean, default: true }
}, { timestamps: true, strict: "throw" });

export const UserSettings = mongoose.models.UserSettings
  || mongoose.model("UserSettings", userSettingsSchema);