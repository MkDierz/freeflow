-- CreateEnum
CREATE TYPE "OfferingType" AS ENUM ('PRODUCT', 'SERVICE', 'BUNDLE');

-- CreateEnum
CREATE TYPE "OfferingStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PaymentTiming" AS ENUM ('BEFORE_FULFILLMENT', 'BEFORE_COMPLETION');

-- CreateEnum
CREATE TYPE "WorkflowActorType" AS ENUM ('STAFF', 'ASSIGNEE', 'PROJECT_MANAGER', 'CLIENT');

-- CreateEnum
CREATE TYPE "WorkflowTransitionKind" AS ENUM ('COMPLETE', 'APPROVE', 'DECLINE', 'REVERT', 'CUSTOM');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('BOOKED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'PAYMENT_CLAIMED', 'PAID', 'REFUNDED');

-- CreateEnum
CREATE TYPE "OrderSource" AS ENUM ('CLIENT_BOOKING', 'STAFF_MANUAL_SALE');

-- CreateEnum
CREATE TYPE "WorkflowStepStatus" AS ENUM ('PENDING', 'ACTIVE', 'COMPLETED', 'SKIPPED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TaskPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

-- DropIndex
DROP INDEX "Role_companyId_idx";

-- AlterTable
ALTER TABLE "MembershipFinanceCategory" RENAME CONSTRAINT "UserFinanceCategory_pkey" TO "MembershipFinanceCategory_pkey";

-- AlterTable
ALTER TABLE "MembershipFinanceTag" RENAME CONSTRAINT "UserFinanceTag_pkey" TO "MembershipFinanceTag_pkey";

-- CreateTable
CREATE TABLE "CompanyCommerceSettings" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "storeVisibility" "BlogVisibility" NOT NULL DEFAULT 'DISABLED',
    "storeDisplayName" TEXT,
    "storeDescription" TEXT,
    "paymentInstructions" TEXT,
    "defaultSalesWalletId" TEXT,
    "defaultSalesCategoryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyCommerceSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Offering" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "type" "OfferingType" NOT NULL,
    "status" "OfferingStatus" NOT NULL DEFAULT 'DRAFT',
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "coverImage" TEXT,
    "coverImageAlt" TEXT,
    "price" DECIMAL(19,4) NOT NULL,
    "currencyId" TEXT NOT NULL,
    "processingTimeDays" INTEGER NOT NULL DEFAULT 0,
    "processingTimeLabel" TEXT,
    "paymentTiming" "PaymentTiming" NOT NULL DEFAULT 'BEFORE_FULFILLMENT',
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "publishedAt" TIMESTAMP(3),
    "createdByMembershipId" TEXT,
    "updatedByMembershipId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Offering_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfferingComponent" (
    "id" TEXT NOT NULL,
    "bundleOfferingId" TEXT NOT NULL,
    "componentOfferingId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "OfferingComponent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowStepDefinition" (
    "id" TEXT NOT NULL,
    "offeringId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "instructions" TEXT NOT NULL DEFAULT '',
    "actorType" "WorkflowActorType" NOT NULL DEFAULT 'STAFF',
    "clientVisible" BOOLEAN NOT NULL DEFAULT false,
    "isStart" BOOLEAN NOT NULL DEFAULT false,
    "isTerminal" BOOLEAN NOT NULL DEFAULT false,
    "requiresPayment" BOOLEAN NOT NULL DEFAULT false,
    "estimatedDurationMinutes" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "WorkflowStepDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowTransitionDefinition" (
    "id" TEXT NOT NULL,
    "offeringId" TEXT NOT NULL,
    "fromStepId" TEXT NOT NULL,
    "toStepId" TEXT,
    "label" TEXT NOT NULL,
    "kind" "WorkflowTransitionKind" NOT NULL DEFAULT 'COMPLETE',
    "requiresNote" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "WorkflowTransitionDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyClient" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "userId" TEXT,
    "displayName" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyClient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "buyerUserId" TEXT,
    "offeringId" TEXT NOT NULL,
    "source" "OrderSource" NOT NULL,
    "offeringTitle" TEXT NOT NULL,
    "offeringType" "OfferingType" NOT NULL,
    "unitPrice" DECIMAL(19,4) NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "totalAmount" DECIMAL(19,4) NOT NULL,
    "currencyId" TEXT NOT NULL,
    "paymentTiming" "PaymentTiming" NOT NULL,
    "clientNameSnapshot" TEXT NOT NULL,
    "clientEmailSnapshot" TEXT,
    "clientPhoneSnapshot" TEXT,
    "requirementsNote" TEXT,
    "requestedDate" TIMESTAMP(3),
    "status" "OrderStatus" NOT NULL DEFAULT 'BOOKED',
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "financeTransactionId" TEXT,
    "paymentReference" TEXT,
    "paymentClaimNote" TEXT,
    "paymentClaimedAt" TIMESTAMP(3),
    "paidVerifiedAt" TIMESTAMP(3),
    "paidVerifiedByMembershipId" TEXT,
    "projectManagerMembershipId" TEXT,
    "createdByMembershipId" TEXT,
    "estimatedCompletionAt" TIMESTAMP(3),
    "actualCompletedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancellationNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderBundleLine" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "componentOfferingId" TEXT,
    "nameSnapshot" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "OrderBundleLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderWorkflowStep" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "sourceStepId" TEXT,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "instructions" TEXT NOT NULL DEFAULT '',
    "actorType" "WorkflowActorType" NOT NULL DEFAULT 'STAFF',
    "clientVisible" BOOLEAN NOT NULL DEFAULT false,
    "isStart" BOOLEAN NOT NULL DEFAULT false,
    "isTerminal" BOOLEAN NOT NULL DEFAULT false,
    "requiresPayment" BOOLEAN NOT NULL DEFAULT false,
    "estimatedDurationMinutes" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "status" "WorkflowStepStatus" NOT NULL DEFAULT 'PENDING',
    "assigneeMembershipId" TEXT,
    "visitCount" INTEGER NOT NULL DEFAULT 0,
    "enteredAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "OrderWorkflowStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderWorkflowTransition" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "fromStepId" TEXT NOT NULL,
    "toStepId" TEXT,
    "label" TEXT NOT NULL,
    "kind" "WorkflowTransitionKind" NOT NULL DEFAULT 'COMPLETE',
    "requiresNote" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "OrderWorkflowTransition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderStepHistory" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "fromStepId" TEXT,
    "toStepId" TEXT,
    "fromStepName" TEXT,
    "toStepName" TEXT,
    "label" TEXT NOT NULL,
    "kind" "WorkflowTransitionKind" NOT NULL DEFAULT 'COMPLETE',
    "note" TEXT,
    "actorUserId" TEXT,
    "actorMembershipId" TEXT,
    "actorType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderStepHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderTask" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderStepId" TEXT,
    "parentTaskId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "status" "TaskStatus" NOT NULL DEFAULT 'TODO',
    "priority" "TaskPriority" NOT NULL DEFAULT 'NORMAL',
    "isRequired" BOOLEAN NOT NULL DEFAULT true,
    "assigneeMembershipId" TEXT,
    "createdByMembershipId" TEXT,
    "dueAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "stepVisitNumber" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderTask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CompanyCommerceSettings_companyId_key" ON "CompanyCommerceSettings"("companyId");

-- CreateIndex
CREATE INDEX "CompanyCommerceSettings_defaultSalesWalletId_idx" ON "CompanyCommerceSettings"("defaultSalesWalletId");

-- CreateIndex
CREATE INDEX "CompanyCommerceSettings_defaultSalesCategoryId_idx" ON "CompanyCommerceSettings"("defaultSalesCategoryId");

-- CreateIndex
CREATE INDEX "Offering_companyId_status_idx" ON "Offering"("companyId", "status");

-- CreateIndex
CREATE INDEX "Offering_companyId_type_idx" ON "Offering"("companyId", "type");

-- CreateIndex
CREATE INDEX "Offering_publishedAt_idx" ON "Offering"("publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Offering_companyId_slug_key" ON "Offering"("companyId", "slug");

-- CreateIndex
CREATE INDEX "OfferingComponent_componentOfferingId_idx" ON "OfferingComponent"("componentOfferingId");

-- CreateIndex
CREATE UNIQUE INDEX "OfferingComponent_bundleOfferingId_componentOfferingId_key" ON "OfferingComponent"("bundleOfferingId", "componentOfferingId");

-- CreateIndex
CREATE INDEX "WorkflowStepDefinition_offeringId_sortOrder_idx" ON "WorkflowStepDefinition"("offeringId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowStepDefinition_offeringId_key_key" ON "WorkflowStepDefinition"("offeringId", "key");

-- CreateIndex
CREATE INDEX "WorkflowTransitionDefinition_offeringId_idx" ON "WorkflowTransitionDefinition"("offeringId");

-- CreateIndex
CREATE INDEX "WorkflowTransitionDefinition_fromStepId_idx" ON "WorkflowTransitionDefinition"("fromStepId");

-- CreateIndex
CREATE INDEX "WorkflowTransitionDefinition_toStepId_idx" ON "WorkflowTransitionDefinition"("toStepId");

-- CreateIndex
CREATE INDEX "CompanyClient_companyId_displayName_idx" ON "CompanyClient"("companyId", "displayName");

-- CreateIndex
CREATE INDEX "CompanyClient_userId_idx" ON "CompanyClient"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyClient_companyId_userId_key" ON "CompanyClient"("companyId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_financeTransactionId_key" ON "Order"("financeTransactionId");

-- CreateIndex
CREATE INDEX "Order_companyId_status_idx" ON "Order"("companyId", "status");

-- CreateIndex
CREATE INDEX "Order_companyId_paymentStatus_idx" ON "Order"("companyId", "paymentStatus");

-- CreateIndex
CREATE INDEX "Order_companyId_createdAt_idx" ON "Order"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Order_buyerUserId_createdAt_idx" ON "Order"("buyerUserId", "createdAt");

-- CreateIndex
CREATE INDEX "Order_projectManagerMembershipId_idx" ON "Order"("projectManagerMembershipId");

-- CreateIndex
CREATE INDEX "Order_offeringId_idx" ON "Order"("offeringId");

-- CreateIndex
CREATE INDEX "OrderBundleLine_orderId_idx" ON "OrderBundleLine"("orderId");

-- CreateIndex
CREATE INDEX "OrderWorkflowStep_orderId_status_idx" ON "OrderWorkflowStep"("orderId", "status");

-- CreateIndex
CREATE INDEX "OrderWorkflowStep_assigneeMembershipId_idx" ON "OrderWorkflowStep"("assigneeMembershipId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderWorkflowStep_orderId_key_key" ON "OrderWorkflowStep"("orderId", "key");

-- CreateIndex
CREATE INDEX "OrderWorkflowTransition_orderId_idx" ON "OrderWorkflowTransition"("orderId");

-- CreateIndex
CREATE INDEX "OrderWorkflowTransition_fromStepId_idx" ON "OrderWorkflowTransition"("fromStepId");

-- CreateIndex
CREATE INDEX "OrderStepHistory_orderId_createdAt_idx" ON "OrderStepHistory"("orderId", "createdAt");

-- CreateIndex
CREATE INDEX "OrderTask_companyId_status_idx" ON "OrderTask"("companyId", "status");

-- CreateIndex
CREATE INDEX "OrderTask_orderId_orderStepId_idx" ON "OrderTask"("orderId", "orderStepId");

-- CreateIndex
CREATE INDEX "OrderTask_assigneeMembershipId_status_idx" ON "OrderTask"("assigneeMembershipId", "status");

-- CreateIndex
CREATE INDEX "OrderTask_dueAt_idx" ON "OrderTask"("dueAt");

-- AddForeignKey
ALTER TABLE "CompanyCommerceSettings" ADD CONSTRAINT "CompanyCommerceSettings_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyCommerceSettings" ADD CONSTRAINT "CompanyCommerceSettings_defaultSalesWalletId_fkey" FOREIGN KEY ("defaultSalesWalletId") REFERENCES "FinanceWallet"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyCommerceSettings" ADD CONSTRAINT "CompanyCommerceSettings_defaultSalesCategoryId_fkey" FOREIGN KEY ("defaultSalesCategoryId") REFERENCES "FinanceCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Offering" ADD CONSTRAINT "Offering_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Offering" ADD CONSTRAINT "Offering_currencyId_fkey" FOREIGN KEY ("currencyId") REFERENCES "FinanceCurrency"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Offering" ADD CONSTRAINT "Offering_createdByMembershipId_fkey" FOREIGN KEY ("createdByMembershipId") REFERENCES "company_membership"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Offering" ADD CONSTRAINT "Offering_updatedByMembershipId_fkey" FOREIGN KEY ("updatedByMembershipId") REFERENCES "company_membership"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferingComponent" ADD CONSTRAINT "OfferingComponent_bundleOfferingId_fkey" FOREIGN KEY ("bundleOfferingId") REFERENCES "Offering"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferingComponent" ADD CONSTRAINT "OfferingComponent_componentOfferingId_fkey" FOREIGN KEY ("componentOfferingId") REFERENCES "Offering"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowStepDefinition" ADD CONSTRAINT "WorkflowStepDefinition_offeringId_fkey" FOREIGN KEY ("offeringId") REFERENCES "Offering"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTransitionDefinition" ADD CONSTRAINT "WorkflowTransitionDefinition_offeringId_fkey" FOREIGN KEY ("offeringId") REFERENCES "Offering"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTransitionDefinition" ADD CONSTRAINT "WorkflowTransitionDefinition_fromStepId_fkey" FOREIGN KEY ("fromStepId") REFERENCES "WorkflowStepDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTransitionDefinition" ADD CONSTRAINT "WorkflowTransitionDefinition_toStepId_fkey" FOREIGN KEY ("toStepId") REFERENCES "WorkflowStepDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyClient" ADD CONSTRAINT "CompanyClient_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyClient" ADD CONSTRAINT "CompanyClient_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "CompanyClient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_buyerUserId_fkey" FOREIGN KEY ("buyerUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_offeringId_fkey" FOREIGN KEY ("offeringId") REFERENCES "Offering"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_currencyId_fkey" FOREIGN KEY ("currencyId") REFERENCES "FinanceCurrency"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_financeTransactionId_fkey" FOREIGN KEY ("financeTransactionId") REFERENCES "FinanceTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_paidVerifiedByMembershipId_fkey" FOREIGN KEY ("paidVerifiedByMembershipId") REFERENCES "company_membership"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_projectManagerMembershipId_fkey" FOREIGN KEY ("projectManagerMembershipId") REFERENCES "company_membership"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_createdByMembershipId_fkey" FOREIGN KEY ("createdByMembershipId") REFERENCES "company_membership"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderBundleLine" ADD CONSTRAINT "OrderBundleLine_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderWorkflowStep" ADD CONSTRAINT "OrderWorkflowStep_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderWorkflowStep" ADD CONSTRAINT "OrderWorkflowStep_sourceStepId_fkey" FOREIGN KEY ("sourceStepId") REFERENCES "WorkflowStepDefinition"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderWorkflowStep" ADD CONSTRAINT "OrderWorkflowStep_assigneeMembershipId_fkey" FOREIGN KEY ("assigneeMembershipId") REFERENCES "company_membership"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderWorkflowTransition" ADD CONSTRAINT "OrderWorkflowTransition_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderWorkflowTransition" ADD CONSTRAINT "OrderWorkflowTransition_fromStepId_fkey" FOREIGN KEY ("fromStepId") REFERENCES "OrderWorkflowStep"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderWorkflowTransition" ADD CONSTRAINT "OrderWorkflowTransition_toStepId_fkey" FOREIGN KEY ("toStepId") REFERENCES "OrderWorkflowStep"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderStepHistory" ADD CONSTRAINT "OrderStepHistory_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderTask" ADD CONSTRAINT "OrderTask_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderTask" ADD CONSTRAINT "OrderTask_orderStepId_fkey" FOREIGN KEY ("orderStepId") REFERENCES "OrderWorkflowStep"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderTask" ADD CONSTRAINT "OrderTask_parentTaskId_fkey" FOREIGN KEY ("parentTaskId") REFERENCES "OrderTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderTask" ADD CONSTRAINT "OrderTask_assigneeMembershipId_fkey" FOREIGN KEY ("assigneeMembershipId") REFERENCES "company_membership"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderTask" ADD CONSTRAINT "OrderTask_createdByMembershipId_fkey" FOREIGN KEY ("createdByMembershipId") REFERENCES "company_membership"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Backfill (hand-appended): commerce feature catalog + template roles for
-- existing companies. Mirrors prisma/seed.ts FEATURE_DEFS + ROLE_TEMPLATES
-- in lib/companies.ts. Idempotent; safe on fresh and populated databases.
-- ---------------------------------------------------------------------------

INSERT INTO "Feature" ("id", "key", "name", "description")
VALUES
  (replace(gen_random_uuid()::text, '-', ''), 'offerings', 'Offerings', 'Products, services, bundles + workflow templates'),
  (replace(gen_random_uuid()::text, '-', ''), 'orders', 'Orders', 'Company orders, clients, and manual sales'),
  (replace(gen_random_uuid()::text, '-', ''), 'tasks', 'Tasks', 'Order workflow tasks and subtasks'),
  (replace(gen_random_uuid()::text, '-', ''), 'payments', 'Payments', 'Verify manual client payments into finance')
ON CONFLICT ("key") DO NOTHING;

-- New template roles for every existing company.
INSERT INTO "Role" ("id", "companyId", "key", "name", "description", "disabled", "createdAt", "updatedAt")
SELECT
  replace(gen_random_uuid()::text, '-', ''),
  c."id",
  t.key,
  t.name,
  t.description,
  false,
  NOW(),
  NOW()
FROM "company" c
CROSS JOIN (VALUES
  ('pm', 'Project Manager', 'Manages this company''s offerings, orders, workflow, and tasks; cannot verify payments or access finance.'),
  ('worker', 'Worker', 'Works on tasks assigned to them across this company''s orders.'),
  ('pm-worker', 'PM / Worker', 'Combined project manager and worker: manages offerings/orders/tasks and completes assigned work.')
) AS t(key, name, description)
ON CONFLICT ("companyId", "key") DO NOTHING;

-- Feature mappings for the new roles.
INSERT INTO "role_feature" ("roleId", "featureId")
SELECT r."id", f."id"
FROM "Role" r
JOIN "Feature" f ON f."key" IN ('dashboard', 'offerings', 'orders', 'tasks')
WHERE r."key" IN ('pm', 'pm-worker')
ON CONFLICT ("roleId", "featureId") DO NOTHING;

INSERT INTO "role_feature" ("roleId", "featureId")
SELECT r."id", f."id"
FROM "Role" r
JOIN "Feature" f ON f."key" IN ('dashboard', 'tasks')
WHERE r."key" = 'worker'
ON CONFLICT ("roleId", "featureId") DO NOTHING;

-- Existing admin/finance template roles gain the commerce features too.
INSERT INTO "role_feature" ("roleId", "featureId")
SELECT r."id", f."id"
FROM "Role" r
JOIN "Feature" f ON f."key" IN ('offerings', 'orders', 'tasks', 'payments')
WHERE r."key" = 'admin'
ON CONFLICT ("roleId", "featureId") DO NOTHING;

INSERT INTO "role_feature" ("roleId", "featureId")
SELECT r."id", f."id"
FROM "Role" r
JOIN "Feature" f ON f."key" = 'payments'
WHERE r."key" = 'finance'
ON CONFLICT ("roleId", "featureId") DO NOTHING;
