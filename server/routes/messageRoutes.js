
const express = require("express");
const router = express.Router();

const protect = require("../middleware/authMiddleware");

const {
  getMessages,
  getMessageRequests,
  acceptMessageRequest,
  declineMessageRequest
} = require("../controllers/messageController");

// Message requests
router.get("/requests", protect, getMessageRequests);
router.patch("/requests/:requestId/accept", protect, acceptMessageRequest);
router.patch("/requests/:requestId/decline", protect, declineMessageRequest);

// Existing chat history
router.get("/:userId", protect, getMessages);

module.exports = router;
