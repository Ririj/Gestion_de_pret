-- AlterEnum
ALTER TYPE "OtpPurpose" ADD VALUE 'SIGNATURE_CONTRAT';

-- AlterEnum
ALTER TYPE "RepaymentStatus" ADD VALUE 'CORRIGE';

-- AlterEnum
ALTER TYPE "TransactionType" ADD VALUE 'TRANSFERT';

-- DropForeignKey
ALTER TABLE "PenaltyCharge" DROP CONSTRAINT "PenaltyCharge_scheduleId_fkey";

-- DropIndex
DROP INDEX "LedgerEntry_accountCode_idx";

-- AlterTable
ALTER TABLE "Contract" ADD COLUMN     "content" TEXT,
ADD COLUMN     "contentHash" TEXT,
ADD COLUMN     "signedIp" TEXT;

-- AlterTable
ALTER TABLE "DebtAcknowledgment" ADD COLUMN     "content" TEXT,
ADD COLUMN     "contentHash" TEXT,
ADD COLUMN     "signedIp" TEXT;

-- AlterTable
ALTER TABLE "LedgerEntry" ADD COLUMN     "agentId" UUID;

-- AlterTable
ALTER TABLE "LoanApplication" ADD COLUMN     "approvedAmount" DECIMAL(18,2),
ADD COLUMN     "approvedMonths" INTEGER,
ADD COLUMN     "conditions" JSONB;

-- AlterTable
ALTER TABLE "Repayment" ADD COLUMN     "declaredAmount" DECIMAL(18,2);

-- AlterTable
ALTER TABLE "RepaymentSchedule" ADD COLUMN     "interestWaived" DECIMAL(18,2) NOT NULL DEFAULT 0;

-- DropTable
DROP TABLE "PenaltyCharge";

-- CreateTable
CREATE TABLE "PenaltyWaiver" (
    "id" UUID NOT NULL,
    "scheduleId" UUID NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "grantedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PenaltyWaiver_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PenaltyWaiver_scheduleId_idx" ON "PenaltyWaiver"("scheduleId");

-- CreateIndex
CREATE INDEX "LedgerEntry_accountCode_agentId_idx" ON "LedgerEntry"("accountCode", "agentId");

-- AddForeignKey
ALTER TABLE "PenaltyWaiver" ADD CONSTRAINT "PenaltyWaiver_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "RepaymentSchedule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Règles appliquées par la base elle-même.

ALTER TABLE "RepaymentSchedule" ADD CONSTRAINT interet_borne CHECK ("interestWaived" >= 0 AND "interestPaid" + "interestWaived" <= "interestDue");
ALTER TABLE "PenaltyWaiver" ADD CONSTRAINT montant_positif CHECK ("amount" > 0);
CREATE TRIGGER ajout_seul BEFORE UPDATE OR DELETE ON "PenaltyWaiver" FOR EACH ROW EXECUTE FUNCTION interdire_modification();

-- Un client n'a qu'une demande en cours ; un prêt n'a qu'une remise en cours ou faite.
CREATE UNIQUE INDEX demande_en_cours_unique ON "LoanApplication" ("borrowerId")
  WHERE "status" NOT IN ('REFUSE', 'DECAISSE', 'ANNULE');
CREATE UNIQUE INDEX remise_unique ON "Disbursement" ("loanId") WHERE "status" <> 'ANNULEE';
CREATE UNIQUE INDEX reference_remise_unique ON "Disbursement" (upper(btrim("externalRef")))
  WHERE "status" = 'CONFIRMEE' AND "channel" = 'ORANGE_MONEY' AND "externalRef" IS NOT NULL;

-- Un texte signé ne change plus.
CREATE FUNCTION proteger_signature() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Un contrat ne se supprime pas' USING ERRCODE = 'restrict_violation';
  END IF;
  IF OLD."status" = 'SIGNE' AND (NEW."content", NEW."contentHash", NEW."signedAt", NEW."signedIp", NEW."status", NEW."loanId")
     IS DISTINCT FROM (OLD."content", OLD."contentHash", OLD."signedAt", OLD."signedIp", OLD."status", OLD."loanId") THEN
    RAISE EXCEPTION 'Un document signé ne peut pas être modifié' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER signature BEFORE UPDATE OR DELETE ON "Contract" FOR EACH ROW EXECUTE FUNCTION proteger_signature();
CREATE TRIGGER signature BEFORE UPDATE OR DELETE ON "DebtAcknowledgment" FOR EACH ROW EXECUTE FUNCTION proteger_signature();

-- Un paiement confirmé ne change plus : il peut seulement passer à « corrigé ».
CREATE FUNCTION proteger_paiement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status"::text IN ('CONFIRME', 'CORRIGE') THEN
      RAISE EXCEPTION 'Un paiement confirmé ne se supprime pas' USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD."status"::text = 'CORRIGE' OR (OLD."status" = 'CONFIRME' AND
     ((NEW."amount", NEW."loanId", NEW."channel", NEW."externalRef", NEW."paidAt") IS DISTINCT FROM (OLD."amount", OLD."loanId", OLD."channel", OLD."externalRef", OLD."paidAt")
      OR NEW."status"::text NOT IN ('CONFIRME', 'CORRIGE'))) THEN
    RAISE EXCEPTION 'Un paiement confirmé ne peut pas être modifié' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER paiement BEFORE UPDATE OR DELETE ON "Repayment" FOR EACH ROW EXECUTE FUNCTION proteger_paiement();
