/*
  Warnings:

  - You are about to drop the column `release_date` on the `media_item` table. All the data in the column will be lost.
  - You are about to drop the column `status_id` on the `media_item` table. All the data in the column will be lost.
  - You are about to drop the column `user_description` on the `user_data` table. All the data in the column will be lost.
  - You are about to drop the `media_status` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[type_id,mal_id]` on the table `media_item` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `mal_id` to the `media_item` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "media_item" DROP CONSTRAINT "media_item_status_id_fkey";

-- AlterTable
ALTER TABLE "media_item" DROP COLUMN "release_date",
DROP COLUMN "status_id",
ADD COLUMN     "mal_id" INTEGER NOT NULL,
ADD COLUMN     "picture_url" TEXT,
ADD COLUMN     "rank" INTEGER,
ADD COLUMN     "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "user_data" DROP COLUMN "user_description",
ADD COLUMN     "deleted_at" TIMESTAMPTZ(6),
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "user_media_stats" ADD COLUMN     "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- DropTable
DROP TABLE "media_status";

-- CreateIndex
CREATE INDEX "media_genre_genre_id_idx" ON "media_genre"("genre_id");

-- CreateIndex
CREATE INDEX "media_item_type_id_rank_idx" ON "media_item"("type_id", "rank");

-- CreateIndex
CREATE INDEX "media_item_title_name_idx" ON "media_item"("title_name");

-- CreateIndex
CREATE UNIQUE INDEX "media_item_type_id_mal_id_key" ON "media_item"("type_id", "mal_id");

-- CreateIndex
CREATE INDEX "user_media_stats_user_id_status_id_idx" ON "user_media_stats"("user_id", "status_id");
