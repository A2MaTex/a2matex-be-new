import { z } from 'zod';
import { OAuthProvider } from '../shared/constants/auth.constant.ts';
import { zDate } from '../shared/utils/zod.ts';

/// Links an account to a Google or GitHub account. The (provider, providerUserId) pair
/// is what identifies a returning user, not the email.
export const UserIdentity = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  provider: z.enum([OAuthProvider.GOOGLE, OAuthProvider.GITHUB]),
  providerUserId: z.string().min(1).max(255),
  userId: z.uuid(),
  // Email the provider returned when the link was made. Kept for tracing only; the
  // account's own email stays the source of truth.
  email: z.email().nullable(),
  createdAt: zDate(),
  updatedAt: zDate().nullable(),
});

export type UserIdentityType = z.infer<typeof UserIdentity>;
