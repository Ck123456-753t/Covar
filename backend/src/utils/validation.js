import { z } from "zod";

const name = z.string().trim().min(1).max(60);
const password = z.string().min(12).max(256);

export const registrationSchema = z.object({
  firstName: name,
  lastName: name,
  email: z.string().trim().email().max(254),
  phoneCountryCode: z.string().trim().regex(/^\+[1-9]\d{0,3}$/).default("+254"),
  phoneNumber: z.string().trim().min(7).max(20),
  password,
  confirmPassword: password
}).strict().superRefine((value, context) => {
  if (value.password !== value.confirmPassword) {
    context.addIssue({ code: "custom", path: ["confirmPassword"], message: "Passwords do not match." });
  }
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password
});

export const recoverySchema = z.object({
  email: z.string().trim().email().max(254)
});

export const messageSchema = z.object({
  ciphertext: z.string().min(1).max(200000),
  nonce: z.string().min(1).max(512),
  protocolMetadata: z.record(z.string(), z.unknown()),
  kind: z.enum(["text", "voice", "photo", "video", "document"]).default("text"),
  replyToMessageId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
  disappearingSeconds: z.union([z.literal(3600), z.literal(86400), z.literal(604800), z.literal(0)]).optional()
});

export const profileSchema = z.object({
  firstName: name.optional(),
  lastName: name.optional(),
  avatarUrl: z.string().url().max(2048).nullable().optional()
}).strict();

export const settingsSchema = z.object({
  theme: z.enum(["system", "light", "dark"]).optional(),
  readReceipts: z.boolean().optional(),
  onlineStatus: z.boolean().optional(),
  typingIndicators: z.boolean().optional(),
  pushNotifications: z.boolean().optional(),
  securityNotifications: z.boolean().optional(),
  showProfileToContacts: z.boolean().optional()
}).strict();

export function parseBody(schema, body) {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const error = new Error("INVALID_REQUEST");
    error.status = 400;
    error.code = "INVALID_REQUEST";
    error.details = parsed.error.issues.map((issue) => ({ path: issue.path, message: issue.message }));
    throw error;
  }
  return parsed.data;
}