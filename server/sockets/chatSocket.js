
// const jwt = require("jsonwebtoken");
// const mongoose = require("mongoose");
// const Message = require("../models/Message");
// const User = require("../models/User");

// // Active socket connections for each user
// const activeUsers = new Map();

// // Serialize presence updates for each user
// const presenceQueues = new Map();

// module.exports = (io) => {
//   // Authentication
//   io.use((socket, next) => {
//     try {
//       const token = socket.handshake.auth?.token;

//       if (!token) {
//         return next(new Error("Authentication required."));
//       }

//       const decoded = jwt.verify(token, process.env.JWT_SECRET);

//       socket.userId = decoded.id || decoded._id || decoded.userId;

//       if (
//         !socket.userId ||
//         !mongoose.Types.ObjectId.isValid(socket.userId)
//       ) {
//         return next(new Error("Invalid authentication token."));
//       }

//       next();
//     } catch (error) {
//       next(new Error("Invalid or expired token."));
//     }
//   });

//   // Send currently online users to one socket
//   const syncPresence = (socket) => {
//     for (const [userId, sockets] of activeUsers.entries()) {
//       if (sockets.size > 0) {
//         socket.emit("user:status", {
//           userId,
//           isOnline: true,
//           lastSeen: null
//         });
//       }
//     }
//   };

//   // Queue database presence updates to prevent race conditions
//   const updatePresence = (userId) => {
//     const previous = presenceQueues.get(userId) || Promise.resolve();

//     const current = previous
//       .catch(() => {})
//       .then(async () => {
//         // Always check the latest active connection count
//         const sockets = activeUsers.get(userId);
//         const isOnline = Boolean(sockets && sockets.size > 0);
//         const lastSeen = isOnline ? null : new Date();

//         await User.findByIdAndUpdate(userId, {
//           isOnline,
//           lastSeen
//         });

//         io.emit("user:status", {
//           userId,
//           isOnline,
//           lastSeen
//         });
//       })
//       .catch((error) => {
//         console.error("Presence Update Error:", error.message);
//       });

//     presenceQueues.set(userId, current);

//     current.finally(() => {
//       if (presenceQueues.get(userId) === current) {
//         presenceQueues.delete(userId);
//       }
//     });

//     return current;
//   };

//   io.on("connection", async (socket) => {
//     const senderId = socket.userId.toString();

//     // Join private user room
//     socket.join(senderId);

//     // Register active socket
//     if (!activeUsers.has(senderId)) {
//       activeUsers.set(senderId, new Set());
//     }

//     activeUsers.get(senderId).add(socket.id);

//     console.log("Authenticated socket connected:", senderId);

//     // Update online status
//     await updatePresence(senderId);

//     // Send current online users to this socket
//     syncPresence(socket);

//     // Allow frontend pages to request a fresh presence snapshot
//     socket.on("presence:sync", () => {
//       syncPresence(socket);
//     });

//     // Typing started
//     socket.on("typing:start", (payload) => {
//       const receiverId = payload?.receiverId;

//       if (
//         !mongoose.Types.ObjectId.isValid(receiverId) ||
//         receiverId.toString() === senderId
//       ) {
//         return;
//       }

//       io.to(receiverId.toString()).emit("user:typing", {
//         userId: senderId,
//         isTyping: true
//       });
//     });

//     // Typing stopped
//     socket.on("typing:stop", (payload) => {
//       const receiverId = payload?.receiverId;

//       if (
//         !mongoose.Types.ObjectId.isValid(receiverId) ||
//         receiverId.toString() === senderId
//       ) {
//         return;
//       }

//       io.to(receiverId.toString()).emit("user:typing", {
//         userId: senderId,
//         isTyping: false
//       });
//     });

//     // Send message
//     socket.on("message:send", async (payload, callback) => {
//       try {
//         const receiverId = payload?.receiverId;

//         const text = typeof payload?.text === "string"
//           ? payload.text.trim()
//           : "";

//         if (
//           !mongoose.Types.ObjectId.isValid(receiverId) ||
//           receiverId.toString() === senderId
//         ) {
//           return callback?.({
//             success: false,
//             message: "Invalid receiver."
//           });
//         }

//         if (!text || text.length > 5000) {
//           return callback?.({
//             success: false,
//             message: "Message must contain 1 to 5000 characters."
//           });
//         }

//         const receiver = await User.findById(receiverId).select("_id");

