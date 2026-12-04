import { z } from 'zod';

// FR-052: minimum 8 characters, no composition rules. Forcing upper/digit/symbol pushes
// people toward predictable variants without making guessing harder.
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 100;

export const Password = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);

/**
 * Email only. a2matex-be accepted an `account` field matching either; without public
 * registration the username is not user-chosen, so it is not what they remember (FR-006).
 */
export const LoginInput = z
  .object({
    email: z.email(),
    // No length rule at the login door: it would leak the password policy and reject a
    // still-valid older password.
    password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  })
  .strict();

export const LoginOutput = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
});

export const SocialLoginInput = z
  .object({
    code: z.string().min(1).max(2048),
    redirectUri: z.string().min(1).max(2048),
  })
  .strict();

export const RefreshTokenInput = z
  .object({
    refreshToken: z.string().optional(),
  })
  .strict()
  .default({});

export const RefreshTokenOutput = LoginOutput;

export const LogoutInput = RefreshTokenInput;

export const SendOTPInput = z
  .object({
    email: z.email(),
  })
  .strict();

export const ForgotPasswordInput = z
  .object({
    email: z.email(),
    code: z.string().length(6),
    newPassword: Password,
    confirmNewPassword: Password,
  })
  .strict()
  .superRefine(({ confirmNewPassword, newPassword }, ctx) => {
    if (confirmNewPassword !== newPassword) {
      ctx.addIssue({
        code: 'custom',
        message: 'New password and confirm new password must match',
        path: ['confirmNewPassword'],
      });
    }
  });

export const ChangePasswordInput = z
  .object({
    currentPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH),
    newPassword: Password,
    confirmNewPassword: Password,
  })
  .strict()
  .superRefine(({ confirmNewPassword, newPassword }, ctx) => {
    if (confirmNewPassword !== newPassword) {
      ctx.addIssue({
        code: 'custom',
        message: 'New password and confirm new password must match',
        path: ['confirmNewPassword'],
      });
    }
  });

export type LoginInputType = z.infer<typeof LoginInput>;
export type LoginOutputType = z.infer<typeof LoginOutput>;
export type SocialLoginInputType = z.infer<typeof SocialLoginInput>;
export type RefreshTokenInputType = z.infer<typeof RefreshTokenInput>;
export type RefreshTokenOutputType = z.infer<typeof RefreshTokenOutput>;
export type LogoutInputType = z.infer<typeof LogoutInput>;
export type SendOTPInputType = z.infer<typeof SendOTPInput>;
export type ForgotPasswordInputType = z.infer<typeof ForgotPasswordInput>;
export type ChangePasswordInputType = z.infer<typeof ChangePasswordInput>;
