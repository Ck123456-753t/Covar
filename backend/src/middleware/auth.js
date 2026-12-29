import { ApiError, asyncHandler, databaseRequired } from "../utils/errors.js";
import { Session } from "../models/Session.js";
import { User } from "../models/User.js";
import { hashSessionId } from "../security/session.js";
import { ConversationMember } from "../models/ConversationMember.js";

export function requireDatabase(getDatabaseStatus) {
  return (_req, _res, next) => {
    try {
      databaseRequired(getDatabaseStatus);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export const requireAuth = asyncHandler(async (req, _res, next) => {
  if (!req.session?.userId) {
    throw new ApiError(401, "AUTHENTICATION_REQUIRED", "Sign in to continue.");
  }
  const session = await Session.findOne({
    sessionIdHash: hashSessionId(req.sessionID),
    userId: req.session.userId,
    revokedAt: null,
    expiresAt: { $gt: new Date() }
  }).select("userId deviceId expiresAt").lean();
  if (!session) {
    req.session.destroy(() => {});
    throw new ApiError(401, "SESSION_REVOKED", "Your session is no longer active.");
  }
  const user = await User.findOne({ _id: session.userId, status: "active" });
  if (!user) throw new ApiError(401, "ACCOUNT_UNAVAILABLE", "This account is not active.");
  req.auth = { user, userId: user._id, deviceId: session.deviceId, session };
  next();
});

export function requireRole(role) {
  return (req, _res, next) => {
    if (req.auth?.user?.role !== role) {
      next(new ApiError(403, "FORBIDDEN", "You do not have permission to perform this action."));
      return;
    }
    next();
  };
}

export async function getMembership(conversationId, userId) {
  return ConversationMember.findOne({ conversationId, userId, leftAt: null });
}

export const requireConversationMember = asyncHandler(async (req, _res, next) => {
  const membership = await getMembership(req.params.conversationId || req.params.id, req.auth.userId);
  if (!membership) throw new ApiError(403, "CONVERSATION_ACCESS_DENIED", "You are not a member of this conversation.");
  req.membership = membership;
  next();
});

export function csrfProtection(req, _res, next) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) return next();
  if (/\/api\/v1\/auth\/(login|register|recovery)$/.test(req.originalUrl)) return next();
  const token = req.get("x-csrf-token");
  if (!token || token !== req.session?.csrfToken) {
    next(new ApiError(403, "CSRF_TOKEN_INVALID", "A valid CSRF token is required."));
    return;
  }
  next();
}