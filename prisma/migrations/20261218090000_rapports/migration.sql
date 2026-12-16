-- Mesures d'utilisation des rapports. Aucune donnée existante n'est modifiée.
CREATE TABLE "UsageCounter" ("day" DATE NOT NULL, "kind" TEXT NOT NULL, "count" INTEGER NOT NULL DEFAULT 0, CONSTRAINT "UsageCounter_pkey" PRIMARY KEY ("day", "kind"));
-- Reste vide pour les tutoriels ouverts avant cette version : leur date est inconnue.
ALTER TABLE "TutorialProgress" ADD COLUMN "startedAt" TIMESTAMP(3);
