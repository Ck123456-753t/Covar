import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    minlength: 3,
    maxlength: 32,
    match: /^[a-z0-9_]+$/
  },
  displayName: {
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength: 80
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
  }
}, {
  timestamps: true,
  strict: "throw"
});

userSchema.index({ username: 1 }, { unique: true });
userSchema.index({ status: 1, createdAt: -1 });

export const User = mongoose.models.User || mongoose.model("User", userSchema);