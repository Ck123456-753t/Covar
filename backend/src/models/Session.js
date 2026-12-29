import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    immutable: true,
    index: true
  },
  deviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Device",
    default: null,
    immutable: true
  },
  sessionIdHash: {
    type: String,
    required: true,
    unique: true,
    select: false,
    minlength: 64,
    maxlength: 64
  },
  expiresAt: {
    type: Date,
    required: true,
    index: true
  },
  revokedAt: {
    type: Date,
    default: null,
    index: true
  },
  lastSeenAt: {
    type: Date,
    default: Date.now
  },
  userAgent: {
    type: String,
    maxlength: 512,
    default: null
  },
  ipHash: {
    type: String,
    maxlength: 128,
    default: null
  }
}, {
  timestamps: true,
  strict: "throw"
});

sessionSchema.index({ sessionIdHash: 1 }, { unique: true });
sessionSchema.index({ userId: 1, revokedAt: 1, expiresAt: 1 });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session = mongoose.models.Session || mongoose.model("Session", sessionSchema);