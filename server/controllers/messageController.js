
const mongoose = require("mongoose");
const Message = require("../models/Message");
const MessageRequest = require("../models/MessageRequest");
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

    const pendingRequest = await MessageRequest.findOne({
      status: "pending",
      $or: [
        { sender: req.user._id, receiver: userId },
        { sender: userId, receiver: req.user._id }
      ]
    });

    if (pendingRequest) {
      return res.status(403).json({
        success: false,
        requestPending: true,
        message: "Accept the message request before opening this chat."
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

    return res.json({
      success: true,
      messages: messages.reverse()
    });
  } catch (error) {
    console.error("Get Messages Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to load messages."
    });
  }
};

// Incoming and outgoing message requests
const getMessageRequests = async (req, res) => {
  try {
    const type = req.query.type === "outgoing" ? "outgoing" : "incoming";

    const filter =
      type === "incoming"
        ? { receiver: req.user._id, status: "pending" }
        : { sender: req.user._id, status: "pending" };

    const requests = await MessageRequest.find(filter)
      .populate("sender", "name username avatar")
      .populate("receiver", "name username avatar")
      .sort({ createdAt: -1 })
      .lean();

    return res.json({
      success: true,
      requests
    });
  } catch (error) {
    console.error("Get Message Requests Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to load message requests."
    });
  }
};

// Accept a message request
const acceptMessageRequest = async (req, res) => {
  try {
    const { requestId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request ID."
      });
    }

    const request = await MessageRequest.findOneAndUpdate(
      {
        _id: requestId,
        receiver: req.user._id,
        status: "pending"
      },
      { $set: { status: "accepted" } },
      { new: true }
    );

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Request not found or already handled."
      });
    }

    try {
      const message = await Message.create({
        sender: request.sender,
        receiver: request.receiver,
        text: request.firstMessage
      });

      const savedMessage = await Message.findById(message._id)
        .populate("sender", "name username avatar")
        .populate("receiver", "name username avatar")
        .lean();

      const io = req.app.get("io");

      if (io) {
        io.to(request.sender.toString())
          .to(request.receiver.toString())
          .emit("message:new", savedMessage);

        io.to(request.sender.toString()).emit("message:request:accepted", {
          requestId: request._id,
          receiverId: request.receiver
        });
      }

      return res.json({
        success: true,
        message: "Message request accepted.",
        chatMessage: savedMessage
      });
    } catch (error) {
      await MessageRequest.findByIdAndUpdate(request._id, {
        $set: { status: "pending" }
      });

      throw error;
    }
  } catch (error) {
    console.error("Accept Message Request Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to accept message request."
    });
  }
};

// Decline a message request
const declineMessageRequest = async (req, res) => {
  try {
    const { requestId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid request ID."
      });
    }

    const request = await MessageRequest.findOneAndUpdate(
      {
        _id: requestId,
        receiver: req.user._id,
        status: "pending"
      },
      { $set: { status: "declined" } },
      { new: true }
    );

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Request not found or already handled."
      });
    }

    return res.json({
      success: true,
      message: "Message request declined."
    });
  } catch (error) {
    console.error("Decline Message Request Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to decline message request."
    });
  }
};

module.exports = {
  getMessages,
  getMessageRequests,
  acceptMessageRequest,
  declineMessageRequest
};
