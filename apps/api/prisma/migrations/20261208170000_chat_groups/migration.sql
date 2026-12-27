ALTER TABLE "ChatConversation" ALTER COLUMN "directKey" DROP NOT NULL;
ALTER TABLE "ChatConversation" ADD COLUMN "groupName" TEXT;
