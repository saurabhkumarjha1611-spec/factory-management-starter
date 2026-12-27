CREATE TYPE "InternalMessagePriority" AS ENUM ('NORMAL','IMPORTANT','URGENT');
CREATE TABLE "InternalMessage" (
 "id" TEXT PRIMARY KEY, "senderId" TEXT NOT NULL, "subject" TEXT NOT NULL, "body" TEXT NOT NULL,
 "priority" "InternalMessagePriority" NOT NULL DEFAULT 'NORMAL', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "parentId" TEXT,
 CONSTRAINT "InternalMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "InternalMessage_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "InternalMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE "InternalMessageRecipient" (
 "messageId" TEXT NOT NULL, "userId" TEXT NOT NULL, "readAt" TIMESTAMP(3), "archivedAt" TIMESTAMP(3),
 PRIMARY KEY ("messageId","userId"),
 CONSTRAINT "InternalMessageRecipient_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "InternalMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "InternalMessageRecipient_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "InternalMessage_senderId_createdAt_idx" ON "InternalMessage"("senderId","createdAt");
CREATE INDEX "InternalMessage_parentId_idx" ON "InternalMessage"("parentId");
CREATE INDEX "InternalMessageRecipient_userId_archivedAt_readAt_idx" ON "InternalMessageRecipient"("userId","archivedAt","readAt");
