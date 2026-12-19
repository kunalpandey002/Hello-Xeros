
const express = require("express");
const router = express.Router();

const protect = require("../middleware/authMiddleware");

const {
  searchUsers,
  getUserById,
  toggleFollow,
  getFollowList,
  updateThemePreference
} = require("../controllers/userController");

router.get("/", protect, searchUsers);

router.patch("/theme", protect, updateThemePreference);

// Follow / Unfollow
router.patch("/:userId/follow", protect, toggleFollow);

// Followers / Following lists
router.get("/:userId/:type", protect, getFollowList);

router.get("/:userId", protect, getUserById);

module.exports = router;
