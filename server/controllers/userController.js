
const mongoose = require("mongoose");
const User = require("../models/User");

// SEARCH USERS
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
      .select("name username avatar bio isOnline lastSeen followers following")
      .sort({ name: 1 })
      .limit(30)
      .lean();

    const formattedUsers = users.map((person) => ({
      ...person,
      followersCount: person.followers?.length || 0,
      followingCount: person.following?.length || 0,
      isFollowing: person.followers?.some(
        (id) => id.toString() === req.user._id.toString()
      ) || false,
      followers: undefined,
      following: undefined
    }));

    return res.json({
      success: true,
      users: formattedUsers
    });
  } catch (error) {
    console.error("Search users error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to search users."
    });
  }
};

// GET USER BY ID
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
      .select("name username avatar bio isOnline lastSeen followers following")
      .lean();

    if (!person) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    return res.json({
      success: true,
      user: {
        ...person,
        followersCount: person.followers?.length || 0,
        followingCount: person.following?.length || 0,
        isFollowing: person.followers?.some(
          (id) => id.toString() === req.user._id.toString()
        ) || false,
        followers: undefined,
        following: undefined
      }
    });
  } catch (error) {
    console.error("Get user by ID error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch user profile."
    });
  }
};

// FOLLOW / UNFOLLOW USER
const toggleFollow = async (req, res) => {
  try {
    const { userId } = req.params;
    const currentUserId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID."
      });
    }

    if (userId.toString() === currentUserId.toString()) {
      return res.status(400).json({
        success: false,
        message: "You cannot follow yourself."
      });
    }

    const targetUser = await User.findById(userId).select("_id");

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    const alreadyFollowing = await User.exists({
      _id: userId,
      followers: currentUserId
    });

    if (alreadyFollowing) {
      await Promise.all([
        User.updateOne(
          { _id: currentUserId },
          { $pull: { following: userId } }
        ),
        User.updateOne(
          { _id: userId },
          { $pull: { followers: currentUserId } }
        )
      ]);
    } else {
      await Promise.all([
        User.updateOne(
          { _id: currentUserId },
          { $addToSet: { following: userId } }
        ),
        User.updateOne(
          { _id: userId },
          { $addToSet: { followers: currentUserId } }
        )
      ]);
    }

    const [updatedTarget, updatedCurrent] = await Promise.all([
      User.findById(userId).select("followers following"),
      User.findById(currentUserId).select("followers following")
    ]);

    return res.json({
      success: true,
      isFollowing: !alreadyFollowing,
      followersCount: updatedTarget.followers.length,
      followingCount: updatedCurrent.following.length,
      message: alreadyFollowing
        ? "User unfollowed successfully."
        : "User followed successfully."
    });
  } catch (error) {
    console.error("Toggle follow error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update follow status."
    });
  }
};

// GET FOLLOWERS OR FOLLOWING LIST
const getFollowList = async (req, res) => {
  try {
    const { userId, type } = req.params;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID."
      });
    }

    if (!["followers", "following"].includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid follow list type."
      });
    }

    const user = await User.findById(userId)
      .select(type)
      .populate({
        path: type,
        select: "name username avatar bio isOnline"
      })
      .lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    return res.json({
      success: true,
      users: user[type] || [],
      count: user[type]?.length || 0
    });
  } catch (error) {
    console.error("Get follow list error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load follow list."
    });
  }
};

// UPDATE THEME PREFERENCE
const updateThemePreference = async (req, res) => {
  try {
    const { themePreference } = req.body;

    const allowedThemes = ["dark", "light", "system"];

    if (!allowedThemes.includes(themePreference)) {
      return res.status(400).json({
        success: false,
        message: "Invalid theme preference."
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { themePreference },
      {
        new: true,
        runValidators: true
      }
    ).select("themePreference");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Theme preference updated successfully.",
      themePreference: user.themePreference
    });
  } catch (error) {
    console.error("Update theme preference error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update theme preference."
    });
  }
};

module.exports = {
  searchUsers,
  getUserById,
  toggleFollow,
  getFollowList,
  updateThemePreference
};
