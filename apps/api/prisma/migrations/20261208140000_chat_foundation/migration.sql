CREATE TABLE "ChatConversation" ("id" TEXT PRIMARY KEY, "directKey" TEXT NOT NULL UNIQUE, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL);
CREATE TABLE "ChatMember" ("conversationId" TEXT NOT NULL REFERENCES "ChatConversation"("id") ON DELETE RESTRICT ON UPDATE CASCADE, "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE, PRIMARY KEY ("conversationId", "userId"));
CREATE TABLE "ChatMessage" ("id" TEXT PRIMARY KEY, "conversationId" TEXT NOT NULL REFERENCES "ChatConversation"("id") ON DELETE RESTRICT ON UPDATE CASCADE, "senderId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE, "body" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "ChatMember_userId_idx" ON "ChatMember"("userId");
CREATE INDEX "ChatMessage_conversationId_createdAt_id_idx" ON "ChatMessage"("conversationId","createdAt","id");
