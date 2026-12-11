/*
  Warnings:

  - You are about to drop the `character` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `character_voice_cast` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `media_characters` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `media_staff` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `media_studio` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `person` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `staff_role` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `studio` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "character_voice_cast" DROP CONSTRAINT "character_voice_cast_person_id_fkey";

-- DropForeignKey
ALTER TABLE "character_voice_cast" DROP CONSTRAINT "character_voice_cast_title_id_character_id_fkey";

-- DropForeignKey
ALTER TABLE "media_characters" DROP CONSTRAINT "media_characters_character_id_fkey";

-- DropForeignKey
ALTER TABLE "media_characters" DROP CONSTRAINT "media_characters_title_id_fkey";

-- DropForeignKey
ALTER TABLE "media_staff" DROP CONSTRAINT "media_staff_person_id_fkey";

-- DropForeignKey
ALTER TABLE "media_staff" DROP CONSTRAINT "media_staff_role_id_fkey";

-- DropForeignKey
ALTER TABLE "media_staff" DROP CONSTRAINT "media_staff_title_id_fkey";

-- DropForeignKey
ALTER TABLE "media_studio" DROP CONSTRAINT "media_studio_studio_id_fkey";

-- DropForeignKey
ALTER TABLE "media_studio" DROP CONSTRAINT "media_studio_title_id_fkey";

-- DropTable
DROP TABLE "character";

-- DropTable
DROP TABLE "character_voice_cast";

-- DropTable
DROP TABLE "media_characters";

-- DropTable
DROP TABLE "media_staff";

-- DropTable
DROP TABLE "media_studio";

-- DropTable
DROP TABLE "person";

-- DropTable
DROP TABLE "staff_role";

-- DropTable
DROP TABLE "studio";
