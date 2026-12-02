import { UserStatus } from '../shared/constants/auth.constant.ts';
import { z } from 'zod';
import { Base } from './base.model.ts';

export const User = Base.extend({
  organizationId: z.uuid(),
  username: z.string().min(1).max(100),
  email: z.email(),
  // Null for accounts created through a social provider: they never set one.
  // Request schemas that need a real password override this.
  password: z.string().min(6).nullable(),
  status: z.enum([UserStatus.ACTIVE, UserStatus.INACTIVE, UserStatus.BANNED]),
});

export type UserType = z.infer<typeof User>;
