-- E.4E/F: additive delivery state, preferences, mentions, expanded audit.
-- New workflow enum values are not used by any DDL/DML in this transaction.
BEGIN;
ALTER TYPE "ErpDiscussionWorkflowAction" ADD VALUE 'CREATE';
ALTER TYPE "ErpDiscussionWorkflowAction" ADD VALUE 'MEMBER_ADDED';
ALTER TYPE "ErpDiscussionWorkflowAction" ADD VALUE 'MEMBER_REMOVED';
CREATE TYPE "ErpDiscussionNotificationPreference" AS ENUM ('ALL','IMPORTANT','NONE');
CREATE TYPE "ErpDiscussionNotificationKind" AS ENUM ('MESSAGE','MENTION','ASSIGNED','UNASSIGNED','INVITED','STARTED','RESOLVED','REOPENED');
ALTER TABLE "ErpDiscussionMember" ADD COLUMN "notificationPreference" "ErpDiscussionNotificationPreference" NOT NULL DEFAULT 'ALL';
ALTER TABLE "ErpDiscussionMessage" ADD COLUMN "mentions" JSONB;
ALTER TABLE "ErpDiscussionWorkflowEvent" ADD COLUMN "targetId" TEXT, ADD COLUMN "targetName" TEXT;
CREATE TABLE "ErpDiscussionNotification" (
 "id" TEXT NOT NULL,
 "discussionId" TEXT NOT NULL,
 "recipientId" TEXT NOT NULL,
 "actorId" TEXT NOT NULL,
 "kind" "ErpDiscussionNotificationKind" NOT NULL,
 "sourceKey" TEXT NOT NULL,
 "messageId" TEXT,
 "workflowEventId" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "readAt" TIMESTAMP(3),
 CONSTRAINT "ErpDiscussionNotification_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "ErpDiscussionNotification_discussionId_fkey" FOREIGN KEY ("discussionId") REFERENCES "ErpDocumentDiscussion"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "ErpDiscussionNotification_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "ErpDiscussionNotification_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "ErpDiscussionNotification_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ErpDiscussionMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "ErpDiscussionNotification_workflowEventId_fkey" FOREIGN KEY ("workflowEventId") REFERENCES "ErpDiscussionWorkflowEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "ErpDiscussionNotification_one_source_check" CHECK (
   ("messageId" IS NOT NULL AND "workflowEventId" IS NULL AND "kind" IN ('MESSAGE','MENTION'))
   OR ("messageId" IS NULL AND "workflowEventId" IS NOT NULL AND "kind" NOT IN ('MESSAGE','MENTION'))
 )
);
CREATE UNIQUE INDEX "ErpDiscussionNotification_recipientId_sourceKey_key" ON "ErpDiscussionNotification"("recipientId","sourceKey");
CREATE INDEX "ErpDiscussionNotification_recipientId_createdAt_id_idx" ON "ErpDiscussionNotification"("recipientId","createdAt","id");
CREATE INDEX "ErpDiscussionNotification_recipientId_readAt_discussionId_idx" ON "ErpDiscussionNotification"("recipientId","readAt","discussionId");
CREATE INDEX "ErpDiscussionNotification_discussionId_recipientId_idx" ON "ErpDiscussionNotification"("discussionId","recipientId");
CREATE INDEX "ErpDiscussionNotification_actorId_idx" ON "ErpDiscussionNotification"("actorId");
CREATE INDEX "ErpDiscussionNotification_messageId_idx" ON "ErpDiscussionNotification"("messageId");
CREATE INDEX "ErpDiscussionNotification_workflowEventId_idx" ON "ErpDiscussionNotification"("workflowEventId");
COMMIT;
