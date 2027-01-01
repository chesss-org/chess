-- AlterTable
ALTER TABLE "User" ADD COLUMN     "ratedGames" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "rating" INTEGER NOT NULL DEFAULT 1200;

-- AlterTable
ALTER TABLE "UserInGame" ADD COLUMN     "ratingChange" INTEGER;

-- CreateIndex
CREATE INDEX "User_rating_idx" ON "User"("rating" DESC);
