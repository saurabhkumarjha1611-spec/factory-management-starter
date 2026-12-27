-- E.4B: additive, independent document discussions. No existing records rewritten.
CREATE TYPE "ErpDiscussionKind" AS ENUM ('ORDER','RECEIPT','ISSUE','GRN','BOM','QC');

CREATE TABLE "ErpDocumentDiscussion" (
    "id" TEXT NOT NULL,
    "kind" "ErpDiscussionKind" NOT NULL,
    "documentId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ErpDocumentDiscussion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ErpDiscussionMember" (
    "discussionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ErpDiscussionMember_pkey" PRIMARY KEY ("discussionId","userId")
);

CREATE TABLE "ErpDiscussionMessage" (
    "id" TEXT NOT NULL,
    "discussionId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ErpDiscussionMessage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ErpDocumentDiscussion_kind_documentId_key" ON "ErpDocumentDiscussion"("kind","documentId");
CREATE INDEX "ErpDocumentDiscussion_createdById_idx" ON "ErpDocumentDiscussion"("createdById");
CREATE INDEX "ErpDiscussionMember_userId_idx" ON "ErpDiscussionMember"("userId");
CREATE UNIQUE INDEX "ErpDiscussionMessage_discussionId_senderId_requestId_key" ON "ErpDiscussionMessage"("discussionId","senderId","requestId");
CREATE INDEX "ErpDiscussionMessage_discussionId_createdAt_id_idx" ON "ErpDiscussionMessage"("discussionId","createdAt","id");
CREATE INDEX "ErpDiscussionMessage_senderId_idx" ON "ErpDiscussionMessage"("senderId");

ALTER TABLE "ErpDocumentDiscussion" ADD CONSTRAINT "ErpDocumentDiscussion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ErpDiscussionMember" ADD CONSTRAINT "ErpDiscussionMember_discussionId_fkey" FOREIGN KEY ("discussionId") REFERENCES "ErpDocumentDiscussion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ErpDiscussionMember" ADD CONSTRAINT "ErpDiscussionMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ErpDiscussionMessage" ADD CONSTRAINT "ErpDiscussionMessage_discussionId_fkey" FOREIGN KEY ("discussionId") REFERENCES "ErpDocumentDiscussion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ErpDiscussionMessage" ADD CONSTRAINT "ErpDiscussionMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
