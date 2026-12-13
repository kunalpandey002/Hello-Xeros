
const mongoose = require("mongoose");
const Message = require("../models/Message");
const User = require("../models/User");

const getMessages = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID."
      });
    }

    if (userId === req.user._id.toString()) {
      return res.status(400).json({
        success: false,
        message: "You cannot open a chat with yourself."
      });
    }

    const otherUser = await User.findById(userId).select("_id");

    if (!otherUser) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    const limit = Math.min(
      Math.max(parseInt(req.query.limit, 10) || 50, 1),
      100
    );

    const messages = await Message.find({
      $or: [
        { sender: req.user._id, receiver: userId },
        { sender: userId, receiver: req.user._id }
      ]
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate("sender", "name username avatar")
      .populate("receiver", "name username avatar")
      .lean();

    res.json({
      success: true,
      messages: messages.reverse()
    });
  } catch (error) {
    console.error("Get Messages Error:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to load messages."
    });
  }
};

module.exports = { getMessages };
