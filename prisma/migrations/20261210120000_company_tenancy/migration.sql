-- Company tenancy: every user belongs to one or more companies via
-- CompanyMembership (one role per membership); posts, tags, and finance data
-- are scoped to a company. Existing data is backfilled onto a default
-- "freeflow" company. Platform system finance categories/tags keep
-- companyId = NULL (templates); company-created ones are company-scoped.
-- The one-main-wallet partial unique index moves from per-user to
-- per-company.

CREATE TYPE "BlogVisibility" AS ENUM ('PUBLIC', 'PRIVATE', 'DISABLED');

CREATE TABLE "company" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "blogVisibility" "BlogVisibility" NOT NULL DEFAULT 'PUBLIC',
    "blogDisplayName" TEXT,
    "blogDescription" TEXT,
    "logoUrl" TEXT,
    "disabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "company_slug_key" ON "company"("slug");

INSERT INTO "company" ("id", "name", "slug", "blogVisibility", "blogDisplayName", "createdAt", "updatedAt")
VALUES ('company_default', 'Freeflow', 'freeflow', 'PUBLIC', 'Freeflow', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

ALTER TABLE "user" ADD COLUMN "isPlatformAdmin" BOOLEAN NOT NULL DEFAULT false;

UPDATE "user" SET "isPlatformAdmin" = true
WHERE "id" IN (
    SELECT ur."userId" FROM "user_role" ur
    JOIN "Role" r ON r."id" = ur."roleId"
    WHERE r."key" = 'admin'
);

ALTER TABLE "Role" ADD COLUMN "companyId" TEXT;
UPDATE "Role" SET "companyId" = 'company_default';
ALTER TABLE "Role" ALTER COLUMN "companyId" SET NOT NULL;
ALTER TABLE "Role" ADD CONSTRAINT "Role_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
DROP INDEX "Role_key_key";
CREATE UNIQUE INDEX "Role_companyId_key_key" ON "Role"("companyId", "key");
CREATE INDEX "Role_companyId_idx" ON "Role"("companyId");

CREATE TABLE "company_membership" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "disabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_membership_pkey" PRIMARY KEY ("id")
);

INSERT INTO "company_membership" ("id", "userId", "companyId", "roleId", "disabled", "createdAt", "updatedAt")
SELECT
    md5(random()::text || s."userId" || s."roleId"),
    s."userId",
    'company_default',
    s."roleId",
    false,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM (
    SELECT DISTINCT ON (ur."userId") ur."userId", ur."roleId"
    FROM "user_role" ur
    JOIN "Role" r ON r."id" = ur."roleId"
    ORDER BY ur."userId", CASE WHEN r."key" = 'admin' THEN 0 ELSE 1 END, ur."roleId"
) s;

CREATE UNIQUE INDEX "company_membership_userId_companyId_key" ON "company_membership"("userId", "companyId");
CREATE INDEX "company_membership_companyId_idx" ON "company_membership"("companyId");
CREATE INDEX "company_membership_roleId_idx" ON "company_membership"("roleId");

ALTER TABLE "company_membership" ADD CONSTRAINT "company_membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "company_membership" ADD CONSTRAINT "company_membership_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "company_membership" ADD CONSTRAINT "company_membership_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DROP TABLE "user_role";

ALTER TABLE "Post" ADD COLUMN "companyId" TEXT;
UPDATE "Post" SET "companyId" = 'company_default';
ALTER TABLE "Post" ALTER COLUMN "companyId" SET NOT NULL;
ALTER TABLE "Post" ADD CONSTRAINT "Post_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
DROP INDEX "Post_slug_key";
CREATE UNIQUE INDEX "Post_companyId_slug_key" ON "Post"("companyId", "slug");
CREATE INDEX "Post_companyId_published_idx" ON "Post"("companyId", "published");

ALTER TABLE "Tag" ADD COLUMN "companyId" TEXT;
UPDATE "Tag" SET "companyId" = 'company_default';
ALTER TABLE "Tag" ALTER COLUMN "companyId" SET NOT NULL;
ALTER TABLE "Tag" ADD CONSTRAINT "Tag_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
DROP INDEX "Tag_slug_key";
CREATE UNIQUE INDEX "Tag_companyId_slug_key" ON "Tag"("companyId", "slug");
CREATE INDEX "Tag_companyId_idx" ON "Tag"("companyId");

ALTER TABLE "FinanceWallet" ADD COLUMN "companyId" TEXT;
ALTER TABLE "FinanceWallet" ADD COLUMN "createdById" TEXT;
UPDATE "FinanceWallet" SET "companyId" = 'company_default', "createdById" = "userId";
ALTER TABLE "FinanceWallet" ALTER COLUMN "companyId" SET NOT NULL;
ALTER TABLE "FinanceWallet" DROP CONSTRAINT "FinanceWallet_userId_fkey";
ALTER TABLE "FinanceWallet" ADD CONSTRAINT "FinanceWallet_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FinanceWallet" ADD CONSTRAINT "FinanceWallet_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
DROP INDEX "FinanceWallet_one_main_per_user";
CREATE UNIQUE INDEX "FinanceWallet_one_main_per_company" ON "FinanceWallet"("companyId") WHERE "isMain" = true;
DROP INDEX "FinanceWallet_userId_isMain_idx";
DROP INDEX "FinanceWallet_userId_archivedAt_idx";
CREATE INDEX "FinanceWallet_companyId_isMain_idx" ON "FinanceWallet"("companyId", "isMain");
CREATE INDEX "FinanceWallet_companyId_archivedAt_idx" ON "FinanceWallet"("companyId", "archivedAt");
ALTER TABLE "FinanceWallet" DROP COLUMN "userId";

