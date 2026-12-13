
const express = require("express");
const router = express.Router();

const protect = require("../middleware/authMiddleware");
const {
  searchUsers,
  getUserById
} = require("../controllers/userController");

router.get("/", protect, searchUsers);
router.get("/:userId", protect, getUserById);

module.exports = router;
