import {
  createParamDecorator,
  ExecutionContext,
  InternalServerErrorException,
} from '@nestjs/common';
import { REQUEST_ORGANIZATION_KEY } from '../constants/auth.constant.ts';

/**
 * The signed-in user's organization, attached to the request by `AccessTokenGuard`.
 *
 * Throws when absent rather than returning `undefined`: a missing value means the route
 * is running outside the guard, and an admin query without the organization filter would
 * quietly read another tenant's data (FR-047). Fail loudly instead.
 */
export const ActiveOrganization = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const request = context.switchToHttp().getRequest();
    const organizationId: string | undefined = request[REQUEST_ORGANIZATION_KEY];

    if (!organizationId) {
      throw new InternalServerErrorException('Error.MissingOrganizationContext');
    }

    return organizationId;
  },
);
