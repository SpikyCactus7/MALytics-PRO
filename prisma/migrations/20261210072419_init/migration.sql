-- CreateTable
CREATE TABLE "media_type" (
    "type_id" SERIAL NOT NULL,
    "type_name" VARCHAR(30) NOT NULL,

    CONSTRAINT "media_type_pkey" PRIMARY KEY ("type_id")
);

-- CreateTable
CREATE TABLE "media_status" (
    "status_id" SERIAL NOT NULL,
    "status_name" VARCHAR(30) NOT NULL,

    CONSTRAINT "media_status_pkey" PRIMARY KEY ("status_id")
);

-- CreateTable
CREATE TABLE "watch_status" (
    "status_id" SERIAL NOT NULL,
    "status_name" VARCHAR(30) NOT NULL,

    CONSTRAINT "watch_status_pkey" PRIMARY KEY ("status_id")
);

-- CreateTable
CREATE TABLE "staff_role" (
    "role_id" SERIAL NOT NULL,
    "role_name" VARCHAR(100) NOT NULL,

    CONSTRAINT "staff_role_pkey" PRIMARY KEY ("role_id")
);

-- CreateTable
CREATE TABLE "genre" (
    "genre_id" SERIAL NOT NULL,
    "genre_name" VARCHAR(50) NOT NULL,

    CONSTRAINT "genre_pkey" PRIMARY KEY ("genre_id")
);

-- CreateTable
CREATE TABLE "studio" (
    "studio_id" SERIAL NOT NULL,
    "studio_name" VARCHAR(50) NOT NULL,
    "establishment_date" DATE,

    CONSTRAINT "studio_pkey" PRIMARY KEY ("studio_id")
);

-- CreateTable
CREATE TABLE "person" (
    "person_id" SERIAL NOT NULL,
    "full_name" VARCHAR(50) NOT NULL,
    "birth_date" DATE,
    "biography" TEXT,

    CONSTRAINT "person_pkey" PRIMARY KEY ("person_id")
);

-- CreateTable
CREATE TABLE "character" (
    "character_id" SERIAL NOT NULL,
    "character_name" VARCHAR(50) NOT NULL,
    "character_description" TEXT,

    CONSTRAINT "character_pkey" PRIMARY KEY ("character_id")
);

-- CreateTable
CREATE TABLE "user_data" (
    "user_id" SERIAL NOT NULL,
    "user_name" VARCHAR(50) NOT NULL,
    "user_description" TEXT DEFAULT 'no bio provided',

    CONSTRAINT "user_data_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "media_item" (
    "title_id" SERIAL NOT NULL,
    "title_name" VARCHAR(200) NOT NULL,
    "type_id" INTEGER NOT NULL,
    "release_date" DATE,
    "status_id" INTEGER NOT NULL,
    "score" DECIMAL(4,2),
    "synopsis" TEXT,

    CONSTRAINT "media_item_pkey" PRIMARY KEY ("title_id")
);

-- CreateTable
CREATE TABLE "media_genre" (
    "title_id" INTEGER NOT NULL,
    "genre_id" INTEGER NOT NULL,

    CONSTRAINT "media_genre_pkey" PRIMARY KEY ("title_id","genre_id")
);

-- CreateTable
CREATE TABLE "media_studio" (
    "title_id" INTEGER NOT NULL,
    "studio_id" INTEGER NOT NULL,

    CONSTRAINT "media_studio_pkey" PRIMARY KEY ("title_id","studio_id")
);

-- CreateTable
CREATE TABLE "media_staff" (
    "title_id" INTEGER NOT NULL,
    "person_id" INTEGER NOT NULL,
    "role_id" INTEGER NOT NULL,

    CONSTRAINT "media_staff_pkey" PRIMARY KEY ("title_id","person_id","role_id")
);

