-- CreateEnum
CREATE TYPE "PruefAbteilung" AS ENUM ('PFLEGEDIENSTLEITUNG', 'TECHNIK', 'MEDIZINTECHNIK', 'SONSTIGE');

-- CreateEnum
CREATE TYPE "Serviceleistung" AS ENUM ('TECHNIK', 'MEDIZINTECHNIK', 'LIEFERANT');

-- CreateEnum
CREATE TYPE "AnlieferstelleArt" AS ENUM ('TECHNIK', 'MEDIZINTECHNIK', 'SONSTIGE');

-- AlterTable
ALTER TABLE "Approval" ADD COLUMN     "signatureImageSha256" TEXT;

-- AlterTable
ALTER TABLE "InvestmentRequest" ADD COLUMN     "checkingDepartment" "PruefAbteilung",
ADD COLUMN     "checkingDepartmentOther" TEXT,
ADD COLUMN     "controllingEditor" TEXT,
ADD COLUMN     "deliveryPointType" "AnlieferstelleArt",
ADD COLUMN     "investPlanSum" DECIMAL(14,2),
ADD COLUMN     "ledgerAccount" TEXT,
ADD COLUMN     "roiCalculated" BOOLEAN,
ADD COLUMN     "serviceBy" "Serviceleistung",
ADD COLUMN     "sharepointId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "signatureKey" TEXT,
ADD COLUMN     "signatureMimeType" TEXT,
ADD COLUMN     "signatureUpdatedAt" TIMESTAMP(3);

