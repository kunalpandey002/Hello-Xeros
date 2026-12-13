
const express = require("express");
const router = express.Router();

const {
  register,
  login
} = require("../controllers/authController");

const protect = require("../middleware/authMiddleware");
const User = require("../models/User");

router.post("/register", register);

router.post("/login", login);

router.get("/me", protect, async (req, res) => {
  res.json({
    success: true,
    user: {
      id: req.user._id,
      name: req.user.name,
      username: req.user.username,
      email: req.user.email,
      avatar: req.user.avatar,
      bio: req.user.bio
    }
  });
});

module.exports = router;
