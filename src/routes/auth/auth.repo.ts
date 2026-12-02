import { Inject, Injectable } from '@nestjs/common';
import { DeviceType } from '../../entities/device.model.ts';
import { ProfileType } from '../../entities/profile.model.ts';
import { RefreshTokenType } from '../../entities/refresh_token.ts';
import { UserIdentityType } from '../../entities/user-identity.model.ts';
import { UserType } from '../../entities/user.model.ts';
import { VerificationCodeType } from '../../entities/verification.model.ts';
import {
  OAuthProviderType,
  RoleStatus,
  TypeOfVerificationCodeType,
  UserStatus,
} from '../../shared/constants/auth.constant.ts';
import { PrismaService } from '../../shared/services/prisma.service.ts';

type RefreshTokenWithUserType = RefreshTokenType & {
  user: Pick<UserType, 'status' | 'deletedAt'>;
};

@Injectable()
export class AuthRepository {
  constructor(@Inject(PrismaService) private readonly prismaService: PrismaService) {}

  private get prisma() {
    return this.prismaService.getClient();
  }

  /**
   * Looks an account up by email within one organization.
   *
   * Raw SQL on purpose. Prisma's `mode: 'insensitive'` compiles to `ILIKE`, which treats
   * `%` and `_` in the argument as wildcards — `a_b@cty.com` would match a different
   * account and get linked to it. `lower(email) =` is also the only form that can use
   * `User_organizationId_email_idx`.
   *
   * No role filter: an account with every role disabled still owns its email, and
   * treating it as absent would send social login down the create branch.
   */
  async findUserByEmail(organizationId: string, email: string): Promise<UserType | null> {
    const rows = await this.prisma.$queryRaw<UserType[]>`
      SELECT id, "organizationId", username, email, password, status,
             "createdAt", "updatedAt", "deletedAt"
      FROM "User"
      WHERE "organizationId" = ${organizationId}::uuid
        AND lower(email) = lower(${email})
        AND "deletedAt" IS NULL
      LIMIT 1
    `;

    return rows[0] ?? null;
  }

  async hasActiveRole(userId: string): Promise<boolean> {
    const match = await this.prisma.userRole.findFirst({
      where: {
        userId,
        deletedAt: null,
        role: { status: RoleStatus.ACTIVE, deletedAt: null },
      },
      select: { userId: true },
    });

    return match !== null;
  }

