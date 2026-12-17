-- Jusqu'à 150 000 F : recommandation, ou garantie à défaut. Au-delà : garantie dans tous les cas.
-- Seule la deuxième tranche d'origine change. Une tranche déjà modifiée dans les paramètres est laissée telle quelle.
UPDATE "LoanTier" SET "requiresReferral" = true, "requiresGuarantee" = false
WHERE "position" = 2 AND "minAmount" = 100001 AND "maxAmount" = 150000 AND "requiresGuarantee" AND NOT "requiresReferral";
