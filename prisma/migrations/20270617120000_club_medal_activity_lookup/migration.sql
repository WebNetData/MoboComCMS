CREATE INDEX "PostComment_userId_status_postId_idx" ON "PostComment"("userId", "status", "postId");
CREATE INDEX "ItemReview_userId_itemType_status_id_idx" ON "ItemReview"("userId", "itemType", "status", "id");
