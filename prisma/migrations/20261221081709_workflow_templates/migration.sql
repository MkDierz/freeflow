-- AlterTable
ALTER TABLE "Offering" ADD COLUMN     "workflowTemplateId" TEXT;

-- CreateTable
CREATE TABLE "WorkflowTemplate" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkflowTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowTemplateStep" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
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

    CONSTRAINT "WorkflowTemplateStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowTemplateTransition" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "fromStepId" TEXT NOT NULL,
    "toStepId" TEXT,
    "label" TEXT NOT NULL,
    "kind" "WorkflowTransitionKind" NOT NULL DEFAULT 'COMPLETE',
    "requiresNote" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "WorkflowTemplateTransition_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WorkflowTemplate_companyId_idx" ON "WorkflowTemplate"("companyId");

-- CreateIndex
CREATE INDEX "WorkflowTemplateStep_templateId_sortOrder_idx" ON "WorkflowTemplateStep"("templateId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowTemplateStep_templateId_key_key" ON "WorkflowTemplateStep"("templateId", "key");

-- CreateIndex
CREATE INDEX "WorkflowTemplateTransition_templateId_idx" ON "WorkflowTemplateTransition"("templateId");

-- CreateIndex
CREATE INDEX "WorkflowTemplateTransition_fromStepId_idx" ON "WorkflowTemplateTransition"("fromStepId");

-- CreateIndex
CREATE INDEX "WorkflowTemplateTransition_toStepId_idx" ON "WorkflowTemplateTransition"("toStepId");

-- AddForeignKey
ALTER TABLE "Offering" ADD CONSTRAINT "Offering_workflowTemplateId_fkey" FOREIGN KEY ("workflowTemplateId") REFERENCES "WorkflowTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTemplate" ADD CONSTRAINT "WorkflowTemplate_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTemplateStep" ADD CONSTRAINT "WorkflowTemplateStep_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "WorkflowTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTemplateTransition" ADD CONSTRAINT "WorkflowTemplateTransition_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "WorkflowTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTemplateTransition" ADD CONSTRAINT "WorkflowTemplateTransition_fromStepId_fkey" FOREIGN KEY ("fromStepId") REFERENCES "WorkflowTemplateStep"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTemplateTransition" ADD CONSTRAINT "WorkflowTemplateTransition_toStepId_fkey" FOREIGN KEY ("toStepId") REFERENCES "WorkflowTemplateStep"("id") ON DELETE CASCADE ON UPDATE CASCADE;