  /** Marks the account activated on its first successful sign-in (FR-009). */
  async markActivated(userId: string): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id: userId, status: UserStatus.INACTIVE, deletedAt: null },
      data: { status: UserStatus.ACTIVE, updatedAt: new Date() },
    });
  }

  // --- Provider links ------------------------------------------------------

  /**
   * A link pointing at a soft-deleted account is treated as absent. Only the columns the
   * check needs are selected: pulling the whole row would carry the password hash into
   * memory on every social login for nothing.
   */
  findIdentity(
    organizationId: string,
    provider: OAuthProviderType,
    providerUserId: string,
  ): Promise<{ user: Pick<UserType, 'id' | 'status'> } | null> {
    return this.prisma.userIdentity.findFirst({
      where: {
        organizationId,
        provider,
        providerUserId,
        user: { deletedAt: null },
      },
      select: {
        user: { select: { id: true, status: true } },
      },
    });
  }

  createIdentity(data: {
    organizationId: string;
    provider: OAuthProviderType;
    providerUserId: string;
    userId: string;
    email: string | null;
  }): Promise<Pick<UserIdentityType, 'id'>> {
    return this.prisma.userIdentity.create({
      data,
      select: { id: true },
    });
  }

  listIdentityProviders(userId: string): Promise<{ provider: OAuthProviderType }[]> {
    return this.prisma.userIdentity.findMany({
      where: { userId },
      select: { provider: true },
    });
  }

  // --- Verification codes --------------------------------------------------

  /**
   * Upserts on `(organizationId, email, type)`. The old key was `(email, type)`, so two
   * people in different organizations sharing an address overwrote each other's code.
   *
   * `failedAttempts` resets with every new code: the counter belongs to the code, not to
   * the address (FR-056).
   */
  async upsertVerificationCode(payload: {
    organizationId: string;
    email: string;
    code: string;
    type: TypeOfVerificationCodeType;
    expiresAt: Date;
  }): Promise<void> {
    await this.prisma.$executeRaw`
      INSERT INTO "VerificationCode" ("organizationId", email, type, code, "expiresAt")
      VALUES (${payload.organizationId}::uuid, ${payload.email},
              ${payload.type}::"VerificationCodeType", ${payload.code}, ${payload.expiresAt})
      ON CONFLICT ("organizationId", email, type) WHERE "deletedAt" IS NULL
      DO UPDATE SET
        code = EXCLUDED.code,
        "expiresAt" = EXCLUDED."expiresAt",
        "failedAttempts" = 0,
        "updatedAt" = now()
    `;
  }

  /**
   * Returns the newest live code. `orderBy` is required: database return order is
   * undefined, so if more than one row ever existed for an address, which code gets
   * validated would vary between calls.
   */
  findVerificationCode(
    organizationId: string,
    email: string,
    type: TypeOfVerificationCodeType,
  ): Promise<VerificationCodeType | null> {
    return this.prisma.verificationCode.findFirst({
      where: { organizationId, email, type, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    }) as Promise<VerificationCodeType | null>;
  }

  /**
   * Returns the failure count after incrementing, or `null` if the row is already gone.
   *
   * `updateMany`, not `update`: `update` throws "record not found" when a concurrent
   * request just destroyed the code, and that surfaces as a 500 instead of a 422.
   */
  async incrementFailedAttempts(verificationCodeId: string): Promise<number | null> {
    const result = await this.prisma.verificationCode.updateMany({
      where: { id: verificationCodeId },
      data: { failedAttempts: { increment: 1 }, updatedAt: new Date() },
    });
    if (result.count === 0) {
      return null;
    }

    const row = await this.prisma.verificationCode.findUnique({
      where: { id: verificationCodeId },
      select: { failedAttempts: true },
    });

    return row?.failedAttempts ?? null;
  }

  async deleteVerificationCode(verificationCodeId: string): Promise<void> {
    await this.prisma.verificationCode.deleteMany({ where: { id: verificationCodeId } });
  }

  /** Destroys every pending code for an address, on revocation and on reset (FR-055). */
  async deleteVerificationCodesForEmail(organizationId: string, email: string): Promise<void> {
    await this.prisma.verificationCode.deleteMany({
      where: { organizationId, email },
    });
  }

  // --- Sessions ------------------------------------------------------------

  /**
   * An account keeps exactly one session record. Signing in somewhere new overwrites its
   * user agent and IP, and logging out anywhere drops every other place.
   *
   * Inherited from a2matex-be and kept deliberately (FR-023): it makes FR-031 — revoking
   * access kills every session — fall out for free. The trade-off is that we can never
   * tell where an account is currently open.
   */
  async upsertSession(
    data: Pick<DeviceType, 'userId' | 'userAgent' | 'ip'>,
  ): Promise<Pick<DeviceType, 'id'>> {
    const existing = await this.prisma.device.findFirst({
      where: { userId: data.userId, deletedAt: null },
      select: { id: true },
    });

    if (!existing) {
      return this.prisma.device.create({
        data: { ...data, lastActive: new Date(), isActive: true },
        select: { id: true },
      });
    }

    return this.prisma.device.update({
      where: { id: existing.id },
      data: {
        userAgent: data.userAgent,
        ip: data.ip,
        lastActive: new Date(),
        isActive: true,
        updatedAt: new Date(),
      },
      select: { id: true },
    });
  }

  async isSessionActive(deviceId: string, userId: string): Promise<boolean> {
    const device = await this.prisma.device.findFirst({
      where: { id: deviceId, userId, isActive: true, deletedAt: null },
      select: { id: true },
    });

    return device !== null;
  }

  async deactivateSession(deviceId: string): Promise<void> {
    await this.prisma.device.updateMany({
      where: { id: deviceId },
      data: { isActive: false, updatedAt: new Date() },
    });
  }

  createRefreshToken(data: {
    id: string;
    token: string;
    userId: string;
    expiresAt: Date;
    deviceId: string;
  }): Promise<Pick<RefreshTokenType, 'id'>> {
    return this.prisma.refreshToken.create({ data, select: { id: true } });
  }

  findRefreshTokenIncludeUser(token: string): Promise<RefreshTokenWithUserType | null> {
    return this.prisma.refreshToken
      .findFirst({
        where: { token, deletedAt: null },
        include: {
          user: { select: { status: true, deletedAt: true } },
        },
      })
      .then((refreshToken) => {
        if (!refreshToken || refreshToken.user.deletedAt) {
          return null;
        }
        return refreshToken as RefreshTokenWithUserType;
      });
  }

  async deleteRefreshToken(where: { id: string } | { token: string }): Promise<void> {
    await this.prisma.refreshToken.deleteMany({ where });
  }

  async deleteAllRefreshTokens(userId: string): Promise<void> {
    await this.prisma.refreshToken.deleteMany({ where: { userId } });
  }

  // --- Passwords -----------------------------------------------------------

  async updatePassword(userId: string, hashedPassword: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword, updatedAt: new Date() },
    });
  }

  findProfileFullName(userId: string): Promise<Pick<ProfileType, 'fullName'> | null> {
    return this.prisma.profile.findFirst({
      where: { userId, deletedAt: null },
      select: { fullName: true },
    });
  }
}
