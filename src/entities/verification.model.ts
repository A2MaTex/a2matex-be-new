import { Base } from './base.model.ts';
import { TypeOfVerificationCode } from '../shared/constants/auth.constant.ts';
import z from 'zod';
import { zDate } from '../shared/utils/zod.ts';

export const VerificationCode = Base.extend({
  organizationId: z.uuid(),
  email: z.email(),
  code: z.string().length(6),
  // Failed attempts against this code; the code is destroyed on overflow (FR-056).
  failedAttempts: z.number().int().nonnegative(),
  type: z.enum([
    TypeOfVerificationCode.REGISTER,
    TypeOfVerificationCode.FORGOT_PASSWORD,
    TypeOfVerificationCode.LOGIN,
    TypeOfVerificationCode.DISABLE_2FA,
  ]),
  expiresAt: zDate(),
});

export type VerificationCodeType = z.infer<typeof VerificationCode>;
