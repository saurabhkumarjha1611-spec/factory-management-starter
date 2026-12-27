ALTER TABLE "ChatMember" ADD COLUMN "joinedAt" TIMESTAMP(3);
UPDATE "ChatMember" m SET "joinedAt" = c."createdAt" FROM "ChatConversation" c WHERE c.id = m."conversationId";
ALTER TABLE "ChatMember" ALTER COLUMN "joinedAt" SET NOT NULL, ALTER COLUMN "joinedAt" SET DEFAULT CURRENT_TIMESTAMP;
CREATE TABLE "ChatMembershipAudit" ("id" TEXT NOT NULL PRIMARY KEY, "conversationId" TEXT NOT NULL, "actorId" TEXT NOT NULL, "targetId" TEXT NOT NULL, "action" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "ChatMembershipAudit_conversationId_createdAt_idx" ON "ChatMembershipAudit"("conversationId", "createdAt");
