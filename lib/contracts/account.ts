/**
 * Zod contracts for family login: request bodies (strict) and response shapes for
 * signup, login, recovery, set-login, change-password and the devices list.
 */
import { z } from "zod";

const Email = z.string().trim().min(3).max(254).email();
const Password = z.string().min(1).max(200); // real rules live in passwordProblem()

export const SignupRequestSchema = z
  .object({
    familyName: z.string().trim().min(1).max(60),
    email: Email,
    password: Password,
  })
  .strict();

export const LoginRequestSchema = z
  .object({ email: z.string().trim().min(1).max(254), password: Password })
  .strict();

export const SetLoginRequestSchema = z
  .object({ email: Email, password: Password })
  .strict();

export const ChangePasswordRequestSchema = z
  .object({ currentPassword: Password, newPassword: Password })
  .strict();

export const RecoverRequestSchema = z
  .object({
    email: z.string().trim().min(1).max(254),
    recoveryCode: z.string().trim().min(1).max(120),
    newPassword: Password,
  })
  .strict();

export const LogoutAllRequestSchema = z
  .object({ keepCurrent: z.boolean().optional() })
  .strict();

export const EmptyRequestSchema = z.object({}).strict();

/** Signup / set-login / recover answer: the recovery code is shown to the family ONCE. */
export const RecoveryCodeResponseSchema = z.object({
  family: z.object({ id: z.string().min(1), name: z.string().min(1) }),
  recoveryCode: z.string().min(1),
});

export const LoginResponseSchema = z.object({
  family: z.object({ id: z.string().min(1), name: z.string().min(1) }),
});

export const FamilyDeviceSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  createdAt: z.string().min(1),
  lastUsedAt: z.string().min(1),
  current: z.boolean(),
});

export const FamilyDevicesResponseSchema = z.object({
  sessions: z.array(FamilyDeviceSchema),
});

export type RecoveryCodeResponse = z.infer<typeof RecoveryCodeResponseSchema>;
export type LoginResponse = z.infer<typeof LoginResponseSchema>;
export type FamilyDevice = z.infer<typeof FamilyDeviceSchema>;
