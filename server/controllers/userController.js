
const mongoose = require("mongoose");
const User = require("../models/User");

const searchUsers = async (req, res) => {
  try {
    const search = (req.query.search || "").trim();

    const filter = {
      _id: { $ne: req.user._id }
    };

    if (search) {
      const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = [
        { name: { $regex: safeSearch, $options: "i" } },
        { username: { $regex: safeSearch, $options: "i" } }
      ];
    }

    const users = await User.find(filter)
      .select("name username avatar bio isOnline lastSeen")
      .sort({ name: 1 })
      .limit(30)
      .lean();

    return res.json({
      success: true,
      users
    });
  } catch (error) {
    console.error("Search users error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to search users."
    });
  }
};

const getUserById = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID."
      });
    }

    if (String(userId) === String(req.user._id)) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    const person = await User.findById(userId)
      .select("name username avatar bio isOnline lastSeen")
      .lean();

    if (!person) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    return res.json({
      success: true,
      user: person
    });
  } catch (error) {
    console.error("Get user by ID error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch user profile."
    });
  }
};

module.exports = {
  searchUsers,
  getUserById
};
