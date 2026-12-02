import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../../generated/prisma/client.ts';
import { UserType } from '../../entities/user.model.ts';
import { RoleStatus, UserStatus, UserStatusType } from '../../shared/constants/auth.constant.ts';
import { RoleName } from '../../shared/constants/role.constant.ts';
import { PrismaService } from '../../shared/services/prisma.service.ts';

type UserRow = {
  id: string;
  email: string;
  username: string;
  status: UserStatusType;
  createdAt: Date;
  updatedAt: Date | null;
  profile: { fullName: string } | null;
  userRoles: { role: { name: string } }[];
};

@Injectable()
export class UserRepository {
  constructor(@Inject(PrismaService) private readonly prismaService: PrismaService) {}

  private get prisma() {
    return this.prismaService.getClient();
  }

  /**
   * Account, profile and role assignment in one write. A partial result leaves an
   * account with no role, which by FR-018 cannot sign in and looks from outside like an
   * unexplained failure.
   */
  createUserWithRole(data: {
    organizationId: string;
    email: string;
    username: string;
    fullName: string;
    hashedPassword: string;
    roleId: string;
  }): Promise<Pick<UserType, 'id'>> {
    const userId = randomUUID();

    return this.prisma.user.create({
      data: {
        id: userId,
        organizationId: data.organizationId,
        email: data.email,
        username: data.username,
        password: data.hashedPassword,
        // Never signed in. The first successful sign-in flips this to ACTIVE
        // (FR-003, FR-009).
        status: UserStatus.INACTIVE,
        profile: {
          create: {
            fullName: data.fullName,
            email: data.email,
            createdById: userId,
          },
        },
        userRoles: {
          create: { roleId: data.roleId },
        },
      },
      select: { id: true },
    });
  }

  /**
   * Pre-write conflict check, case-insensitive for both email and username (FR-004).
   * This is the first layer; the unique index is the second and the only one that holds
   * when two requests race.
   */
  async findConflicts(
    organizationId: string,
    email: string,
    username: string,
  ): Promise<{ emailTaken: boolean; usernameTaken: boolean }> {
    const rows = await this.prisma.$queryRaw<{ email_taken: boolean; username_taken: boolean }[]>`
      SELECT
        bool_or(lower(email) = lower(${email}))       AS email_taken,
        bool_or(lower(username) = lower(${username})) AS username_taken
      FROM "User"
      WHERE "organizationId" = ${organizationId}::uuid
        AND "deletedAt" IS NULL
        AND (lower(email) = lower(${email}) OR lower(username) = lower(${username}))
    `;

    return {
      emailTaken: rows[0]?.email_taken === true,
      usernameTaken: rows[0]?.username_taken === true,
    };
  }

  findById(organizationId: string, userId: string): Promise<UserRow | null> {
    return this.prisma.user.findFirst({
      where: { id: userId, organizationId, deletedAt: null },
      select: this.rowSelect(),
    }) as Promise<UserRow | null>;
  }

  async list(
    organizationId: string,
    filter: { status?: UserStatusType; search?: string },
    pagination: { skip: number; take: number },
  ): Promise<{ rows: UserRow[]; totalItems: number }> {
    const where: Prisma.UserWhereInput = {
      organizationId,
      deletedAt: null,
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.search
        ? {
            OR: [
              { email: { contains: filter.search, mode: 'insensitive' } },
              { username: { contains: filter.search, mode: 'insensitive' } },
              { profile: { fullName: { contains: filter.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [rows, totalItems] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: this.rowSelect(),
        orderBy: { createdAt: 'desc' },
        skip: pagination.skip,
        take: pagination.take,
      }),
      this.prisma.user.count({ where }),
    ]);

    return { rows: rows as UserRow[], totalItems };
  }

  async updateStatus(userId: string, status: UserStatusType): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { status, updatedAt: new Date() },
    });
  }

  async updatePassword(userId: string, hashedPassword: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword, updatedAt: new Date() },
    });
  }

  /** Replacing, not adding (FR-050). */
  async replaceRole(userId: string, roleId: string): Promise<void> {
    await this.prisma.userRole.deleteMany({ where: { userId } });
    await this.prisma.userRole.create({ data: { userId, roleId } });
  }

  findRoleByName(name: string): Promise<{ id: string } | null> {
    return this.prisma.role.findFirst({
      where: { name, status: RoleStatus.ACTIVE, deletedAt: null },
      select: { id: true },
    });
  }

  /**
   * Counts active admins other than the given account, to answer "would this operation
   * leave any admin?". Never-signed-in counts as active; only blocked does not (FR-035).
   */
  countOtherActiveAdmins(organizationId: string, excludeUserId: string): Promise<number> {
    return this.prisma.user.count({
      where: {
        organizationId,
        deletedAt: null,
        id: { not: excludeUserId },
        status: { not: UserStatus.BANNED },
        userRoles: {
          some: {
            deletedAt: null,
            role: { name: RoleName.Admin, status: RoleStatus.ACTIVE, deletedAt: null },
          },
        },
      },
    });
  }

  listLinkedProviders(userId: string): Promise<{ provider: string }[]> {
    return this.prisma.userIdentity.findMany({
      where: { userId },
      select: { provider: true },
    });
  }

  private rowSelect() {
    return {
      id: true,
      email: true,
      username: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      profile: { select: { fullName: true } },
      userRoles: {
        where: { deletedAt: null, role: { deletedAt: null } },
        select: { role: { select: { name: true } } },
      },
    } satisfies Prisma.UserSelect;
  }
}
