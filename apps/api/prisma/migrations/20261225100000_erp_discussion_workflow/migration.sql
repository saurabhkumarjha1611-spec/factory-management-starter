-- E.4D additive migration. Existing discussion rows become OPEN / unassigned.
BEGIN;
CREATE TYPE "ErpDiscussionWorkflowStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED');
CREATE TYPE "ErpDiscussionWorkflowAction" AS ENUM ('ASSIGN', 'UNASSIGN', 'START', 'RESOLVE', 'REOPEN', 'ASSIGNEE_REMOVED');
ALTER TABLE "ErpDocumentDiscussion"
  ADD COLUMN "workflowStatus" "ErpDiscussionWorkflowStatus" NOT NULL DEFAULT 'OPEN',
  ADD COLUMN "workflowVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "assigneeId" TEXT,
  ADD COLUMN "resolvedAt" TIMESTAMP(3),
  ADD COLUMN "resolvedById" TEXT,
  ADD COLUMN "resolutionNote" TEXT;
CREATE INDEX "ErpDocumentDiscussion_assigneeId_idx" ON "ErpDocumentDiscussion"("assigneeId");
CREATE INDEX "ErpDocumentDiscussion_resolvedById_idx" ON "ErpDocumentDiscussion"("resolvedById");
ALTER TABLE "ErpDocumentDiscussion"
  ADD CONSTRAINT "ErpDocumentDiscussion_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "ErpDocumentDiscussion_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE TABLE "ErpDiscussionWorkflowEvent" (
  "id" TEXT NOT NULL,
  "discussionId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" "ErpDiscussionWorkflowAction" NOT NULL,
  "previousStatus" "ErpDiscussionWorkflowStatus" NOT NULL,
  "nextStatus" "ErpDiscussionWorkflowStatus" NOT NULL,
  "previousAssigneeId" TEXT,
  "nextAssigneeId" TEXT,
  "previousAssigneeName" TEXT,
  "nextAssigneeName" TEXT,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ErpDiscussionWorkflowEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ErpDiscussionWorkflowEvent_discussionId_fkey" FOREIGN KEY ("discussionId") REFERENCES "ErpDocumentDiscussion"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ErpDiscussionWorkflowEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ErpDiscussionWorkflowEvent_discussionId_createdAt_id_idx" ON "ErpDiscussionWorkflowEvent"("discussionId", "createdAt", "id");
CREATE INDEX "ErpDiscussionWorkflowEvent_actorId_idx" ON "ErpDiscussionWorkflowEvent"("actorId");
COMMIT;
