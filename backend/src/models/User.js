import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  firstName: {
    type: String,
    trim: true,
    required: true,
    minlength: 1,
    maxlength: 60
  },
  lastName: {
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength: 60
  },
  displayName: {
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength: 121
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    maxlength: 254
  },
  phone: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    maxlength: 16
  },
  passwordHash: {
    type: String,
    required: true,
    select: false
  },
  role: {
    type: String,
    enum: ["user", "admin"],
    default: "user",
    immutable: true
  },
  status: {
    type: String,
    enum: ["active", "suspended", "closed"],
    default: "active",
    index: true
  },
  lastSeenAt: {
    type: Date,
    default: null
  },
  avatarUrl: {
    type: String,
    default: null,
    maxlength: 2048
  }
}, {
  timestamps: true,
  strict: "throw"
});

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ phone: 1 }, { unique: true });
userSchema.index({ status: 1, createdAt: -1 });

export const User = mongoose.models.User || mongoose.model("User", userSchema);