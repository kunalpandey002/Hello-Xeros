
const mongoose = require("mongoose");
const Post = require("../models/Post");
const cloudinary = require("../config/cloudinary");

const uploadToCloudinary = (file) => {
  return new Promise((resolve, reject) => {
    const resourceType = file.mimetype.startsWith("video/")
      ? "video"
      : "image";

    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "hello-xeros/posts",
        resource_type: resourceType
      },
      (error, result) => {
        if (error) return reject(error);

        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          type: resourceType,
          format: result.format || ""
        });
      }
    );

    stream.end(file.buffer);
  });
};

const populatePost = (query) => {
  return query
    .populate("author", "name username avatar")
    .populate("comments.user", "name username avatar");
};

// GET /api/posts
exports.getPosts = async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 20));

    const posts = await populatePost(
      Post.find()
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
    );

    const total = await Post.countDocuments();

    res.json({
      success: true,
      posts,
      pagination: {
        page,
        limit,
        total,
        hasMore: page * limit < total
      }
    });
  } catch (error) {
    console.error("Get posts error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to load posts."
    });
  }
};

// POST /api/posts
exports.createPost = async (req, res) => {
  try {
    const text = (req.body.text || "").trim();
    const files = req.files || [];

    if (!text && files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Write something or select media."
      });
    }

    if (text.length > 2200) {
      return res.status(400).json({
        success: false,
        message: "Post text cannot exceed 2200 characters."
      });
    }

    const media = [];

    for (const file of files) {
      const uploaded = await uploadToCloudinary(file);
      media.push(uploaded);
    }

    const post = await Post.create({
      author: req.user._id,
      text,
      media
    });

    const populatedPost = await populatePost(
      Post.findById(post._id)
    );

    res.status(201).json({
      success: true,
      message: "Post published successfully.",
      post: populatedPost
    });
  } catch (error) {
    console.error("Create post error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to publish post. Please try again."
    });
  }
};

// PATCH /api/posts/:postId/like
exports.toggleLike = async (req, res) => {
  try {
    const { postId } = req.params;

    if (!mongoose.isValidObjectId(postId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post ID."
      });
    }

    const post = await Post.findById(postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found."
      });
    }

    const userId = req.user._id;
    const alreadyLiked = post.likes.some(
      (id) => id.toString() === userId.toString()
    );

    if (alreadyLiked) {
      await Post.updateOne(
        { _id: postId },
        { $pull: { likes: userId } }
      );
    } else {
      await Post.updateOne(
        { _id: postId },
        { $addToSet: { likes: userId } }
      );
    }

    const updatedPost = await populatePost(
      Post.findById(postId)
    );

    res.json({
      success: true,
      liked: !alreadyLiked,
      post: updatedPost
    });
  } catch (error) {
    console.error("Toggle like error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to update like."
    });
  }
};

// POST /api/posts/:postId/comments
exports.addComment = async (req, res) => {
  try {
    const { postId } = req.params;
    const text = (req.body.text || "").trim();

    if (!mongoose.isValidObjectId(postId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post ID."
      });
    }

    if (!text || text.length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Comment must contain 1 to 1000 characters."
      });
    }

    const post = await Post.findById(postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found."
      });
    }

    post.comments.push({
      user: req.user._id,
      text
    });

    await post.save();

    const updatedPost = await populatePost(
      Post.findById(postId)
    );

    res.status(201).json({
      success: true,
      message: "Comment added.",
      post: updatedPost
    });
  } catch (error) {
    console.error("Add comment error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to add comment."
    });
  }
};