ALTER TABLE "FinanceTransaction" ADD COLUMN "companyId" TEXT;
ALTER TABLE "FinanceTransaction" ADD COLUMN "createdById" TEXT;
UPDATE "FinanceTransaction" ft
SET "companyId" = w."companyId", "createdById" = ft."userId"
FROM "FinanceWallet" w
WHERE w."id" = ft."walletId";
UPDATE "FinanceTransaction" SET "companyId" = 'company_default' WHERE "companyId" IS NULL;
ALTER TABLE "FinanceTransaction" ALTER COLUMN "companyId" SET NOT NULL;
ALTER TABLE "FinanceTransaction" DROP CONSTRAINT "FinanceTransaction_userId_fkey";
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
DROP INDEX "FinanceTransaction_userId_occurredAt_idx";
DROP INDEX "FinanceTransaction_userId_type_idx";
CREATE INDEX "FinanceTransaction_companyId_occurredAt_idx" ON "FinanceTransaction"("companyId", "occurredAt");
CREATE INDEX "FinanceTransaction_companyId_type_idx" ON "FinanceTransaction"("companyId", "type");
ALTER TABLE "FinanceTransaction" DROP COLUMN "userId";

ALTER TABLE "FinanceCategory" ADD COLUMN "companyId" TEXT;
UPDATE "FinanceCategory" SET "companyId" = 'company_default' WHERE "isSystem" = false;
ALTER TABLE "FinanceCategory" ADD CONSTRAINT "FinanceCategory_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
DROP INDEX "FinanceCategory_nameKey_key";
CREATE UNIQUE INDEX "FinanceCategory_companyId_nameKey_key" ON "FinanceCategory"("companyId", "nameKey");
CREATE INDEX "FinanceCategory_companyId_idx" ON "FinanceCategory"("companyId");

ALTER TABLE "FinanceTag" ADD COLUMN "companyId" TEXT;
UPDATE "FinanceTag" SET "companyId" = 'company_default' WHERE "isSystem" = false;
ALTER TABLE "FinanceTag" ADD CONSTRAINT "FinanceTag_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
DROP INDEX "FinanceTag_slug_key";
CREATE UNIQUE INDEX "FinanceTag_companyId_slug_key" ON "FinanceTag"("companyId", "slug");

ALTER TABLE "UserFinanceCategory" RENAME TO "MembershipFinanceCategory";
ALTER TABLE "MembershipFinanceCategory" RENAME COLUMN "userId" TO "membershipId";
ALTER TABLE "MembershipFinanceCategory" DROP CONSTRAINT "UserFinanceCategory_userId_fkey";
ALTER TABLE "MembershipFinanceCategory" DROP CONSTRAINT "UserFinanceCategory_categoryId_fkey";
UPDATE "MembershipFinanceCategory" mfc
SET "membershipId" = cm."id"
FROM "company_membership" cm
WHERE cm."userId" = mfc."membershipId" AND cm."companyId" = 'company_default';
DELETE FROM "MembershipFinanceCategory"
WHERE "membershipId" NOT IN (SELECT "id" FROM "company_membership");
ALTER TABLE "MembershipFinanceCategory" ALTER COLUMN "membershipId" SET NOT NULL;
ALTER TABLE "MembershipFinanceCategory" ADD CONSTRAINT "MembershipFinanceCategory_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "company_membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MembershipFinanceCategory" ADD CONSTRAINT "MembershipFinanceCategory_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "FinanceCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;
DROP INDEX "UserFinanceCategory_userId_categoryId_key";
DROP INDEX "UserFinanceCategory_categoryId_idx";
CREATE UNIQUE INDEX "MembershipFinanceCategory_membershipId_categoryId_key" ON "MembershipFinanceCategory"("membershipId", "categoryId");
CREATE INDEX "MembershipFinanceCategory_categoryId_idx" ON "MembershipFinanceCategory"("categoryId");

ALTER TABLE "UserFinanceTag" RENAME TO "MembershipFinanceTag";
ALTER TABLE "MembershipFinanceTag" RENAME COLUMN "userId" TO "membershipId";
ALTER TABLE "MembershipFinanceTag" DROP CONSTRAINT "UserFinanceTag_userId_fkey";
ALTER TABLE "MembershipFinanceTag" DROP CONSTRAINT "UserFinanceTag_tagId_fkey";
UPDATE "MembershipFinanceTag" mft
SET "membershipId" = cm."id"
FROM "company_membership" cm
WHERE cm."userId" = mft."membershipId" AND cm."companyId" = 'company_default';
DELETE FROM "MembershipFinanceTag"
WHERE "membershipId" NOT IN (SELECT "id" FROM "company_membership");
ALTER TABLE "MembershipFinanceTag" ALTER COLUMN "membershipId" SET NOT NULL;
ALTER TABLE "MembershipFinanceTag" ADD CONSTRAINT "MembershipFinanceTag_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "company_membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MembershipFinanceTag" ADD CONSTRAINT "MembershipFinanceTag_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "FinanceTag"("id") ON DELETE CASCADE ON UPDATE CASCADE;
DROP INDEX "UserFinanceTag_userId_tagId_key";
DROP INDEX "UserFinanceTag_tagId_idx";
CREATE UNIQUE INDEX "MembershipFinanceTag_membershipId_tagId_key" ON "MembershipFinanceTag"("membershipId", "tagId");
CREATE INDEX "MembershipFinanceTag_tagId_idx" ON "MembershipFinanceTag"("tagId");
