CREATE TABLE "ChatRead" (
 "messageId" TEXT NOT NULL, "userId" TEXT NOT NULL,
 "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "ChatRead_pkey" PRIMARY KEY ("messageId", "userId"),
 CONSTRAINT "ChatRead_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ChatRead_userId_idx" ON "ChatRead"("userId");