-- CreateTable
CREATE TABLE "media_characters" (
    "title_id" INTEGER NOT NULL,
    "character_id" INTEGER NOT NULL,
    "character_role" VARCHAR(20) NOT NULL DEFAULT 'Main',

    CONSTRAINT "media_characters_pkey" PRIMARY KEY ("title_id","character_id")
);

-- CreateTable
CREATE TABLE "character_voice_cast" (
    "title_id" INTEGER NOT NULL,
    "character_id" INTEGER NOT NULL,
    "person_id" INTEGER NOT NULL,
    "language" VARCHAR(30) NOT NULL DEFAULT 'Japanese',

    CONSTRAINT "character_voice_cast_pkey" PRIMARY KEY ("title_id","character_id","person_id")
);

-- CreateTable
CREATE TABLE "user_media_stats" (
    "user_id" INTEGER NOT NULL,
    "title_id" INTEGER NOT NULL,
    "user_score" INTEGER,
    "status_id" INTEGER NOT NULL,

    CONSTRAINT "user_media_stats_pkey" PRIMARY KEY ("user_id","title_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "media_type_type_name_key" ON "media_type"("type_name");

-- CreateIndex
CREATE UNIQUE INDEX "media_status_status_name_key" ON "media_status"("status_name");

-- CreateIndex
CREATE UNIQUE INDEX "watch_status_status_name_key" ON "watch_status"("status_name");

-- CreateIndex
CREATE UNIQUE INDEX "staff_role_role_name_key" ON "staff_role"("role_name");

-- CreateIndex
CREATE UNIQUE INDEX "genre_genre_name_key" ON "genre"("genre_name");

-- CreateIndex
CREATE UNIQUE INDEX "studio_studio_name_key" ON "studio"("studio_name");

-- CreateIndex
CREATE UNIQUE INDEX "user_data_user_name_key" ON "user_data"("user_name");

-- AddForeignKey
ALTER TABLE "media_item" ADD CONSTRAINT "media_item_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "media_type"("type_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_item" ADD CONSTRAINT "media_item_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "media_status"("status_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_genre" ADD CONSTRAINT "media_genre_title_id_fkey" FOREIGN KEY ("title_id") REFERENCES "media_item"("title_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_genre" ADD CONSTRAINT "media_genre_genre_id_fkey" FOREIGN KEY ("genre_id") REFERENCES "genre"("genre_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_studio" ADD CONSTRAINT "media_studio_title_id_fkey" FOREIGN KEY ("title_id") REFERENCES "media_item"("title_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_studio" ADD CONSTRAINT "media_studio_studio_id_fkey" FOREIGN KEY ("studio_id") REFERENCES "studio"("studio_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_staff" ADD CONSTRAINT "media_staff_title_id_fkey" FOREIGN KEY ("title_id") REFERENCES "media_item"("title_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_staff" ADD CONSTRAINT "media_staff_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "person"("person_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_staff" ADD CONSTRAINT "media_staff_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "staff_role"("role_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_characters" ADD CONSTRAINT "media_characters_title_id_fkey" FOREIGN KEY ("title_id") REFERENCES "media_item"("title_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_characters" ADD CONSTRAINT "media_characters_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "character"("character_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "character_voice_cast" ADD CONSTRAINT "character_voice_cast_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "person"("person_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "character_voice_cast" ADD CONSTRAINT "character_voice_cast_title_id_character_id_fkey" FOREIGN KEY ("title_id", "character_id") REFERENCES "media_characters"("title_id", "character_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_media_stats" ADD CONSTRAINT "user_media_stats_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_data"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_media_stats" ADD CONSTRAINT "user_media_stats_title_id_fkey" FOREIGN KEY ("title_id") REFERENCES "media_item"("title_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_media_stats" ADD CONSTRAINT "user_media_stats_status_id_fkey" FOREIGN KEY ("status_id") REFERENCES "watch_status"("status_id") ON DELETE RESTRICT ON UPDATE CASCADE;
