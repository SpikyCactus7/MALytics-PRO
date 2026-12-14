-- CreateTable
CREATE TABLE "sync_snapshots" (
    "snapshot_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "type_id" INTEGER NOT NULL,
    "synced_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "total_watched" INTEGER NOT NULL,
    "mean_score" DECIMAL(4,2),

    CONSTRAINT "sync_snapshots_pkey" PRIMARY KEY ("snapshot_id")
);

-- CreateIndex
CREATE INDEX "sync_snapshots_user_id_type_id_synced_at_idx" ON "sync_snapshots"("user_id", "type_id", "synced_at");

-- AddForeignKey
ALTER TABLE "sync_snapshots" ADD CONSTRAINT "sync_snapshots_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_data"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_snapshots" ADD CONSTRAINT "sync_snapshots_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "media_type"("type_id") ON DELETE RESTRICT ON UPDATE CASCADE;
