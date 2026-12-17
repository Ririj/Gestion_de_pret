-- Contenu chiffré des documents, pour un hébergeur sans disque permanent (STOCKAGE=base).
CREATE TABLE "FileContent" (
    "fileId" UUID NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "FileContent_pkey" PRIMARY KEY ("fileId")
);

ALTER TABLE "FileContent" ADD CONSTRAINT "FileContent_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "StoredFile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
