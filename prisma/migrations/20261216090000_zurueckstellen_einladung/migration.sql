-- AlterEnum
ALTER TYPE "RequestStatus" ADD VALUE 'ZURUECKGESTELLT';

-- AlterTable
ALTER TABLE "InvestmentRequest" ADD COLUMN     "statusBeforeHold" "RequestStatus";

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "inviteExpiresAt" TIMESTAMP(3),
ADD COLUMN     "inviteTokenHash" TEXT,
ADD COLUMN     "invitedAt" TIMESTAMP(3),
ADD COLUMN     "invitedById" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_inviteTokenHash_key" ON "User"("inviteTokenHash");

