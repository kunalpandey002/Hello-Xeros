
const express = require("express");
const http = require("http");
const cors = require("cors");
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const { Server } = require("socket.io");

dotenv.config();

const app = express();
const server = http.createServer(app);

const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5173";

app.use(cors({
  origin: CLIENT_URL,
  credentials: true
}));

app.use(express.json({ limit: "10mb" }));

const io = new Server(server, {
  cors: {
    origin: CLIENT_URL,
    methods: ["GET", "POST"],
    credentials: true
  }
});

// Routes
const authRoutes = require("./routes/authRoutes");
const messageRoutes = require("./routes/messageRoutes");

app.use("/api/auth", authRoutes);
app.use("/api/messages", messageRoutes);

// Health check
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Welcome to Hello Xero's API!",
    status: "Running"
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    server: "Online",
    database: mongoose.connection.readyState === 1
      ? "Connected"
      : "Disconnected"
  });
});

// Socket.IO chat system
require("./sockets/chatSocket")(io);

// Database and server startup
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is missing in .env file");
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is missing in .env file");
    }

    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB Connected Successfully!");

    server.listen(PORT, () => {
      console.log(`Hello Xero's server running on port ${PORT}`);
      console.log("Socket.IO chat system is ready!");
    });
  } catch (error) {
    console.error("Startup Error:", error.message);
    process.exit(1);
  }
};

const userRoutes = require("./routes/userRoutes");

app.use("/api/users", userRoutes);
startServer();
