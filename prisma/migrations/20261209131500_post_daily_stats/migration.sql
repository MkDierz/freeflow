-- CreateTable
CREATE TABLE "PostDailyStat" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "uniqueViews" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PostDailyStat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PostVisitorDaily" (
    "postId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "visitorId" TEXT NOT NULL,

    CONSTRAINT "PostVisitorDaily_pkey" PRIMARY KEY ("postId","date","visitorId")
);

-- CreateIndex
CREATE INDEX "PostDailyStat_date_idx" ON "PostDailyStat"("date");

-- CreateIndex
CREATE UNIQUE INDEX "PostDailyStat_postId_date_key" ON "PostDailyStat"("postId", "date");

-- CreateIndex
CREATE INDEX "PostVisitorDaily_date_idx" ON "PostVisitorDaily"("date");

-- AddForeignKey
ALTER TABLE "PostDailyStat" ADD CONSTRAINT "PostDailyStat_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PostVisitorDaily" ADD CONSTRAINT "PostVisitorDaily_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
