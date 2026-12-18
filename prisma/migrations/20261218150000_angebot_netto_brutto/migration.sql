-- AlterTable
ALTER TABLE "Offer" ADD COLUMN     "priceIsGross" BOOLEAN NOT NULL DEFAULT false;

-- Bisher erfasste Angebote: Die Preisspalte war bis 18.12.2026 mit „brutto“ beschriftet.
UPDATE "Offer" SET "priceIsGross" = true;
