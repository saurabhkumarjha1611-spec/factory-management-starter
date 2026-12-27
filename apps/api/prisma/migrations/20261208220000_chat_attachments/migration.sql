CREATE TABLE "ChatAttachment" (
 "messageId" TEXT PRIMARY KEY,
 "name" TEXT NOT NULL,
 "size" INTEGER NOT NULL,
 "content" BYTEA NOT NULL,
 CONSTRAINT "ChatAttachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
