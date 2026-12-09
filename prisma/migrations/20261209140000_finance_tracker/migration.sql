-- CreateEnum
CREATE TYPE "FinanceTransactionType" AS ENUM ('INCOME', 'EXPENSE', 'TRANSFER', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "FinanceDirection" AS ENUM ('INFLOW', 'OUTFLOW');

-- CreateTable
CREATE TABLE "FinanceCurrency" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "decimalPlaces" INTEGER NOT NULL DEFAULT 2,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinanceCurrency_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinanceWallet" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "currencyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "balance" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "initialBalance" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "isMain" BOOLEAN NOT NULL DEFAULT false,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinanceWallet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinanceCategory" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "parentId" TEXT,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinanceCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserFinanceCategory" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "isHidden" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserFinanceCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinanceTag" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinanceTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserFinanceTag" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserFinanceTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinanceTransaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "walletId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "type" "FinanceTransactionType" NOT NULL,
    "direction" "FinanceDirection" NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "transferGroupId" TEXT,
    "note" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinanceTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinanceTransactionTag" (
    "transactionId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,

    CONSTRAINT "FinanceTransactionTag_pkey" PRIMARY KEY ("transactionId","tagId")
);

-- CreateIndex
CREATE UNIQUE INDEX "FinanceCurrency_code_key" ON "FinanceCurrency"("code");

-- CreateIndex
CREATE INDEX "FinanceCurrency_isActive_idx" ON "FinanceCurrency"("isActive");

-- CreateIndex
CREATE INDEX "FinanceWallet_userId_isMain_idx" ON "FinanceWallet"("userId", "isMain");

-- CreateIndex
CREATE INDEX "FinanceWallet_userId_archivedAt_idx" ON "FinanceWallet"("userId", "archivedAt");

-- CreateIndex
CREATE INDEX "FinanceWallet_currencyId_idx" ON "FinanceWallet"("currencyId");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceCategory_nameKey_key" ON "FinanceCategory"("nameKey");

-- CreateIndex
CREATE INDEX "FinanceCategory_parentId_idx" ON "FinanceCategory"("parentId");

-- CreateIndex
CREATE INDEX "UserFinanceCategory_categoryId_idx" ON "UserFinanceCategory"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "UserFinanceCategory_userId_categoryId_key" ON "UserFinanceCategory"("userId", "categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "FinanceTag_slug_key" ON "FinanceTag"("slug");

-- CreateIndex
CREATE INDEX "UserFinanceTag_tagId_idx" ON "UserFinanceTag"("tagId");

-- CreateIndex
CREATE UNIQUE INDEX "UserFinanceTag_userId_tagId_key" ON "UserFinanceTag"("userId", "tagId");

-- CreateIndex
CREATE INDEX "FinanceTransaction_userId_occurredAt_idx" ON "FinanceTransaction"("userId", "occurredAt");

-- CreateIndex
CREATE INDEX "FinanceTransaction_walletId_occurredAt_idx" ON "FinanceTransaction"("walletId", "occurredAt");

-- CreateIndex
CREATE INDEX "FinanceTransaction_categoryId_idx" ON "FinanceTransaction"("categoryId");

-- CreateIndex
CREATE INDEX "FinanceTransaction_transferGroupId_idx" ON "FinanceTransaction"("transferGroupId");

-- CreateIndex
CREATE INDEX "FinanceTransaction_userId_type_idx" ON "FinanceTransaction"("userId", "type");

-- CreateIndex
CREATE INDEX "FinanceTransactionTag_tagId_idx" ON "FinanceTransactionTag"("tagId");

-- AddForeignKey
ALTER TABLE "FinanceWallet" ADD CONSTRAINT "FinanceWallet_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinanceWallet" ADD CONSTRAINT "FinanceWallet_currencyId_fkey" FOREIGN KEY ("currencyId") REFERENCES "FinanceCurrency"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinanceCategory" ADD CONSTRAINT "FinanceCategory_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "FinanceCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserFinanceCategory" ADD CONSTRAINT "UserFinanceCategory_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserFinanceCategory" ADD CONSTRAINT "UserFinanceCategory_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "FinanceCategory"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserFinanceTag" ADD CONSTRAINT "UserFinanceTag_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserFinanceTag" ADD CONSTRAINT "UserFinanceTag_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "FinanceTag"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "FinanceWallet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "FinanceCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinanceTransactionTag" ADD CONSTRAINT "FinanceTransactionTag_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "FinanceTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinanceTransactionTag" ADD CONSTRAINT "FinanceTransactionTag_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "FinanceTag"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Finance invariants Prisma cannot express: at most one main wallet per
-- user and at most one default currency. The ledger also enforces both
-- transactionally; these indexes are the database-level backstop.
CREATE UNIQUE INDEX "FinanceWallet_one_main_per_user" ON "FinanceWallet"("userId") WHERE "isMain" = true;

CREATE UNIQUE INDEX "FinanceCurrency_one_default" ON "FinanceCurrency"("isDefault") WHERE "isDefault" = true;
