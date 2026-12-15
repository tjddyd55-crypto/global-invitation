-- CreateEnum
CREATE TYPE "JciPartnerRecipientKind" AS ENUM ('MEMBER', 'EXTERNAL');

-- CreateTable
CREATE TABLE "jci_partner_recipients" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "gi_invitation_id" UUID NOT NULL,
    "jci_invitation_id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "recipient_ref" TEXT NOT NULL,
    "kind" "JciPartnerRecipientKind" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "responded_rsvp_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "jci_partner_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jci_partner_rsvp_links" (
    "rsvp_id" UUID NOT NULL,
    "recipient_id" UUID,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "source" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "jci_partner_rsvp_links_pkey" PRIMARY KEY ("rsvp_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "jci_partner_recipients_token_hash_key" ON "jci_partner_recipients"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "jci_partner_recipients_gi_invitation_id_recipient_ref_key" ON "jci_partner_recipients"("gi_invitation_id", "recipient_ref");

-- CreateIndex
CREATE INDEX "jci_partner_recipients_jci_invitation_id_idx" ON "jci_partner_recipients"("jci_invitation_id");

-- CreateIndex
CREATE INDEX "jci_partner_recipients_gi_invitation_id_idx" ON "jci_partner_recipients"("gi_invitation_id");

-- AddForeignKey
ALTER TABLE "jci_partner_recipients" ADD CONSTRAINT "jci_partner_recipients_responded_rsvp_id_fkey" FOREIGN KEY ("responded_rsvp_id") REFERENCES "rsvps"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jci_partner_rsvp_links" ADD CONSTRAINT "jci_partner_rsvp_links_rsvp_id_fkey" FOREIGN KEY ("rsvp_id") REFERENCES "rsvps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jci_partner_rsvp_links" ADD CONSTRAINT "jci_partner_rsvp_links_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "jci_partner_recipients"("id") ON DELETE SET NULL ON UPDATE CASCADE;