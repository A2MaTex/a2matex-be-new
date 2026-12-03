import { z } from 'zod';
import { UserStatus } from '../../shared/constants/auth.constant.ts';
import { PaginationQuerySchema } from '../../shared/models/request.model.ts';
import { RoleName } from '../../shared/constants/role.constant.ts';
import { Password } from '../auth/auth.model.ts';
import { zDate } from '../../shared/utils/zod.ts';

/**
 * The admin supplies all four. A temporary password is required because every account
 * has one — there is no "social login only" account (FR-029). No email is sent; the
 * admin passes the password on through an internal channel (FR-005).
 */
export const CreateUserInput = z
  .object({
    email: z.email().max(500),
    // A display handle, not a login identifier (FR-002a, FR-006).
    username: z
      .string()
      .min(1)
      .max(100)
      .regex(/^[A-Za-z0-9._-]+$/, 'Username may only contain letters, digits, . _ and -'),
    fullName: z.string().min(1).max(255),
    password: Password,
  })
  .strict();

/** Only the new account's id: the admin already knows everything else they sent. */
export const CreateUserOutput = z.object({ id: z.uuid() });

export const UserIdParam = z.object({ userId: z.uuid() }).strict();

export const GetUserListInput = PaginationQuerySchema.extend({
  status: z.enum([UserStatus.ACTIVE, UserStatus.INACTIVE, UserStatus.BANNED]).optional(),
  // Searches email / username / full name (FR-036).
  search: z.string().trim().min(1).max(255).optional(),
}).strict();

const UserListItem = z.object({
  id: z.uuid(),
  email: z.email(),
  username: z.string(),
  fullName: z.string().nullable(),
  role: z.string().nullable(),
  status: z.enum([UserStatus.ACTIVE, UserStatus.INACTIVE, UserStatus.BANNED]),
  createdAt: zDate(),
});

export const GetUserListOutput = z.object({
  data: z.array(UserListItem),
  page: z.number().int(),
  limit: z.number().int(),
  totalItems: z.number().int(),
  totalPages: z.number().int(),
});

export const GetUserDetailOutput = UserListItem.extend({
  // Providers already linked to the account (FR-037).
  linkedProviders: z.array(z.string()),
  updatedAt: zDate().nullable(),
});

export const UpdateUserStatusInput = z
  .object({
    // Two values only: revoke (BANNED) and restore (ACTIVE). INACTIVE is set by the
    // system at creation, never by hand.
    status: z.enum([UserStatus.ACTIVE, UserStatus.BANNED]),
  })
  .strict();

export const UpdateUserRoleInput = z
  .object({
    roleName: z.enum([RoleName.Admin, RoleName.Tester]),
  })
  .strict();

export const ResetUserPasswordInput = z
  .object({
    password: Password,
  })
  .strict();

export type CreateUserInputType = z.infer<typeof CreateUserInput>;
export type CreateUserOutputType = z.infer<typeof CreateUserOutput>;
export type UserIdParamType = z.infer<typeof UserIdParam>;
export type GetUserListInputType = z.infer<typeof GetUserListInput>;
export type GetUserListOutputType = z.infer<typeof GetUserListOutput>;
export type GetUserDetailOutputType = z.infer<typeof GetUserDetailOutput>;
export type UpdateUserStatusInputType = z.infer<typeof UpdateUserStatusInput>;
export type UpdateUserRoleInputType = z.infer<typeof UpdateUserRoleInput>;
export type ResetUserPasswordInputType = z.infer<typeof ResetUserPasswordInput>;
