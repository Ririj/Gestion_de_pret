-- Les codes partent par e-mail : l'adresse confirmée remplace le numéro confirmé.
-- Un ancien numéro confirmé ne prouve rien sur l'adresse e-mail : chaque compte devra confirmer la sienne.
ALTER TYPE "OtpPurpose" RENAME VALUE 'VERIFICATION_TELEPHONE' TO 'VERIFICATION_EMAIL';

ALTER TABLE "User" DROP COLUMN "phoneVerifiedAt", ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);

-- Les codes en attente ont été envoyés par l'ancien moyen : ils ne valent plus rien.
DELETE FROM "OtpCode";
ALTER TABLE "OtpCode" ADD COLUMN "reference" TEXT NOT NULL;

DELETE FROM "SystemSetting" WHERE "key" = 'otp.sms_minutes';
