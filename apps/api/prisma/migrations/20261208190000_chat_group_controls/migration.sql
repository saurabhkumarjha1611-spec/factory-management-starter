ALTER TABLE "ChatConversation" ADD COLUMN "groupOwnerId" TEXT;
ALTER TABLE "ChatMember" ADD COLUMN "muted" BOOLEAN NOT NULL DEFAULT false;