//         if (!receiver) {
//           return callback?.({
//             success: false,
//             message: "Receiver not found."
//           });
//         }

//         const message = await Message.create({
//           sender: senderId,
//           receiver: receiverId,
//           text
//         });

//         const savedMessage = await Message.findById(message._id)
//           .populate("sender", "name username avatar")
//           .populate("receiver", "name username avatar")
//           .lean();

//         io.to(senderId)
//           .to(receiverId.toString())
//           .emit("message:new", savedMessage);

//         callback?.({
//           success: true,
//           message: savedMessage
//         });
//       } catch (error) {
//         console.error("Send Message Error:", error.message);

//         callback?.({
//           success: false,
//           message: "Message could not be sent."
//         });
//       }
//     });

//     // Disconnect
//     socket.on("disconnect", async () => {
//       console.log("Socket disconnected:", senderId);

//       const sockets = activeUsers.get(senderId);

//       if (sockets) {
//         sockets.delete(socket.id);

//         if (sockets.size === 0) {
//           activeUsers.delete(senderId);
//         }
//       }

//       // Update offline only when the last connection is gone
//       await updatePresence(senderId);
//     });
//   });
// };



const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const Message = require("../models/Message");
const User = require("../models/User");

const activeUsers = new Map();
const presenceQueues = new Map();
const activeCalls = new Map();
const MessageRequest = require("../models/MessageRequest");
const Block = require("../models/Block");
module.exports = (io) => {
  // Authenticate socket connections
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;

      if (!token) {
        return next(new Error("Authentication required."));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.id || decoded._id || decoded.userId;

      if (
        !socket.userId ||
        !mongoose.Types.ObjectId.isValid(socket.userId)
      ) {
        return next(new Error("Invalid authentication token."));
      }

      next();
    } catch {
      next(new Error("Invalid or expired token."));
    }
  });

