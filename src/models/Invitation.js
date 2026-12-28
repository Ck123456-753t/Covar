import mongoose from "mongoose";

const invitationSchema = new mongoose.Schema({
  tokenHash: {
    type: String,
    required: true,
    unique: true,
    select: false,
    minlength: 64,
    maxlength: 64
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    immutable: true
  },
  status: {
    type: String,
    enum: ["pending", "redeemed", "revoked"],
    default: "pending",
    index: true
  },
  expiresAt: {
    type: Date,
    required: true,
    index: true
  },
  redeemedAt: {
    type: Date,
    default: null
  },
  redeemedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null
  },
  revokedAt: {
    type: Date,
    default: null
  },
  revokedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null
  }
}, {
  timestamps: true,
  strict: "throw"
});

invitationSchema.index({ tokenHash: 1 }, { unique: true });
invitationSchema.index({ createdBy: 1, createdAt: -1 });
invitationSchema.index({ status: 1, expiresAt: 1 });

export const Invitation = mongoose.models.Invitation
  || mongoose.model("Invitation", invitationSchema);