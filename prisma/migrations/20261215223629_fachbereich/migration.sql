-- CreateEnum
CREATE TYPE "Fachbereich" AS ENUM ('MEDIZINTECHNIK', 'BETRIEBSTECHNIK', 'IT');

-- AlterTable
ALTER TABLE "InvestmentRequest" ADD COLUMN     "category" "Fachbereich" NOT NULL DEFAULT 'MEDIZINTECHNIK';
