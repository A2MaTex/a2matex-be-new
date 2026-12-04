import { Inject, Injectable } from '@nestjs/common';
import { PermissionType } from '../../entities/permission.model.ts';
import { RoleType } from '../../entities/role.schema.ts';
import { UserType } from '../../entities/user.model.ts';
import { RoleName } from '../constants/role.constant.ts';
import { RoleStatus, UserStatus } from '../constants/auth.constant.ts';
import { PrismaService } from '../services/prisma.service.ts';

type UserIncludeRolePermissionsType = UserType & {
  role: RoleType & { permissions: PermissionType[] };
};

export type WhereUniqueUserType = { id: string } | { email: string };

@Injectable()
export class SharedUserRepository {
  constructor(@Inject(PrismaService) private readonly prismaService: PrismaService) {}

  private get prisma() {
    return this.prismaService.getClient();
  }

  findUnique(where: WhereUniqueUserType): Promise<UserType | null> {
    return this.prisma.user.findFirst({
      where: {
        ...where,
        deletedAt: null,
      },
    });
  }

  async hasActiveTester(userId: string): Promise<boolean> {
    const tester = await this.prisma.user.findFirst({
      where: {
        id: userId,
        status: UserStatus.ACTIVE,
        deletedAt: null,
        userRoles: {
          some: {
            deletedAt: null,
            role: { name: RoleName.Tester, status: RoleStatus.ACTIVE, deletedAt: null },
          },
        },
      },
      select: { id: true },
    });
    return tester !== null;
  }

  /**
   * Drops every refresh token and deactivates the session record. Used when an admin
   * revokes access (FR-031) and when a password is reset through OTP or by an admin
   * (FR-053).
   *
   * a2matex-be had no equivalent: it could only delete one refresh token at a time, by id
   * or by token string.
   */
  async invalidateAllSessions(userId: string): Promise<void> {
    await this.prisma.refreshToken.deleteMany({
      where: { userId },
    });

    await this.prisma.device.updateMany({
      where: { userId, deletedAt: null },
      data: { isActive: false, updatedAt: new Date() },
    });
  }

  async findOneAdmin(): Promise<string | null> {
    const user = await this.prisma.user.findFirst({
      where: {
        deletedAt: null,
        userRoles: {
          some: {
            deletedAt: null,
            role: {
              name: { in: [RoleName.Admin] },
              deletedAt: null,
            },
          },
        },
      },
      select: { id: true },
    });

    return user?.id ?? null;
  }

  findUniqueIncludeRolePermissions(
    where: WhereUniqueUserType,
  ): Promise<UserIncludeRolePermissionsType | null> {
    return this.prisma.user
      .findFirst({
        where: {
          ...where,
          deletedAt: null,
        },
        include: {
          userRoles: {
            where: {
              deletedAt: null,
              role: {
                deletedAt: null,
              },
            },
            include: {
              role: {
                include: {
                  rolePermissions: {
                    where: {
                      deletedAt: null,
                      permission: {
                        deletedAt: null,
                      },
                    },
                    include: {
                      permission: true,
                    },
                  },
                },
              },
            },
            // No `take: 1`. FR-050 says one system role per account, but only the
            // application enforces that — no data constraint can. So load them all and
            // handle drift explicitly instead of taking an arbitrary first row.
          },
        },
      })
      .then((user) => {
        if (!user) {
          return null;
        }

        const userRoles = user.userRoles;
        if (userRoles.length === 0) {
          return null;
        }

        const { userRoles: _userRoles, ...userData } = user;
        const [primaryRole] = userRoles;
        const { rolePermissions, ...roleData } = primaryRole.role;
        let permissions = rolePermissions.map(({ permission }) => permission as PermissionType);

        if (userRoles.length > 1) {
          // Data drifted from the one-role invariant. Take the safest reading: effective
          // permissions are the intersection, not the union. A union would silently
          // escalate an account nobody meant to escalate.
          const sharedPermissionIds = userRoles
            .map((userRole) => new Set(userRole.role.rolePermissions.map((rp) => rp.permissionId)))
            .reduce((acc, ids) => new Set([...acc].filter((id) => ids.has(id))));
          permissions = permissions.filter((permission) => sharedPermissionIds.has(permission.id));
        }

        return {
          ...userData,
          role: {
            ...roleData,
            permissions,
          } as RoleType & { permissions: PermissionType[] },
        };
      });
  }

  update(where: { id: string }, data: Partial<UserType>): Promise<UserType> {
    return this.prisma.user.update({
      where: {
        ...where,
        deletedAt: null,
      },
      data,
    });
  }
}
