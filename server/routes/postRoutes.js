
const express = require("express");
const multer = require("multer");
const protect = require("../middleware/authMiddleware");

const {
  getPosts,
  createPost,
  toggleLike,
  addComment
} = require("../controllers/postController");

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: 8,
    fileSize: 25 * 1024 * 1024
  },
  fileFilter: (req, file, callback) => {
    const allowed = /^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm|quicktime))$/;

    if (!allowed.test(file.mimetype)) {
      return callback(
        new Error("Only JPG, PNG, WEBP, GIF, MP4, WEBM and MOV files are allowed.")
      );
    }

    callback(null, true);
  }
});

router.get("/", protect, getPosts);
router.post("/", protect, upload.array("media", 8), createPost);
router.patch("/:postId/like", protect, toggleLike);
router.post("/:postId/comments", protect, addComment);

module.exports = router;
