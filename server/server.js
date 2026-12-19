
const express = require("express");
const http = require("http");
const cors = require("cors");
const dotenv = require("dotenv");
const dns = require("node:dns");
const mongoose = require("mongoose");
const { Server } = require("socket.io");
const postRoutes = require("./routes/postRoutes");
dotenv.config();
dns.setServers(["8.8.8.8", "8.8.4.4"]);
const app = express();
const server = http.createServer(app);

const allowedOrigins = [
  ...(process.env.CLIENT_URL || "")
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean),
  "http://localhost:5173",
  "https://hello-xeros.vercel.app"
];

const corsOptions = {
  origin: allowedOrigins,
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
};

// Express CORS
app.use(cors(corsOptions));

app.use(express.json({ limit: "10mb" }));

// Socket.IO
const io = new Server(server, {
  cors: corsOptions
});
app.set("io", io);
// Routes
const authRoutes = require("./routes/authRoutes");
const messageRoutes = require("./routes/messageRoutes");
const userRoutes = require("./routes/userRoutes");

app.use("/api/auth", authRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/users", userRoutes);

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
      throw new Error("MONGO_URI is missing in environment variables");
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is missing in environment variables");
    }

    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB Connected Successfully!");
    console.log("Allowed frontend origins:", allowedOrigins);

    server.listen(PORT, () => {
      console.log(`Hello Xero's server running on port ${PORT}`);
      console.log("Socket.IO chat system is ready!");
    });
  } catch (error) {
    console.error("Startup Error:", error.message);
    process.exit(1);
  }
};
app.use("/api/posts", postRoutes);


startServer();
