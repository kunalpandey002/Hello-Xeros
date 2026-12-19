
const express = require("express");
const router = express.Router();

const protect = require("../middleware/authMiddleware");

const {
  getMessages,
  getMessageRequests,
  acceptMessageRequest,
  declineMessageRequest,
  blockUser,
  unblockUser
} = require("../controllers/messageController");

router.get("/requests", protect, getMessageRequests);
router.patch("/requests/:requestId/accept", protect, acceptMessageRequest);
router.patch("/requests/:requestId/decline", protect, declineMessageRequest);

router.post("/block/:userId", protect, blockUser);
router.delete("/block/:userId", protect, unblockUser);

router.get("/:userId", protect, getMessages);

module.exports = router;
