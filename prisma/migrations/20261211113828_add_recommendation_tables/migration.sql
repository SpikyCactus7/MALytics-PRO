-- CreateTable
CREATE TABLE "recommendations" (
    "recommendation_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'new',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "recommendations_pkey" PRIMARY KEY ("recommendation_id")
);

-- CreateTable
CREATE TABLE "recommendation_item" (
    "recommendation_id" INTEGER NOT NULL,
    "title_id" INTEGER NOT NULL,
    "match_score" DECIMAL(5,2) NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "recommendation_item_pkey" PRIMARY KEY ("recommendation_id","title_id")
);

-- CreateTable
CREATE TABLE "custom_collections" (
    "collection_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "custom_collections_pkey" PRIMARY KEY ("collection_id")
);

-- CreateTable
CREATE TABLE "collection_item" (
    "collection_id" INTEGER NOT NULL,
    "title_id" INTEGER NOT NULL,
    "added_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "collection_item_pkey" PRIMARY KEY ("collection_id","title_id")
);

-- CreateIndex
CREATE INDEX "recommendations_user_id_created_at_idx" ON "recommendations"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "recommendation_item_title_id_idx" ON "recommendation_item"("title_id");

-- CreateIndex
CREATE UNIQUE INDEX "custom_collections_user_id_name_key" ON "custom_collections"("user_id", "name");

-- CreateIndex
CREATE INDEX "collection_item_title_id_idx" ON "collection_item"("title_id");

-- AddForeignKey
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_data"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recommendation_item" ADD CONSTRAINT "recommendation_item_recommendation_id_fkey" FOREIGN KEY ("recommendation_id") REFERENCES "recommendations"("recommendation_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recommendation_item" ADD CONSTRAINT "recommendation_item_title_id_fkey" FOREIGN KEY ("title_id") REFERENCES "media_item"("title_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_collections" ADD CONSTRAINT "custom_collections_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_data"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collection_item" ADD CONSTRAINT "collection_item_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "custom_collections"("collection_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collection_item" ADD CONSTRAINT "collection_item_title_id_fkey" FOREIGN KEY ("title_id") REFERENCES "media_item"("title_id") ON DELETE CASCADE ON UPDATE CASCADE;
