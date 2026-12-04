import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Used when the client sends no `User-Agent` header.
 *
 * Browsers always send one; curl with `-H 'User-Agent:'`, some HTTP libraries and
 * supertest do not. `Device.userAgent` is a required column, so returning `undefined`
 * made every sign-in door answer 500.
 */
export const UNKNOWN_USER_AGENT = 'unknown';

/**
 * Reads the user-agent string from the request headers.
 *
 * Always returns a string: the declared return type is `string`, so letting `undefined`
 * escape is a lie about the type that the layers below pay for.
 */
export const UserAgent = createParamDecorator((data: unknown, ctx: ExecutionContext): string => {
  const request = ctx.switchToHttp().getRequest();
  const userAgent: unknown = request.headers['user-agent'];

  return typeof userAgent === 'string' && userAgent.trim().length > 0
    ? userAgent
    : UNKNOWN_USER_AGENT;
});
