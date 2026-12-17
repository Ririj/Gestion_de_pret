-- Pouvoirs confiés à un administrateur en plus de son rôle. Ajout seulement : aucune donnée existante n'est modifiée.
CREATE TABLE "UserPermission" (
    "userId" UUID NOT NULL,
    "permissionCode" TEXT NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "grantedById" UUID,

    CONSTRAINT "UserPermission_pkey" PRIMARY KEY ("userId","permissionCode")
);

ALTER TABLE "UserPermission" ADD CONSTRAINT "UserPermission_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UserPermission" ADD CONSTRAINT "UserPermission_permissionCode_fkey" FOREIGN KEY ("permissionCode") REFERENCES "Permission"("code") ON DELETE CASCADE ON UPDATE CASCADE;

-- Nouveau droit. Le super administrateur l'avait déjà par « configuration.gerer » ; sur une base neuve, le rôle est créé avec.
INSERT INTO "Permission" ("code", "label") VALUES ('capital.gerer', 'Enregistrer les apports, retraits et transferts') ON CONFLICT DO NOTHING;
INSERT INTO "RolePermission" ("roleCode", "permissionCode") SELECT "code", 'capital.gerer' FROM "Role" WHERE "code" = 'SUPER_ADMIN' ON CONFLICT DO NOTHING;
