import { Server } from "socket.io";

import { Session } from "../models/Session.js";
import { ConversationMember } from "../models/ConversationMember.js";
import { Message } from "../models/Message.js";
import { User } from "../models/User.js";
import { hashSessionId } from "../security/session.js";

function room(conversationId) { return `conversation:${conversationId}`; }

export function attachSocketServer(httpServer, { config, getDatabaseStatus }) {
  const io = new Server(httpServer, {
    cors: { origin: config.clientOrigins, credentials: true },
    transports: ["websocket", "polling"]
  });

  io.use(async (socket, next) => {
    try {
      if (getDatabaseStatus() !== "connected") return next(new Error("DATABASE_UNAVAILABLE"));
      const cookie = socket.handshake.headers.cookie || "";
      const match = cookie.match(new RegExp(`${config.sessionCookieName}=([^;]+)`));
      if (!match) return next(new Error("AUTHENTICATION_REQUIRED"));
      const signedCookie = decodeURIComponent(match[1]);
      const sessionId = signedCookie.startsWith("s:")
        ? signedCookie.slice(2).split(".")[0]
        : signedCookie;
      const session = await Session.findOne({ sessionIdHash: hashSessionId(sessionId), revokedAt: null, expiresAt: { $gt: new Date() } }).lean();
      if (!session) return next(new Error("SESSION_REVOKED"));
      const user = await User.findOne({ _id: session.userId, status: "active" }).lean();
      if (!user) return next(new Error("ACCOUNT_UNAVAILABLE"));
      socket.data.auth = { userId: user._id, deviceId: session.deviceId };
      next();
    } catch { next(new Error("AUTHENTICATION_FAILED")); }
  });

  io.on("connection", (socket) => {
    const userId = socket.data.auth.userId;
    socket.join(`user:${userId}`);
    socket.on("conversation:join", async ({ conversationId } = {}, acknowledge = () => {}) => {
      const membership = await ConversationMember.findOne({ conversationId, userId, leftAt: null }).lean();
      if (!membership) return acknowledge({ ok: false, error: "CONVERSATION_ACCESS_DENIED" });
      socket.join(room(conversationId));
      acknowledge({ ok: true, conversationId });
    });
    socket.on("conversation:leave", ({ conversationId } = {}, acknowledge = () => {}) => {
      socket.leave(room(conversationId));
      acknowledge({ ok: true });
    });
    socket.on("message:send", async ({ conversationId, messageId } = {}, acknowledge = () => {}) => {
      const membership = await ConversationMember.findOne({ conversationId, userId, leftAt: null }).lean();
      if (!membership) return acknowledge({ ok: false, error: "CONVERSATION_ACCESS_DENIED" });
      const message = await Message.findOne({ _id: messageId, conversationId, senderId: userId }).lean();
      if (!message) return acknowledge({ ok: false, error: "MESSAGE_NOT_FOUND" });
      const recipients = await ConversationMember.find({ conversationId, userId: { $ne: userId }, leftAt: null }).select("userId").lean();
      const deliveredAt = new Date();
      const deliveredUserIds = recipients
        .filter(({ userId: recipientId }) => io.sockets.adapter.rooms.has(`user:${recipientId}`))
        .map(({ userId: recipientId }) => recipientId);
      if (deliveredUserIds.length) {
        await Message.updateOne({ _id: message._id }, { $push: { $each: deliveredUserIds.map((recipientId) => ({ userId: recipientId, at: deliveredAt })) } });
      }
      io.to(room(conversationId)).emit("message:accepted", { messageId: message._id.toString(), conversationId, delivery: "server_accepted", deliveredUserIds: deliveredUserIds.map((id) => id.toString()) });
      acknowledge({ ok: true, messageId: message._id.toString(), recipientCount: recipients.length, deliveredCount: deliveredUserIds.length, delivery: deliveredUserIds.length ? "recipient_connected" : recipients.length ? "queued_for_recipients" : "no_recipients" });
    });
    socket.on("typing:start", async ({ conversationId } = {}) => {
      if (await ConversationMember.exists({ conversationId, userId, leftAt: null })) socket.to(room(conversationId)).emit("typing:start", { conversationId, userId: userId.toString() });
    });
    socket.on("typing:stop", async ({ conversationId } = {}) => {
      if (await ConversationMember.exists({ conversationId, userId, leftAt: null })) socket.to(room(conversationId)).emit("typing:stop", { conversationId, userId: userId.toString() });
    });
    socket.on("presence:subscribe", async ({ userIds } = {}, acknowledge = () => {}) => {
      const ids = Array.isArray(userIds) ? userIds.slice(0, 100) : [];
      const users = await User.find({ _id: { $in: ids } }).select("_id lastSeenAt").lean();
      acknowledge({ ok: true, users: users.map((user) => ({ userId: user._id.toString(), online: io.sockets.adapter.rooms.has(`user:${user._id}`), lastSeenAt: user.lastSeenAt })) });
    });
    socket.on("disconnect", () => {
      User.updateOne({ _id: userId }, { $set: { lastSeenAt: new Date() } }).catch(() => {});
    });
  });
  return io;
}