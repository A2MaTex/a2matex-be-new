import envConfig from '../shared/config.ts';
import { HashingService } from '../shared/services/hashing.service.ts';
import { PrismaService } from '../shared/services/prisma.service.ts';
import { RoleName } from '../shared/constants/role.constant.ts';
import { OrganizationStatus, RoleStatus, UserStatus } from '../shared/constants/auth.constant.ts';

const prisma = new PrismaService();
const hashingService = new HashingService();
const ADMIN_PROFILE_FULL_NAME = 'Admin';

const seedRoles = [
  {
    name: RoleName.Admin,
    description: 'Admin role',
  },
  {
    name: RoleName.Tester,
    description: 'Tester role',
  },
];

function getRequiredEnv(key: string) {
  const value = process.env[key];
  if (!value) {
    throw new Error(`${key} is required to seed the initial admin user`);
  }
  return value;
}

/**
 * Must run before the admin is created: every account belongs to an organization, so
 * skipping this breaks the seed on its first run against an empty database.
 */
async function findOrCreateOrganization() {
  const name = envConfig.ORGANIZATION_NAME;
  const slug = envConfig.ORGANIZATION_SLUG;

  // Look up by status, not by slug. The migration already inserts a default row; looking
  // up by slug would make an operator who sets a different ORGANIZATION_SLUG miss it and
  // create a second one — and two active organizations make
  // `getSingleActiveOrganizationId` throw, taking every sign-in door down with a 503.
  const active = await prisma.organization.findMany({
    where: { status: OrganizationStatus.ACTIVE, deletedAt: null },
    take: 2,
  });

  if (active.length > 1) {
    throw new Error(
      `Found ${active.length} active organizations. Feature 001 assumes exactly one; ` +
        'deactivate the extras before seeding or every sign-in flow will answer 503.',
    );
  }

  if (active.length === 1) {
    // Rename the bootstrap organization to the configured values instead of adding one.
    return prisma.organization.update({
      where: { id: active[0].id },
      data: { name, slug, updatedAt: new Date() },
    });
  }

  return prisma.organization.create({
    data: { name, slug, status: OrganizationStatus.ACTIVE },
  });
}

async function findOrCreateAdminUser(organizationId: string) {
  const username = getRequiredEnv('ADMIN_USERNAME');
  const email = getRequiredEnv('ADMIN_EMAIL');
  const password = getRequiredEnv('ADMIN_PASSWORD');
  const hashedPassword = await hashingService.hash(password);

  // Raw query rather than Prisma's `mode: 'insensitive'`, which compiles to ILIKE and
  // treats `%`/`_` in the argument as wildcards — `a_b@cty.com` could match a different
  // account.
  const [existingAdminUser] = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM "User"
    WHERE "organizationId" = ${organizationId}::uuid
      AND lower(email) = lower(${email})
      AND "deletedAt" IS NULL
    LIMIT 1
  `;

  if (existingAdminUser) {
    return prisma.user.update({
      where: {
        id: existingAdminUser.id,
      },
      data: {
        username,
        password: hashedPassword,
        status: UserStatus.ACTIVE,
        updatedAt: new Date(),
      },
    });
  }

  return prisma.user.create({
    data: {
      organizationId,
      username,
      email,
      password: hashedPassword,
      status: UserStatus.ACTIVE,
    },
  });
}

async function upsertAdminProfile(adminUser: { id: string; email: string }) {
  const existingProfile = await prisma.profile.findFirst({
    where: {
      userId: adminUser.id,
      deletedAt: null,
    },
    select: {
      id: true,
    },
  });

  if (existingProfile) {
    await prisma.profile.update({
      where: {
        id: existingProfile.id,
      },
      data: {
        fullName: ADMIN_PROFILE_FULL_NAME,
        email: adminUser.email,
        updatedById: adminUser.id,
        updatedAt: new Date(),
      },
    });

    return 'updated';
  }

  await prisma.profile.create({
    data: {
      userId: adminUser.id,
      fullName: ADMIN_PROFILE_FULL_NAME,
      email: adminUser.email,
      createdById: adminUser.id,
      updatedById: adminUser.id,
    },
  });

  return 'created';
}

async function upsertRoles(adminUserId: string) {
  let createdRoleCount = 0;
  let updatedRoleCount = 0;

  for (const roleData of seedRoles) {
    const existingRole = await prisma.role.findFirst({
      where: {
        name: roleData.name,
        deletedAt: null,
      },
    });

    if (existingRole) {
      await prisma.role.update({
        where: {
          id: existingRole.id,
        },
        data: {
          description: roleData.description,
          status: RoleStatus.ACTIVE,
          updatedById: adminUserId,
          updatedAt: new Date(),
        },
      });
      updatedRoleCount += 1;
      continue;
    }

    await prisma.role.create({
      data: {
        ...roleData,
        status: RoleStatus.ACTIVE,
        createdById: adminUserId,
        updatedById: adminUserId,
      },
    });
    createdRoleCount += 1;
  }

  return {
    createdRoleCount,
    updatedRoleCount,
  };
}

async function assignAdminRole(adminUserId: string) {
  const adminRole = await prisma.role.findFirstOrThrow({
    where: {
      name: RoleName.Admin,
      deletedAt: null,
    },
  });

  const existingUserRole = await prisma.userRole.findFirst({
    where: {
      userId: adminUserId,
      roleId: adminRole.id,
      deletedAt: null,
    },
  });

  if (existingUserRole) {
    return existingUserRole;
  }

  return prisma.userRole.create({
    data: {
      userId: adminUserId,
      roleId: adminRole.id,
    },
  });
}

async function main() {
  // Required order: organization -> admin -> roles -> role assignment.
  const organization = await findOrCreateOrganization();
  const adminUser = await findOrCreateAdminUser(organization.id);
  const adminProfileAction = await upsertAdminProfile(adminUser);
  const roleResult = await upsertRoles(adminUser.id);
  await assignAdminRole(adminUser.id);

  return {
    ...roleResult,
    organization,
    adminUser,
    adminProfileAction,
  };
}

main()
  .then(({ organization, adminUser, adminProfileAction, createdRoleCount, updatedRoleCount }) => {
    console.log(`Seeded organization: ${organization.name} (${organization.slug})`);
    console.log(`Created ${createdRoleCount} roles`);
    console.log(`Updated ${updatedRoleCount} roles`);
    console.log(`Seeded admin user: ${adminUser.email}`);
    console.log(`Admin profile ${adminProfileAction}`);
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
