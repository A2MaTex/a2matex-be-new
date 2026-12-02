-- Feature 001-auth-invite-only
--
-- Every schema change for the feature lives in this one migration (Principle III).
-- Statement order matters: create Organization -> add nullable column -> backfill ->
-- set NOT NULL -> add foreign keys and indexes. Any other order fails on a database
-- that already holds data.

-- ---------------------------------------------------------------------------
-- 1. Organization
-- ---------------------------------------------------------------------------

CREATE TYPE "OrganizationStatus" AS ENUM ('ACTIVE', 'INACTIVE');

CREATE TABLE "Organization" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(255) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "status" "OrganizationStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updatedAt" TIMESTAMPTZ(6),
    "deletedAt" TIMESTAMPTZ(6),

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Organization_slug_idx"
    ON "Organization" ("slug") WHERE "deletedAt" IS NULL;

-- Default organization for databases that already hold data. On an empty database this
-- row is still created and the seed script reuses it instead of adding a second one.
INSERT INTO "Organization" ("name", "slug")
VALUES ('A2MaTeX', 'a2matex');

-- ---------------------------------------------------------------------------
-- 2. User: attach to an organization
-- ---------------------------------------------------------------------------

ALTER TABLE "User" ADD COLUMN "organizationId" UUID;

UPDATE "User"
SET "organizationId" = (SELECT "id" FROM "Organization" WHERE "slug" = 'a2matex');

ALTER TABLE "User" ALTER COLUMN "organizationId" SET NOT NULL;

ALTER TABLE "User"
    ADD CONSTRAINT "User_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE NO ACTION ON UPDATE NO ACTION;

-- These two indexes are why schema.prisma carries the expression-index note: Prisma
-- cannot express an index on an expression, so they exist only here.
--
-- `lower()` applies to BOTH email and username: FR-004 requires both to be
-- case-insensitive. The WHERE clause keeps soft-deleted rows from holding a slot.
CREATE UNIQUE INDEX "User_organizationId_email_idx"
    ON "User" ("organizationId", lower(email)) WHERE "deletedAt" IS NULL;

CREATE UNIQUE INDEX "User_organizationId_username_idx"
    ON "User" ("organizationId", lower(username)) WHERE "deletedAt" IS NULL;

-- ---------------------------------------------------------------------------
-- 3. UserIdentity: scope the uniqueness to an organization
-- ---------------------------------------------------------------------------

ALTER TABLE "UserIdentity" ADD COLUMN "organizationId" UUID;

UPDATE "UserIdentity" ui
SET "organizationId" = u."organizationId"
FROM "User" u
WHERE ui."userId" = u."id";

ALTER TABLE "UserIdentity" ALTER COLUMN "organizationId" SET NOT NULL;

ALTER TABLE "UserIdentity"
    ADD CONSTRAINT "UserIdentity_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE NO ACTION ON UPDATE NO ACTION;

-- The old system-wide constraint gives way to an organization-scoped one.
-- `UserIdentity_userId_provider_idx` is left alone: it enforces one link per provider
-- per account, which is a different rule.
DROP INDEX "UserIdentity_provider_providerUserId_idx";

CREATE UNIQUE INDEX "UserIdentity_organizationId_provider_providerUserId_idx"
    ON "UserIdentity" ("organizationId", "provider", "providerUserId");

-- ---------------------------------------------------------------------------
-- 4. VerificationCode: organization scope and a failed-attempt counter
-- ---------------------------------------------------------------------------

ALTER TABLE "VerificationCode" ADD COLUMN "organizationId" UUID;
ALTER TABLE "VerificationCode" ADD COLUMN "failedAttempts" INTEGER NOT NULL DEFAULT 0;

UPDATE "VerificationCode"
SET "organizationId" = (SELECT "id" FROM "Organization" WHERE "slug" = 'a2matex');

ALTER TABLE "VerificationCode" ALTER COLUMN "organizationId" SET NOT NULL;

ALTER TABLE "VerificationCode"
    ADD CONSTRAINT "VerificationCode_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE NO ACTION ON UPDATE NO ACTION;

DROP INDEX "VerificationCode_email_type_idx";

CREATE UNIQUE INDEX "VerificationCode_organizationId_email_type_idx"
    ON "VerificationCode" ("organizationId", "email", "type") WHERE "deletedAt" IS NULL;

-- ---------------------------------------------------------------------------
-- 5. Rename the CUSTOMER role to TESTER
-- ---------------------------------------------------------------------------
--
-- The role name is DATA, not an enum, and it is looked up by name. Changing the constant
-- in source without updating this row makes the default-role lookup fail at startup.
-- Guarded so the migration applies to an empty database as well as a seeded one.

UPDATE "Role"
SET "name" = 'TESTER',
    "description" = 'Tester role',
    "updatedAt" = now()
WHERE "name" = 'CUSTOMER' AND "deletedAt" IS NULL;
