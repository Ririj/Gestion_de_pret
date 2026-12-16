-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN     "firstResponseAt" TIMESTAMP(3),
ADD COLUMN     "waitingSince" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "LoanTerms" ADD COLUMN     "discountRate" DECIMAL(9,6) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "key" TEXT;

-- AlterTable
ALTER TABLE "Publication" ADD COLUMN     "banner" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mediaAlt" TEXT;

-- CreateTable
CREATE TABLE "ComplaintEvent" (
    "id" UUID NOT NULL,
    "complaintId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "status" "ComplaintStatus" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComplaintEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ComplaintEvent_complaintId_createdAt_idx" ON "ComplaintEvent"("complaintId", "createdAt");

-- CreateIndex
CREATE INDEX "Conversation_waitingSince_idx" ON "Conversation"("waitingSince");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_userId_key_key" ON "Notification"("userId", "key");

-- AddForeignKey
ALTER TABLE "ComplaintEvent" ADD CONSTRAINT "ComplaintEvent_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplaintEvent" ADD CONSTRAINT "ComplaintEvent_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Un message envoyé et le suivi d'une réclamation ne se réécrivent pas.
CREATE FUNCTION proteger_message() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' OR (NEW."body", NEW."authorId", NEW."conversationId", NEW."isInternalNote", NEW."createdAt")
     IS DISTINCT FROM (OLD."body", OLD."authorId", OLD."conversationId", OLD."isInternalNote", OLD."createdAt") THEN
    RAISE EXCEPTION 'Un message envoyé ne peut pas être modifié' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER proteger_message BEFORE UPDATE OR DELETE ON "Message" FOR EACH ROW EXECUTE FUNCTION proteger_message();
CREATE TRIGGER ajout_seul BEFORE UPDATE OR DELETE ON "ComplaintEvent" FOR EACH ROW EXECUTE FUNCTION interdire_modification();
-- Une conversation n'a qu'un agent à la fois.
CREATE UNIQUE INDEX affectation_unique ON "ConversationAssignment" ("conversationId") WHERE "endedAt" IS NULL;

-- Nouveaux droits pour les rôles déjà enregistrés.
INSERT INTO "Permission" ("code", "label") VALUES
  ('messagerie.repondre', 'Répondre aux conversations affectées'),
  ('messagerie.superviser', 'Consulter et affecter toutes les conversations'),
  ('reclamations.traiter', 'Traiter les réclamations'),
  ('contenus.gerer', 'Gérer les publications');
INSERT INTO "RolePermission" ("roleCode", "permissionCode")
  SELECT r."code", p.code FROM "Role" r CROSS JOIN (VALUES ('messagerie.repondre'), ('messagerie.superviser'), ('reclamations.traiter'), ('contenus.gerer')) AS p(code)
  WHERE r."code" IN ('SUPER_ADMIN', 'ADMIN') OR (r."code" = 'AGENT' AND p.code = 'messagerie.repondre');
INSERT INTO "Tutorial" ("id", "slug", "position", "title", "summary")
  SELECT gen_random_uuid(), 'bienvenue', 0, 'Découvrir mon espace', '' WHERE EXISTS (SELECT 1 FROM "Tutorial");
