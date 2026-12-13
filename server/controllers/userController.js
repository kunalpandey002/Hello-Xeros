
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

    res.json({
      success: true,
      users
    });
  } catch (error) {
    console.error("Search Users Error:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to search users."
    });
  }
};


const getUserById = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!require("mongoose").Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID."
      });
    }

    const person = await User.findOne({
      _id: userId,
      _id: { $ne: req.user._id }
    })
      .select("name username avatar bio isOnline lastSeen")
      .lean();

    if (!person) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    res.json({ success: true, user: person });
  } catch (error) {
    console.error("Get User Error:", error.message);
    res.status(500).json({
      success: false,
      message: "Unable to load user."
    });
  }
};
module.exports = { searchUsers, getUserById };
