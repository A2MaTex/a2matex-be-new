import { ForbiddenException, UnauthorizedException } from '@nestjs/common';

// The access token guard is infrastructure, so the errors it throws live here
// rather than in a feature module it would otherwise have to depend on.

export const UnauthorizedAccessException = new UnauthorizedException('Error.UnauthorizedAccess');

export const AccountBlockedException = new ForbiddenException('Error.AccountBlocked');
