import { HttpException, Inject, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import ms, { StringValue } from 'ms';
import { z } from 'zod';
import { UserType } from '../../entities/user.model.ts';
import envConfig from '../../shared/config.ts';
import {
  EmailSubject,
  OAuthProvider,
  OAuthProviderType,
  TypeOfVerificationCode,
  UserStatus,
} from '../../shared/constants/auth.constant.ts';
import { AccountBlockedException } from '../../shared/errors/auth.error.ts';
import { SUCCESS_RESPONSE } from '../../shared/models/response.model.ts';
import { SharedOrganizationRepository } from '../../shared/repositories/shared-organization.repo.ts';
import { SharedUserRepository } from '../../shared/repositories/shared-user.repo.ts';
import { EmailService } from '../../shared/services/email.service.js';
import { HashingService } from '../../shared/services/hashing.service.ts';
import { TokenService } from '../../shared/services/token.service.ts';
import { TransactionService } from '../../shared/services/transaction.service.ts';
import { AccessTokenPayloadCreate } from '../../shared/types/jwt.type.ts';
import { isUniqueConstraintPrismaError } from '../../shared/utils/prisma.ts';
import { generateOTP } from '../../shared/utils/utils.ts';
import { AuthThrottleService } from './auth-throttle.service.ts';
import {
  EmailNotProvisionedException,
  FailedToSendOTPException,
  InvalidCredentialsException,
  InvalidOTPException,
  InvalidProviderEmailException,
  OTPAttemptsExceededException,
  OTPExpiredException,
  ProviderAlreadyLinkedException,
  ProviderEmailNotVerifiedException,
  ProviderEmailUnavailableException,
  RedirectUriNotAllowedException,
  RefreshTokenAlreadyUsedException,
  SessionRevokedException,
} from './auth.error.ts';
import {
  ChangePasswordInputType,
  ForgotPasswordInputType,
  LoginInputType,
  SendOTPInputType,
  SocialLoginInputType,
} from './auth.model.ts';
import { AuthRepository } from './auth.repo.ts';
import { GithubOauthClient } from './oauth/github-oauth.client.ts';
import { GoogleOauthClient } from './oauth/google-oauth.client.ts';
import type { OAuthIdentity } from './oauth/oauth.type.ts';

// Compared when no account exists, so a missing email and a wrong password take the same
// time. Without it, response timing leaks exactly what FR-008 hides.
const DUMMY_PASSWORD_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8.aQZVYRkLZ6N0kJ8zqkFQ0qXy5lqK';

/**
 * `User` is looked up by `lower(email)`, but verification codes and throttle counters
 * match verbatim. Without one canonical form they drift apart: a code requested as
 * `Alice@x.com` is not found when resetting as `alice@x.com`, and varying the casing
 * buys a fresh OTP quota.
 */
function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(AuthRepository) private readonly authRepository: AuthRepository,
    @Inject(AuthThrottleService) private readonly throttleService: AuthThrottleService,
    @Inject(HashingService) private readonly hashingService: HashingService,
    @Inject(TokenService) private readonly tokenService: TokenService,
    @Inject(EmailService) private readonly emailService: EmailService,
    @Inject(TransactionService) private readonly transactionService: TransactionService,
    @Inject(SharedUserRepository) private readonly sharedUserRepository: SharedUserRepository,
    @Inject(SharedOrganizationRepository)
    private readonly sharedOrganizationRepository: SharedOrganizationRepository,
    @Inject(GoogleOauthClient) private readonly googleOauthClient: GoogleOauthClient,
    @Inject(GithubOauthClient) private readonly githubOauthClient: GithubOauthClient,
  ) {}

  // --- Password door -------------------------------------------------------

  /**
   * Check order is inverted from a2matex-be, and that is the point. It threw "account
   * blocked" before comparing the password, so any email plus a junk password revealed
   * whether that email exists. Here the caller proves ownership first (FR-008a).
   */
  async login(body: LoginInputType & { userAgent: string; ip: string }) {
    const email = normalizeEmail(body.email);
    const organizationId = await this.sharedOrganizationRepository.getSingleActiveOrganizationId();
    const user = await this.authRepository.findUserByEmail(organizationId, email);

    const passwordMatches = await this.hashingService.compare(
      body.password,
      user?.password ?? DUMMY_PASSWORD_HASH,
    );

    if (!user || !passwordMatches) {
      await this.throttleService.delayOnFailedLogin(email, body.ip);
      throw InvalidCredentialsException;
    }

    // Ownership proven, so the real reason can be disclosed.
    if (user.status === UserStatus.BANNED) {
      throw AccountBlockedException;
    }
    if (!(await this.authRepository.hasActiveRole(user.id))) {
      throw InvalidCredentialsException;
    }

    await this.throttleService.clearLoginFailures(email);

    return this.startSession({
      userId: user.id,
      userAgent: body.userAgent,
      ip: body.ip,
    });
  }

  // --- Google / GitHub doors -----------------------------------------------

  async socialLogin(
    provider: OAuthProviderType,
    body: SocialLoginInputType & { userAgent: string; ip: string },
  ) {
    try {
      // Exact match; a prefix match would accept any path under the same origin.
      if (!envConfig.OAUTH_REDIRECT_URI_ALLOWLIST.includes(body.redirectUri)) {
        throw RedirectUriNotAllowedException;
      }

      const organizationId =
        await this.sharedOrganizationRepository.getSingleActiveOrganizationId();

      // Provider calls stay outside any transaction: a slow provider must not hold a
      // database connection.
      const client =
        provider === OAuthProvider.GOOGLE ? this.googleOauthClient : this.githubOauthClient;
      const identity = await client.exchangeCodeForIdentity({
        code: body.code,
        redirectUri: body.redirectUri,
      });

      // An existing link identifies a returning user on its own; the email is never
      // consulted, so changing it at the provider cannot lock them out (FR-012).
      const existing = await this.authRepository.findIdentity(
        organizationId,
        provider,
        identity.providerUserId,
      );
      if (existing) {
        await this.assertCanSignIn(existing.user);
        return await this.startSession({
          userId: existing.user.id,
          userAgent: body.userAgent,
          ip: body.ip,
        });
      }

      return await this.linkNewIdentity({ organizationId, identity, body });
    } catch (error) {
      if (!(error instanceof HttpException)) {
        this.logger.error(`failed to sign in with ${provider}`, error);
      }
      throw error;
    }
  }

  /**
   * No link yet. This is where a2matex-be created a new account — the branch that breaks
   * invite-only — so it is replaced by a rejection (FR-001, FR-014).
   */
  private async linkNewIdentity({
    organizationId,
    identity,
    body,
  }: {
    organizationId: string;
    identity: OAuthIdentity;
    body: SocialLoginInputType & { userAgent: string; ip: string };
  }) {
    if (!identity.email) {
      throw ProviderEmailUnavailableException;
    }
    const parsedEmail = z.email().safeParse(identity.email);
    if (!parsedEmail.success) {
      throw InvalidProviderEmailException;
    }
    if (!identity.emailVerified) {
      throw ProviderEmailNotVerifiedException;
    }

    const email = normalizeEmail(parsedEmail.data);
    const user = await this.authRepository.findUserByEmail(organizationId, email);

    // Never create. Admin provisioning is the only path that makes an account.
    if (!user) {
      throw EmailNotProvisionedException;
    }

    // Rejection order is fixed by FR-060: blocked, then no active role. The
    // "not provisioned" case is already handled above.
    await this.assertCanSignIn(user);

    try {
      await this.authRepository.createIdentity({
        organizationId,
        provider: identity.provider,
        providerUserId: identity.providerUserId,
        userId: user.id,
        email,
      });
    } catch (error) {
      // Only swallow unique-constraint violations. Catching everything would report a
      // database outage as a 422 blaming the user, and log nothing.
      if (!isUniqueConstraintPrismaError(error)) {
        throw error;
      }

      // Either a second provider account on the same address, or two first logins
      // racing. Re-reading tells them apart: if the link now exists we lost a race, and
      // the loser must still end up with a valid session.
      const raced = await this.authRepository.findIdentity(
        organizationId,
        identity.provider,
        identity.providerUserId,
      );
      if (!raced) {
        throw ProviderAlreadyLinkedException;
      }
    }

    // Only the link row is written; signing in with Google is not consent to overwrite
    // the profile (FR-015).
    return this.startSession({ userId: user.id, userAgent: body.userAgent, ip: body.ip });
  }

  private async assertCanSignIn(user: Pick<UserType, 'id' | 'status'>) {
    if (user.status === UserStatus.BANNED) {
      throw AccountBlockedException;
    }
    if (!(await this.authRepository.hasActiveRole(user.id))) {
      throw InvalidCredentialsException;
    }
  }

  // --- Sessions ------------------------------------------------------------

  private async startSession({
    userId,
    userAgent,
    ip,
  }: { userId: string } & { userAgent: string; ip: string }) {
    return this.transactionService.runInTransaction(async () => {
      const session = await this.authRepository.upsertSession({ userId, userAgent, ip });
      // First successful sign-in through any door activates the account.
      await this.authRepository.markActivated(userId);

      return this.generateTokens({ userId, deviceId: session.id });
    });
  }

  private async generateTokens({ userId, deviceId }: AccessTokenPayloadCreate) {
    const refreshTokenId = randomUUID();
    const accessToken = this.tokenService.signAccessToken({ userId, deviceId });
    const refreshToken = this.tokenService.signRefreshToken({ refreshTokenId, userId, deviceId });
    const decoded = await this.tokenService.verifyRefreshToken(refreshToken);

    await this.authRepository.createRefreshToken({
      id: refreshTokenId,
      token: refreshToken,
      userId,
      deviceId,
      expiresAt: new Date(decoded.exp * 1000),
    });

    return { accessToken, refreshToken };
  }

  async refreshToken({
    refreshToken,
    userAgent,
    ip,
  }: {
    refreshToken: string;
    userAgent: string;
    ip: string;
  }) {
    const { userId } = await this.tokenService.verifyRefreshToken(refreshToken).catch(() => {
      throw RefreshTokenAlreadyUsedException;
    });

    const stored = await this.authRepository.findRefreshTokenIncludeUser(refreshToken);
    if (!stored) {
      throw RefreshTokenAlreadyUsedException;
    }
    if (stored.user.status === UserStatus.BANNED) {
      throw AccountBlockedException;
    }

    // A live token on a dead session is worthless. a2matex-be skipped this and still
    // issued a new pair, so callers got a 200 with unusable tokens (FR-051).
    if (!(await this.authRepository.isSessionActive(stored.deviceId, userId))) {
      await this.authRepository.deleteRefreshToken({ token: refreshToken });
      throw SessionRevokedException;
    }

    return this.transactionService.runInTransaction(async () => {
      await this.authRepository.upsertSession({ userId, userAgent, ip });
      await this.authRepository.deleteRefreshToken({ token: refreshToken });
      return this.generateTokens({ userId, deviceId: stored.deviceId });
    });
  }

  /**
   * Logging out logs out everywhere (FR-023): an account has one shared session record.
   *
   * Identity comes from the caller's access token, never from a refresh token they
   * supply — holding someone else's old refresh token would otherwise be enough to
   * force them out repeatedly.
   */
  async logout({ userId, deviceId }: AccessTokenPayloadCreate) {
    await this.transactionService.runInTransaction(async () => {
      await this.authRepository.deleteAllRefreshTokens(userId);
      await this.authRepository.deactivateSession(deviceId);
    });

    return SUCCESS_RESPONSE;
  }

  // --- Passwords -----------------------------------------------------------

  /** Self-service change keeps the current session; it is routine (FR-053). */
  async changePassword(userId: string, body: ChangePasswordInputType) {
    const user = await this.sharedUserRepository.findUnique({ id: userId });
    if (!user?.password) {
      throw InvalidCredentialsException;
    }

    const matches = await this.hashingService.compare(body.currentPassword, user.password);
    if (!matches) {
      throw InvalidCredentialsException;
    }

    const hashed = await this.hashingService.hash(body.newPassword);
    await this.authRepository.updatePassword(userId, hashed);

    return SUCCESS_RESPONSE;
  }

  /**
   * Always answers the same, whether the email exists, is blocked, or was never
   * provisioned. a2matex-be said "email not found" outright (FR-027, FR-054).
   */
  async sendOTP(body: SendOTPInputType & { ip: string }) {
    const email = normalizeEmail(body.email);
    await this.throttleService.assertOtpRequestAllowed(email, body.ip);

    const organizationId = await this.sharedOrganizationRepository.getSingleActiveOrganizationId();
    const user = await this.authRepository.findUserByEmail(organizationId, email);

    // No account, or blocked: leave quietly with the same response as the success path.
    if (!user || user.status === UserStatus.BANNED) {
      return SUCCESS_RESPONSE;
    }

    const code = generateOTP();
    await this.authRepository.upsertVerificationCode({
      organizationId,
      email,
      code,
      type: TypeOfVerificationCode.FORGOT_PASSWORD,
      expiresAt: new Date(Date.now() + ms(envConfig.OTP_EXPIRES_IN as StringValue)),
    });

    const { error } = await this.emailService.sendOTP({
      email,
      code,
      subject: EmailSubject.FORGOT_PASSWORD,
    });
    if (error) {
      this.logger.error('email provider rejected the verification email');
      throw FailedToSendOTPException;
    }

    return SUCCESS_RESPONSE;
  }

  /** Reset through OTP kills every session; this is how an account is reclaimed (FR-053). */
  async forgotPassword(body: ForgotPasswordInputType) {
    const email = normalizeEmail(body.email);
    const organizationId = await this.sharedOrganizationRepository.getSingleActiveOrganizationId();
    const user = await this.authRepository.findUserByEmail(organizationId, email);
    if (!user || user.status === UserStatus.BANNED) {
      throw InvalidOTPException;
    }

    await this.validateVerificationCode(organizationId, email, body.code);

    const hashed = await this.hashingService.hash(body.newPassword);
    await this.transactionService.runInTransaction(async () => {
      await this.authRepository.updatePassword(user.id, hashed);
      await this.authRepository.deleteVerificationCodesForEmail(organizationId, email);
      await this.sharedUserRepository.invalidateAllSessions(user.id);
    });

    return SUCCESS_RESPONSE;
  }

  /**
   * A 6-digit code has only 1,000,000 combinations: at 1,000 requests/second an attacker
   * covers ~300k of them inside one 5-minute window, repeatable (FR-056).
   *
   * The counter lives in the same row as the code, not in Redis, so it dies with the code
   * and destroying it on overflow is atomic with counting.
   */
  private async validateVerificationCode(organizationId: string, email: string, code: string) {
    const verificationCode = await this.authRepository.findVerificationCode(
      organizationId,
      email,
      TypeOfVerificationCode.FORGOT_PASSWORD,
    );

    if (!verificationCode) {
      throw InvalidOTPException;
    }

    if (new Date(verificationCode.expiresAt) < new Date()) {
      await this.authRepository.deleteVerificationCode(verificationCode.id);
      throw OTPExpiredException;
    }

    if (verificationCode.code !== code) {
      // null means a concurrent request already destroyed the row; treat it as overflow
      // rather than letting a "record not found" error surface as a 500.
      const attempts = await this.authRepository.incrementFailedAttempts(verificationCode.id);
      if (attempts === null || attempts >= envConfig.OTP_MAX_FAILED_ATTEMPTS) {
        // Destroy the code, not just this attempt: the correct code stops working too.
        await this.authRepository.deleteVerificationCode(verificationCode.id);
        throw OTPAttemptsExceededException;
      }
      throw InvalidOTPException;
    }

    return verificationCode;
  }
}