const syncPresence = async (socket) => {
  try {
    const users = await User.find({})
      .select("_id isOnline lastSeen")
      .lean();

    for (const user of users) {
      const userId = user._id.toString();
      const sockets = activeUsers.get(userId);
      const isOnline = Boolean(sockets && sockets.size > 0);

      socket.emit("user:status", {
        userId,
        isOnline,
        lastSeen: isOnline ? null : user.lastSeen
      });
    }
  } catch (error) {
    console.error("Presence Sync Error:", error.message);
  }
};

  const updatePresence = (userId) => {
    const previous = presenceQueues.get(userId) || Promise.resolve();

    const current = previous
      .catch(() => {})
      .then(async () => {
        const sockets = activeUsers.get(userId);
        const isOnline = Boolean(sockets && sockets.size > 0);
        const lastSeen = isOnline ? null : new Date();

        await User.findByIdAndUpdate(userId, {
          isOnline,
          lastSeen
        });

        io.emit("user:status", {
          userId,
          isOnline,
          lastSeen
        });
      })
      .catch((error) => {
        console.error("Presence Update Error:", error.message);
      });

    presenceQueues.set(userId, current);

    current.finally(() => {
      if (presenceQueues.get(userId) === current) {
        presenceQueues.delete(userId);
      }
    });

    return current;
  };

  // Call helpers
  const getCallForUser = (userId) => {
    for (const [callId, call] of activeCalls.entries()) {
      if (call.callerId === userId || call.receiverId === userId) {
        return { callId, call };
      }
    }

    return null;
  };

  const endCall = (callId, endedBy, reason = "ended") => {
    const call = activeCalls.get(callId);

    if (!call) return false;

    activeCalls.delete(callId);

    const otherUserId =
      call.callerId === endedBy
        ? call.receiverId
        : call.callerId;

    io.to(otherUserId).emit("call:ended", {
      callId,
      endedBy,
      reason
    });

    io.to(endedBy).emit("call:ended", {
      callId,
      endedBy,
      reason
    });

    return true;
  };

  io.on("connection", async (socket) => {
    const senderId = socket.userId.toString();

    socket.join(senderId);

    if (!activeUsers.has(senderId)) {
      activeUsers.set(senderId, new Set());
    }

    activeUsers.get(senderId).add(socket.id);

    console.log("Authenticated socket connected:", senderId);

    await updatePresence(senderId);
    syncPresence(socket);

    socket.on("presence:sync", () => {
      syncPresence(socket);
    });

    // Typing events
    socket.on("typing:start", (payload) => {
      const receiverId = payload?.receiverId;

      if (
        !mongoose.Types.ObjectId.isValid(receiverId) ||
        receiverId.toString() === senderId
      ) return;

      io.to(receiverId.toString()).emit("user:typing", {
        userId: senderId,
        isTyping: true
      });
    });

    socket.on("typing:stop", (payload) => {
      const receiverId = payload?.receiverId;

      if (
        !mongoose.Types.ObjectId.isValid(receiverId) ||
        receiverId.toString() === senderId
      ) return;

      io.to(receiverId.toString()).emit("user:typing", {
        userId: senderId,
        isTyping: false
      });
    });

  

socket.on("message:send", async (data = {}, callback = () => {}) => {
  try {
    const senderId = socket.userId;
    const { receiverId, text } = data;

    if (!mongoose.Types.ObjectId.isValid(receiverId)) {
      return callback({
        success: false,
        message: "Invalid receiver."
      });
    }

    if (receiverId.toString() === senderId.toString()) {
      return callback({
        success: false,
        message: "You cannot message yourself."
      });
    }

    const messageText = String(text || "").trim();

    if (!messageText || messageText.length > 5000) {
      return callback({
        success: false,
        message: "Message must contain 1 to 5000 characters."
      });
    }

    const receiver = await User.findById(receiverId)
      .select("_id following");

    if (!receiver) {
      return callback({
        success: false,
        message: "User not found."
      });
    }

    // Block check: either user blocking the other prevents messaging.
    const blocked = await Block.exists({
      $or: [
        { blocker: senderId, blocked: receiverId },
        { blocker: receiverId, blocked: senderId }
      ]
    });

    if (blocked) {
      return callback({
        success: false,
        blocked: true,
        message: "You cannot message this user."
      });
    }

    // Check existing request between these users.
    let existingRequest = await MessageRequest.findOne({
      sender: senderId,
      receiver: receiverId
    });

    // Accepted request OR receiver follows sender = normal chat.
    const receiverFollowsSender = receiver.following.some(
      (id) => id.toString() === senderId.toString()
    );

    const requestAccepted =
      existingRequest && existingRequest.status === "accepted";

    if (receiverFollowsSender || requestAccepted) {
      const message = await Message.create({
        sender: senderId,
        receiver: receiverId,
        text: messageText
      });

      const savedMessage = await Message.findById(message._id)
        .populate("sender", "name username avatar")
        .populate("receiver", "name username avatar")
        .lean();

      io.to(senderId.toString())
        .to(receiverId.toString())
        .emit("message:new", savedMessage);

      return callback({
        success: true,
        message: savedMessage
      });
    }

    // Do not create duplicate pending requests.
    if (existingRequest && existingRequest.status === "pending") {
      return callback({
        success: true,
        requestPending: true,
        message: "Your message request is already pending.",
        requestId: existingRequest._id
      });
    }

    // Resend a previously declined request using the same document.
    if (existingRequest && existingRequest.status === "declined") {
      existingRequest.status = "pending";
      existingRequest.firstMessage = messageText;
      await existingRequest.save();
    } else {
      existingRequest = await MessageRequest.create({
        sender: senderId,
        receiver: receiverId,
        firstMessage: messageText
      });
    }

    const populatedRequest = await MessageRequest.findById(
      existingRequest._id
    )
      .populate("sender", "name username avatar")
      .populate("receiver", "name username avatar")
      .lean();

    io.to(receiverId.toString()).emit(
      "message:request:new",
      populatedRequest
    );

    return callback({
      success: true,
      requestPending: true,
      message: "Message request sent successfully.",
      request: populatedRequest
    });

  } catch (error) {
    console.error("Message Send Error:", error.message);

    return callback({
      success: false,
      message: "Unable to send message."
    });
  }
});


    // Initiate voice or video call
    socket.on("call:invite", async (payload, callback) => {
      try {
        const receiverId = String(payload?.receiverId || "");
        const callType = payload?.callType;

        if (
          !mongoose.Types.ObjectId.isValid(receiverId) ||
          receiverId === senderId
        ) {
          return callback?.({
            success: false,
            message: "Invalid receiver."
          });
        }

        if (!["audio", "video"].includes(callType)) {
          return callback?.({
            success: false,
            message: "Invalid call type."
          });
        }

        const receiver = await User.findById(receiverId).select("_id name username");

        if (!receiver) {
          return callback?.({
            success: false,
            message: "User not found."
          });
        }

        if (!activeUsers.has(receiverId)) {
          return callback?.({
            success: false,
            message: "User is offline."
          });
        }

        if (getCallForUser(senderId) || getCallForUser(receiverId)) {
          return callback?.({
            success: false,
            message: "User is already in another call."
          });
        }

        const callId = new mongoose.Types.ObjectId().toString();

        const call = {
          callerId: senderId,
          receiverId,
          callType,
          status: "ringing",
          createdAt: new Date()
        };

        activeCalls.set(callId, call);

        io.to(receiverId).emit("call:incoming", {
          callId,
          callerId: senderId,
          callType
        });

        callback?.({
          success: true,
          callId,
          receiver: {
            id: receiver._id,
            name: receiver.name,
            username: receiver.username
          }
        });
      } catch (error) {
        console.error("Call Invite Error:", error.message);

        callback?.({
          success: false,
          message: "Unable to start call."
        });
      }
    });

    // Accept call
    socket.on("call:accept", (payload, callback) => {
      const callId = String(payload?.callId || "");
      const call = activeCalls.get(callId);

      if (!call || call.receiverId !== senderId) {
        return callback?.({
          success: false,
          message: "Call is no longer available."
        });
      }

      call.status = "accepted";

      io.to(call.callerId).emit("call:accepted", {
        callId,
        acceptedBy: senderId,
        callType: call.callType
      });

      callback?.({
        success: true,
        callId,
        callType: call.callType,
        peerId: call.callerId
      });
    });

    // Reject call
    socket.on("call:reject", (payload, callback) => {
      const callId = String(payload?.callId || "");
      const call = activeCalls.get(callId);

      if (!call || call.receiverId !== senderId) {
        return callback?.({
          success: false,
          message: "Call is no longer available."
        });
      }

      endCall(callId, senderId, "rejected");

      callback?.({ success: true });
    });

    // WebRTC offer
    socket.on("call:offer", (payload, callback) => {
      const callId = String(payload?.callId || "");
      const call = activeCalls.get(callId);

      if (
        !call ||
        call.status !== "accepted" ||
        ![call.callerId, call.receiverId].includes(senderId)
      ) {
        return callback?.({
          success: false,
          message: "Call is not active."
        });
      }

      const peerId =
        call.callerId === senderId
          ? call.receiverId
          : call.callerId;

      io.to(peerId).emit("call:offer", {
        callId,
        offer: payload?.offer
      });

      callback?.({ success: true });
    });

    // WebRTC answer
    socket.on("call:answer", (payload, callback) => {
      const callId = String(payload?.callId || "");
      const call = activeCalls.get(callId);

      if (
        !call ||
        call.status !== "accepted" ||
        ![call.callerId, call.receiverId].includes(senderId)
      ) {
        return callback?.({
          success: false,
          message: "Call is not active."
        });
      }

      const peerId =
        call.callerId === senderId
          ? call.receiverId
          : call.callerId;

      io.to(peerId).emit("call:answer", {
        callId,
        answer: payload?.answer
      });

      callback?.({ success: true });
    });

    // ICE candidate exchange
    socket.on("call:ice-candidate", (payload) => {
      const callId = String(payload?.callId || "");
      const call = activeCalls.get(callId);

      if (
        !call ||
        call.status !== "accepted" ||
        ![call.callerId, call.receiverId].includes(senderId)
      ) return;

      const peerId =
        call.callerId === senderId
          ? call.receiverId
          : call.callerId;

      io.to(peerId).emit("call:ice-candidate", {
        callId,
        candidate: payload?.candidate
      });
    });

    // End active call
    socket.on("call:end", (payload, callback) => {
      const callId = String(payload?.callId || "");
      const call = activeCalls.get(callId);

      if (
        !call ||
        ![call.callerId, call.receiverId].includes(senderId)
      ) {
        return callback?.({
          success: false,
          message: "Call is no longer active."
        });
      }

      endCall(callId, senderId, "ended");
      callback?.({ success: true });
    });

    // Disconnect
    socket.on("disconnect", async () => {
      console.log("Socket disconnected:", senderId);

      const sockets = activeUsers.get(senderId);

      if (sockets) {
        sockets.delete(socket.id);

        if (sockets.size === 0) {
          activeUsers.delete(senderId);

          const activeCall = getCallForUser(senderId);

          if (activeCall) {
            endCall(activeCall.callId, senderId, "disconnected");
          }
        }
      }

      await updatePresence(senderId);
    });
  });
};
