export class ApiError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

export function databaseRequired(getDatabaseStatus) {
  if (getDatabaseStatus() !== "connected") {
    throw new ApiError(503, "DATABASE_UNAVAILABLE", "This feature requires the database to be connected.");
  }
}

export function safeUser(user) {
  return {
    id: user._id.toString(),
    firstName: user.firstName,
    lastName: user.lastName,
    displayName: user.displayName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    avatarUrl: user.avatarUrl || null,
    lastSeenAt: user.lastSeenAt || null,
    createdAt: user.createdAt
  };
}

export function publicMessage(message) {
  return {
    id: message._id.toString(),
    conversationId: message.conversationId.toString(),
    senderId: message.senderId.toString(),
    senderDeviceId: message.senderDeviceId?.toString() || null,
    ciphertext: message.ciphertext,
    nonce: message.nonce,
    protocolMetadata: message.protocolMetadata,
    kind: message.kind,
    replyToMessageId: message.replyToMessageId?.toString() || null,
    editedAt: message.editedAt || null,
    deletedAt: message.deletedAt || null,
    deliveredTo: message.deliveredTo || [],
    readBy: message.readBy || [],
    reactions: message.reactions || [],
    createdAt: message.createdAt
  };
}