import {
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { withRequestLogMessage } from '../../shared/infrastructure/logging/request-log-context.service.js';

// `AccountBlockedException` and `UnauthorizedAccessException` are not redefined here:
// they live in src/shared/errors/auth.error.ts because AccessTokenGuard throws them too.

/**
 * One answer for every password-door failure before ownership is proven: unknown email,
 * wrong password, blocked account, no active role (FR-008a).
 *
 * a2matex-be returned two different messages and threw "blocked" before comparing the
 * password, so an email plus a junk password revealed whether that email exists.
 */
export const InvalidCredentialsException = withRequestLogMessage(
  new UnprocessableEntityException([{ message: 'Error.InvalidCredentials', path: 'email' }]),
  'invalid credentials',
);

// OTP
export const InvalidOTPException = new UnprocessableEntityException([
  { message: 'Error.InvalidOTP', path: 'code' },
]);

export const OTPExpiredException = new UnprocessableEntityException([
  { message: 'Error.OTPExpired', path: 'code' },
]);

export const OTPAttemptsExceededException = withRequestLogMessage(
  new UnprocessableEntityException([{ message: 'Error.OTPAttemptsExceeded', path: 'code' }]),
  'otp destroyed after too many failed attempts',
);

export const FailedToSendOTPException = new UnprocessableEntityException([
  { message: 'Error.FailedToSendOTP', path: 'email' },
]);

// 429 is the only status that states what happened; the body deliberately says nothing
// more about the account (FR-059).
export const TooManyRequestsException = withRequestLogMessage(
  new HttpException('Error.TooManyRequests', HttpStatus.TOO_MANY_REQUESTS),
  'rate limit exceeded',
);

// Sessions
export const RefreshTokenAlreadyUsedException = new UnauthorizedException(
  'Error.RefreshTokenAlreadyUsed',
);

export const MissingRefreshTokenException = new UnauthorizedException('Error.MissingRefreshToken');

/**
 * The session was invalidated — by a logout elsewhere, a revocation, or a password reset
 * — while the client still holds an unexpired refresh token.
 *
 * a2matex-be still issued a new pair here, so the caller got a success response with
 * unusable tokens and the real failure stayed hidden (FR-051).
 */
export const SessionRevokedException = withRequestLogMessage(
  new UnauthorizedException('Error.SessionRevoked'),
  'refresh attempted on a revoked session',
);

// Social login: 422 for what the caller can fix, 503 for what only we or the provider can.
export const RedirectUriNotAllowedException = withRequestLogMessage(
  new UnprocessableEntityException([
    { message: 'Error.RedirectUriNotAllowed', path: 'redirectUri' },
  ]),
  'redirect uri is not in the allowlist',
);

export const InvalidAuthorizationCodeException = withRequestLogMessage(
  new UnprocessableEntityException([{ message: 'Error.InvalidAuthorizationCode', path: 'code' }]),
  'provider rejected the authorization code',
);

export const ProviderEmailNotVerifiedException = withRequestLogMessage(
  new UnprocessableEntityException([{ message: 'Error.ProviderEmailNotVerified', path: 'code' }]),
  'provider did not confirm the email is verified',
);

export const ProviderEmailUnavailableException = withRequestLogMessage(
  new UnprocessableEntityException([{ message: 'Error.ProviderEmailUnavailable', path: 'code' }]),
  'provider returned no usable email address',
);

export const InvalidProviderEmailException = withRequestLogMessage(
  new UnprocessableEntityException([{ message: 'Error.InvalidProviderEmail', path: 'code' }]),
  'provider returned a malformed email address',
);

export const ProviderAlreadyLinkedException = withRequestLogMessage(
  new UnprocessableEntityException([{ message: 'Error.ProviderAlreadyLinked', path: 'code' }]),
  'account already has a link for this provider',
);

/**
 * The provider vouches for this email but no admin has provisioned it.
 *
 * A deliberate exception to FR-008: the caller already proved control of that mailbox at
 * the provider, so saying it plainly is not an enumeration oracle — and a legitimate
 * user learns at once that they need to contact an admin (FR-014).
 */
export const EmailNotProvisionedException = withRequestLogMessage(
  new UnprocessableEntityException([{ message: 'Error.EmailNotProvisioned', path: 'code' }]),
  'provider email has not been provisioned by an admin',
);

export const ProviderUnavailableException = new ServiceUnavailableException(
  'Error.ProviderUnavailable',
);

export const ProviderNotConfiguredException = new ServiceUnavailableException(
  'Error.ProviderNotConfigured',
);
