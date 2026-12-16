-- 1. Historique financier et journal d'audit en ajout seul.
CREATE FUNCTION interdire_modification() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Table % en ajout seul : enregistrez une opération de correction', TG_TABLE_NAME
    USING ERRCODE = 'restrict_violation';
END $$;

CREATE TRIGGER ajout_seul BEFORE UPDATE OR DELETE ON "FinancialTransaction" FOR EACH ROW EXECUTE FUNCTION interdire_modification();
CREATE TRIGGER ajout_seul BEFORE UPDATE OR DELETE ON "LedgerEntry" FOR EACH ROW EXECUTE FUNCTION interdire_modification();
CREATE TRIGGER ajout_seul BEFORE UPDATE OR DELETE ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION interdire_modification();
CREATE TRIGGER ajout_seul BEFORE UPDATE OR DELETE ON "LoanTerms" FOR EACH ROW EXECUTE FUNCTION interdire_modification();
CREATE TRIGGER ajout_seul BEFORE UPDATE OR DELETE ON "RepaymentAllocation" FOR EACH ROW EXECUTE FUNCTION interdire_modification();

-- 2. Toute opération doit être équilibrée (débits = crédits) à la validation.
CREATE FUNCTION verifier_equilibre() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  tx uuid := CASE WHEN TG_TABLE_NAME = 'FinancialTransaction' THEN NEW."id" ELSE NULL END;
  ecart numeric;
  lignes int;
BEGIN
  IF tx IS NULL THEN tx := (to_jsonb(NEW) ->> 'transactionId')::uuid; END IF;
  SELECT count(*), coalesce(sum(CASE WHEN "direction" = 'DEBIT' THEN "amount" ELSE -"amount" END), 0)
    INTO lignes, ecart FROM "LedgerEntry" WHERE "transactionId" = tx;
  IF lignes < 2 OR ecart <> 0 THEN
    RAISE EXCEPTION 'Opération % déséquilibrée (écart %)', tx, ecart USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER equilibre AFTER INSERT ON "FinancialTransaction"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verifier_equilibre();
CREATE CONSTRAINT TRIGGER equilibre AFTER INSERT ON "LedgerEntry"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verifier_equilibre();

-- 3. Montants cohérents.
ALTER TABLE "LedgerEntry" ADD CONSTRAINT montant_positif CHECK ("amount" > 0);
ALTER TABLE "Loan" ADD CONSTRAINT capital_positif CHECK ("principal" > 0);
ALTER TABLE "Repayment" ADD CONSTRAINT montant_positif CHECK ("amount" > 0);
ALTER TABLE "Disbursement" ADD CONSTRAINT montant_positif CHECK ("amount" > 0);
ALTER TABLE "RepaymentSchedule" ADD CONSTRAINT paiement_borne CHECK (
  "principalPaid" BETWEEN 0 AND "principalDue" AND "interestPaid" BETWEEN 0 AND "interestDue" AND "penaltyPaid" >= 0);

-- 4. Une référence Orange Money ne peut être confirmée qu'une fois.
CREATE UNIQUE INDEX reference_confirmee_unique ON "Repayment" (upper(btrim("externalRef")))
  WHERE "status" = 'CONFIRME' AND "channel" = 'ORANGE_MONEY' AND "externalRef" IS NOT NULL;

-- 5. Une seule version active par règle.
CREATE UNIQUE INDEX regle_interet_active ON "InterestRule" ("active") WHERE "active";
CREATE UNIQUE INDEX regle_penalite_active ON "PenaltyRule" ("active") WHERE "active";

-- 6. Numérotation des références.
CREATE SEQUENCE reference_seq START 1001;
