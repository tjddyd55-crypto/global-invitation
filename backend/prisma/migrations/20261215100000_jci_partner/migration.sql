-- CreateTable
CREATE TABLE "jci_partner_groups" (
    "group_id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "jci_partner_groups_pkey" PRIMARY KEY ("group_id")
);

-- CreateTable
CREATE TABLE "jci_partner_invitations" (
    "gi_invitation_id" UUID NOT NULL,
    "jci_invitation_id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "event_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "jci_partner_invitations_pkey" PRIMARY KEY ("gi_invitation_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "jci_partner_groups_user_id_key" ON "jci_partner_groups"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "jci_partner_invitations_jci_invitation_id_key" ON "jci_partner_invitations"("jci_invitation_id");

-- CreateIndex
CREATE INDEX "jci_partner_invitations_group_id_idx" ON "jci_partner_invitations"("group_id");

-- AddForeignKey
ALTER TABLE "jci_partner_groups" ADD CONSTRAINT "jci_partner_groups_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;