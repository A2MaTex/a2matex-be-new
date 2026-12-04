import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { withRequestLogMessage } from '../../shared/infrastructure/logging/request-log-context.service.ts';

// `path` must point at the conflicting field, or the admin cannot tell what to fix (FR-004).
export const EmailAlreadyExistsException = withRequestLogMessage(
  new UnprocessableEntityException([{ message: 'Error.EmailAlreadyExists', path: 'email' }]),
  'email already exists in this organization',
);

export const UsernameAlreadyExistsException = withRequestLogMessage(
  new UnprocessableEntityException([{ message: 'Error.UsernameAlreadyExists', path: 'username' }]),
  'username already exists in this organization',
);

export const UserNotFoundException = new NotFoundException('Error.UserNotFound');

/** An admin may not revoke their own access (FR-035). */
export const CannotRevokeSelfException = withRequestLogMessage(
  new UnprocessableEntityException([{ message: 'Error.CannotRevokeSelf', path: 'status' }]),
  'admin attempted to revoke their own access',
);

export const CannotDemoteSelfException = withRequestLogMessage(
  new UnprocessableEntityException([{ message: 'Error.CannotDemoteSelf', path: 'roleName' }]),
  'admin attempted to demote themselves',
);

/**
 * The operation would leave the organization with no active admin.
 *
 * "Active" means: holds ADMIN, not deleted, not blocked, role enabled. Never-signed-in
 * still counts — a freshly created admin is a valid successor (FR-035).
 */
export const LastAdminException = withRequestLogMessage(
  new UnprocessableEntityException([{ message: 'Error.LastActiveAdmin' }]),
  'operation would leave the organization without an active admin',
);

export const RoleNotFoundException = new UnprocessableEntityException([
  { message: 'Error.RoleNotFound', path: 'roleName' },
]);
