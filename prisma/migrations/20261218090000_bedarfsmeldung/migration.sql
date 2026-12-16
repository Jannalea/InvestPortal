-- AlterTable
ALTER TABLE "InvestmentRequest" ADD COLUMN     "costInternalIt" DECIMAL(14,2),
ADD COLUMN     "costInternalPlanning" DECIMAL(14,2),
ADD COLUMN     "costInternalProject" DECIMAL(14,2),
ADD COLUMN     "costSplit" JSONB,
ADD COLUMN     "deviceSelectionCentral" TEXT,
ADD COLUMN     "deviceSelectionSite" TEXT,
ADD COLUMN     "itTicketNumber" TEXT,
ADD COLUMN     "mpeCoordinationRequired" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "replacedDeviceNumber" TEXT,
ADD COLUMN     "reprocessingCoordinationRequired" BOOLEAN NOT NULL DEFAULT false;

