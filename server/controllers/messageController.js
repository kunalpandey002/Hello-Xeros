
const mongoose = require("mongoose");
const Message = require("../models/Message");
const MessageRequest = require("../models/MessageRequest");
const User = require("../models/User");
const Block = require("../models/Block");

const isBlocked = async (userA, userB) => {
  return Block.exists({
    $or: [
      { blocker: userA, blocked: userB },
      { blocker: userB, blocked: userA }
    ]
  });
};

const getMessages = async (req, res) => {
  try {
    const { userId } = req.params;
    const currentUserId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: "Invalid user ID." });
    }

    if (userId === currentUserId.toString()) {
      return res.status(400).json({ success: false, message: "You cannot open a chat with yourself." });
    }

    const otherUser = await User.findById(userId).select("_id");

    if (!otherUser) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    if (await isBlocked(currentUserId, userId)) {
      return res.status(403).json({
        success: false,
        blocked: true,
        message: "This chat is unavailable."
      });
    }

    const pendingRequest = await MessageRequest.findOne({
      status: "pending",
      $or: [
        { sender: currentUserId, receiver: userId },
        { sender: userId, receiver: currentUserId }
      ]
    });

    if (pendingRequest) {
      return res.status(403).json({
        success: false,
        requestPending: true,
        message: "Accept the message request before opening this chat."
      });
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);

    const messages = await Message.find({
      $or: [
        { sender: currentUserId, receiver: userId },
        { sender: userId, receiver: currentUserId }
      ]
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate("sender", "name username avatar")
      .populate("receiver", "name username avatar")
      .lean();

    return res.json({ success: true, messages: messages.reverse() });
  } catch (error) {
    console.error("Get Messages Error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load messages." });
  }
};

const getMessageRequests = async (req, res) => {
  try {
    const type = req.query.type === "outgoing" ? "outgoing" : "incoming";

    const filter = type === "incoming"
      ? { receiver: req.user._id, status: "pending" }
      : { sender: req.user._id, status: "pending" };

    const requests = await MessageRequest.find(filter)
      .populate("sender", "name username avatar")
      .populate("receiver", "name username avatar")
      .sort({ createdAt: -1 })
      .lean();

    return res.json({ success: true, requests });
  } catch (error) {
    console.error("Get Message Requests Error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load message requests." });
  }
};

const acceptMessageRequest = async (req, res) => {
  try {
    const { requestId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return res.status(400).json({ success: false, message: "Invalid request ID." });
    }

    const request = await MessageRequest.findOne({
      _id: requestId,
      receiver: req.user._id,
      status: "pending"
    });

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Request not found or already handled."
      });
    }

    if (await isBlocked(request.sender, request.receiver)) {
      return res.status(403).json({ success: false, message: "This user is blocked." });
    }

    const updatedRequest = await MessageRequest.findOneAndUpdate(
      { _id: requestId, receiver: req.user._id, status: "pending" },
      { $set: { status: "accepted" } },
      { new: true }
    );

    if (!updatedRequest) {
      return res.status(409).json({ success: false, message: "Request was already handled." });
    }

    try {
      const message = await Message.create({
        sender: updatedRequest.sender,
        receiver: updatedRequest.receiver,
        text: updatedRequest.firstMessage
      });

      const savedMessage = await Message.findById(message._id)
        .populate("sender", "name username avatar")
        .populate("receiver", "name username avatar")
        .lean();

      const io = req.app.get("io");

      if (io) {
        io.to(updatedRequest.sender.toString())
          .to(updatedRequest.receiver.toString())
          .emit("message:new", savedMessage);

        io.to(updatedRequest.sender.toString()).emit("message:request:accepted", {
          requestId: updatedRequest._id,
          receiverId: updatedRequest.receiver
        });
      }

      return res.json({
        success: true,
        message: "Message request accepted.",
        chatMessage: savedMessage
      });
    } catch (error) {
      await MessageRequest.findByIdAndUpdate(updatedRequest._id, {
        $set: { status: "pending" }
      });
      throw error;
    }
  } catch (error) {
    console.error("Accept Message Request Error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to accept message request." });
  }
};

const declineMessageRequest = async (req, res) => {
  try {
    const { requestId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return res.status(400).json({ success: false, message: "Invalid request ID." });
    }

    const request = await MessageRequest.findOneAndUpdate(
      { _id: requestId, receiver: req.user._id, status: "pending" },
      { $set: { status: "declined" } },
      { new: true }
    );

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Request not found or already handled."
      });
    }

    return res.json({ success: true, message: "Message request declined." });
  } catch (error) {
    console.error("Decline Message Request Error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to decline message request." });
  }
};

const blockUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const blocker = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(userId) || userId === blocker.toString()) {
      return res.status(400).json({ success: false, message: "Invalid user ID." });
    }

    const target = await User.findById(userId).select("_id");

    if (!target) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    await Block.updateOne(
      { blocker, blocked: userId },
      { $setOnInsert: { blocker, blocked: userId } },
      { upsert: true }
    );

    await MessageRequest.updateMany(
      {
        status: "pending",
        $or: [
          { sender: blocker, receiver: userId },
          { sender: userId, receiver: blocker }
        ]
      },
      { $set: { status: "declined" } }
    );

    const io = req.app.get("io");
    if (io) {
      io.to(blocker.toString()).emit("user:blocked", { userId });
      io.to(userId).emit("user:blocked", { userId: blocker.toString() });
    }

    return res.json({ success: true, message: "User blocked successfully." });
  } catch (error) {
    console.error("Block User Error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to block user." });
  }
};

const unblockUser = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: "Invalid user ID." });
    }

    await Block.deleteOne({ blocker: req.user._id, blocked: userId });

    return res.json({ success: true, message: "User unblocked successfully." });
  } catch (error) {
    console.error("Unblock User Error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to unblock user." });
  }
};

module.exports = {
  getMessages,
  getMessageRequests,
  acceptMessageRequest,
  declineMessageRequest,
  blockUser,
  unblockUser
};
