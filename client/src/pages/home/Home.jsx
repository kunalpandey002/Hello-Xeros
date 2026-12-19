import {
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { apiRequest } from "../../services/api";
import { connectSocket, getSocket } from "../../services/socket";
import "../../styles/Home.css";

function Home() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Existing people and presence states
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [followLoading, setFollowLoading] = useState({});
  const [followError, setFollowError] = useState("");

  

  // Feed states
  const [posts, setPosts] = useState([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [postError, setPostError] = useState("");
  const [postText, setPostText] = useState("");
  const [selectedMedia, setSelectedMedia] = useState([]);
  const [publishing, setPublishing] = useState(false);
  const [commentInputs, setCommentInputs] = useState({});
  const [commentLoading, setCommentLoading] = useState({});

  const requestIdRef = useRef(0);
  const latestStatusRef = useRef({});
  const fileInputRef = useRef(null);
  const mediaUrlsRef = useRef([]);

  const getInitial = (name) =>
    name?.charAt(0)?.toUpperCase() || "U";

  const currentUserId = String(user?._id || user?.id || "");

  // Existing users API
  const loadUsers = useCallback(async (query) => {
    const requestId = ++requestIdRef.current;

    try {
      setLoading(true);
      setError("");

      const data = await apiRequest(
        `/users?search=${encodeURIComponent(query)}`
      );

      if (requestId !== requestIdRef.current) return;

      const fetchedUsers = data.users || [];

      const updatedUsers = fetchedUsers.map((person) => {
        const latestStatus = latestStatusRef.current[
          String(person._id)
        ];

        return latestStatus
          ? { ...person, ...latestStatus }
          : person;
      });

      setUsers(updatedUsers);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      setError(err.message || "Unable to load users.");
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  // Follow / Unfollow — uses the existing protected users API.
  const handleToggleFollow = async (personId) => {
    if (!personId || followLoading[personId]) return;

    try {
      setFollowError("");
      setFollowLoading((previous) => ({ ...previous, [personId]: true }));

      const data = await apiRequest(`/users/${personId}/follow`, {
        method: "PATCH"
      });

      setUsers((previous) =>
        previous.map((person) => {
          if (String(person._id) !== String(personId)) return person;

          const nextFollowing = Boolean(data.isFollowing);
          const fallbackCount = Math.max(
            0,
            Number(person.followersCount || 0) + (nextFollowing ? 1 : -1)
          );

          return {
            ...person,
            isFollowing: nextFollowing,
            followersCount: Number.isFinite(Number(data.followersCount))
              ? Number(data.followersCount)
              : fallbackCount
          };
        })
      );
    } catch (err) {
      setFollowError(err.message || "Unable to update follow status.");
    } finally {
      setFollowLoading((previous) => ({ ...previous, [personId]: false }));
    }
  };

  // Existing search debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      loadUsers(search);
    }, 300);

    return () => clearTimeout(timer);
  }, [search, loadUsers]);

  // Existing Socket.IO presence — unchanged
  useEffect(() => {
    let socket;

    try {
      socket = getSocket() || connectSocket();
    } catch (err) {
      setError("Connection unavailable. Please login again.");
      return;
    }

    const handleConnect = () => {
      setError("");
      socket.emit("presence:sync");
    };

    const handleConnectError = () => {
      setError("Connection lost. Please check your internet connection.");
    };

    const handleUserStatus = (status) => {
      const targetId = String(status.userId);

      const updatedStatus = {
        isOnline: Boolean(status.isOnline),
        lastSeen: status.lastSeen
      };

      latestStatusRef.current[targetId] = updatedStatus;

      setUsers((previous) =>
        previous.map((person) =>
          String(person._id) === targetId
            ? { ...person, ...updatedStatus }
            : person
        )
      );
    };

    socket.on("connect", handleConnect);
    socket.on("connect_error", handleConnectError);
    socket.on("user:status", handleUserStatus);

    if (socket.connected) {
      socket.emit("presence:sync");
    }

    return () => {
      socket.off("connect", handleConnect);
      socket.off("connect_error", handleConnectError);
      socket.off("user:status", handleUserStatus);
    };
  }, []);

  // Load latest posts
  const loadPosts = useCallback(async () => {
    try {
      setPostsLoading(true);
      setPostError("");

      const data = await apiRequest("/posts");

      setPosts(data.posts || []);
    } catch (err) {
      setPostError(err.message || "Unable to load posts.");
    } finally {
      setPostsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  // Revoke temporary preview URLs
  useEffect(() => {
    return () => {
      mediaUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      mediaUrlsRef.current = [];
    };
  }, []);

  // Select photos and videos
  const handleMediaSelect = (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";

    if (!files.length) return;

    const validFiles = [];
    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
      "video/mp4",
      "video/webm",
      "video/quicktime"
    ];

    for (const file of files) {
      if (!allowedTypes.includes(file.type)) {
        setPostError(`${file.name}: Unsupported media format.`);
        continue;
      }

      if (file.size > 25 * 1024 * 1024) {
        setPostError(`${file.name}: Maximum file size is 25 MB.`);
        continue;
      }

      validFiles.push(file);
    }

    setSelectedMedia((previous) => {
      const remaining = 8 - previous.length;

      if (remaining <= 0) {
        setPostError("You can upload a maximum of 8 files.");
        return previous;
      }

      if (validFiles.length > remaining) {
        setPostError("A post can contain a maximum of 8 media files.");
      } else {
        setPostError("");
      }

      const newItems = validFiles.slice(0, remaining).map((file) => {
        const url = URL.createObjectURL(file);
        mediaUrlsRef.current.push(url);

        return {
          file,
          url,
          type: file.type.startsWith("video/") ? "video" : "image"
        };
      });

      return [...previous, ...newItems];
    });
  };

  // Remove selected media
  const removeMedia = (index) => {
    setSelectedMedia((previous) => {
      const item = previous[index];

      if (item) {
        URL.revokeObjectURL(item.url);
        mediaUrlsRef.current = mediaUrlsRef.current.filter(
          (url) => url !== item.url
        );
      }

      return previous.filter((_, itemIndex) => itemIndex !== index);
    });
  };

  // Publish post
  const handleCreatePost = async (event) => {
    event.preventDefault();

    if (!postText.trim() && selectedMedia.length === 0) {
      setPostError("Write something or select a photo/video.");
      return;
    }

    try {
      setPublishing(true);
      setPostError("");

      const formData = new FormData();
      formData.append("text", postText.trim());

      selectedMedia.forEach((item) => {
        formData.append("media", item.file);
      });

      const data = await apiRequest("/posts", {
        method: "POST",
        body: formData
      });

      if (data.post) {
        setPosts((previous) => [data.post, ...previous]);
      }

      selectedMedia.forEach((item) => {
        URL.revokeObjectURL(item.url);
        mediaUrlsRef.current = mediaUrlsRef.current.filter(
          (url) => url !== item.url
        );
      });

      setSelectedMedia([]);
      setPostText("");

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (err) {
      setPostError(err.message || "Unable to publish post.");
    } finally {
      setPublishing(false);
    }
  };

  // Like / Unlike post
  const handleLike = async (postId) => {
    try {
      const data = await apiRequest(`/posts/${postId}/like`, {
        method: "PATCH"
      });

      if (data.post) {
        setPosts((previous) =>
          previous.map((post) =>
            post._id === postId ? data.post : post
          )
        );
      }
    } catch (err) {
      setPostError(err.message || "Unable to update like.");
    }
  };

  // Comment input
  const updateCommentInput = (postId, value) => {
    setCommentInputs((previous) => ({
      ...previous,
      [postId]: value
    }));
  };

  // Add comment
  const handleComment = async (event, postId) => {
    event.preventDefault();

    const text = (commentInputs[postId] || "").trim();

    if (!text) return;

    try {
      setCommentLoading((previous) => ({
        ...previous,
        [postId]: true
      }));

      const data = await apiRequest(`/posts/${postId}/comments`, {
        method: "POST",
        body: JSON.stringify({ text })
      });

      if (data.post) {
        setPosts((previous) =>
          previous.map((post) =>
            post._id === postId ? data.post : post
          )
        );
      }

      setCommentInputs((previous) => ({
        ...previous,
        [postId]: ""
      }));
    } catch (err) {
      setPostError(err.message || "Unable to add comment.");
    } finally {
      setCommentLoading((previous) => ({
        ...previous,
        [postId]: false
      }));
    }
  };

  // Logout
  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const formatDate = (date) => {
    if (!date) return "";

    const value = new Date(date);

    if (Number.isNaN(value.getTime())) return "";

    return value.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short"
    });
  };

  const isLiked = (post) =>
    (post.likes || []).some(
      (id) => String(id?._id || id) === currentUserId
    );

  return (
    <div className="home-page">
      {/* HEADER */}
      <header className="home-header">
        <div
          className="home-logo"
          onClick={() => navigate("/")}
          style={{ cursor: "pointer" }}
        >
          HELLO XERO'S<span>.</span>
        </div>

        <div className="home-header-right">
          <button
            className="settings-nav-btn"
            onClick={() => navigate("/settings")}
            aria-label="Open settings"
            title="Settings"
          >
            <span>⚙</span>
            <span>Settings</span>
          </button>

          <div
            className="home-user-info"
            onClick={() => navigate("/profile")}
            style={{ cursor: "pointer" }}
            title="View profile"
          >
            <div className="home-avatar">
              {user?.avatar ? (
                <img src={user.avatar} alt={user.name} />
              ) : (
                getInitial(user?.name)
              )}
            </div>
            <span>{user?.name}</span>
          </div>

          <button className="logout-btn" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      <main className="home-dashboard">
        {/* WELCOME */}
        <section className="home-welcome">
          <div>
            <p className="home-tag">YOUR SOCIAL WORLD</p>
            <h1>Welcome, {user?.name || "User"}.</h1>
            <p className="home-subtitle">
              Share moments. Discover people. Stay connected.
            </p>
          </div>

          <div className="welcome-decoration">HX</div>
        </section>

        {/* STORIES PREVIEW */}
        <section className="stories-section">
          <div className="feed-section-heading">
            <div>
              <p className="section-eyebrow">YOUR CIRCLE</p>
              <h2>Stories</h2>
            </div>
            <span className="coming-soon-label">COMING SOON</span>
          </div>

          <div className="stories-list">
            <div className="story-item">
              <div className="story-ring own-story">
                <div className="story-avatar">
                  {user?.avatar ? (
                    <img src={user.avatar} alt={user.name} />
                  ) : (
                    getInitial(user?.name)
                  )}
                </div>
                <span className="story-add">+</span>
              </div>
              <span>Your story</span>
            </div>

            {users.slice(0, 9).map((person) => (
              <div
                className="story-item"
                key={person._id}
                onClick={() => navigate(`/chat/${person._id}`)}
                title={`Message ${person.name}`}
              >
                <div className="story-ring">
                  <div className="story-avatar">
                    {person.avatar ? (
                      <img src={person.avatar} alt={person.name} />
                    ) : (
                      getInitial(person.name)
                    )}
                  </div>
                </div>
                <span>{person.username || person.name}</span>
              </div>
            ))}
          </div>
          <p className="stories-note">
            Story publishing is coming soon. You can already share photos and videos in posts.
          </p>
        </section>

        {/* CREATE POST */}
        <section className="create-post-card">
          <div className="feed-section-heading">
            <div>
              <p className="section-eyebrow">CREATE SOMETHING</p>
              <h2>Create a post</h2>
            </div>
            <span className="create-post-icon">✦</span>
          </div>

          <form onSubmit={handleCreatePost}>
            <div className="composer-top">
              <div className="composer-avatar">
                {user?.avatar ? (
                  <img src={user.avatar} alt={user.name} />
                ) : (
                  getInitial(user?.name)
                )}
              </div>

              <textarea
                value={postText}
                onChange={(event) => setPostText(event.target.value)}
                placeholder={`What's happening, ${user?.name || "there"}?`}
                maxLength={2200}
                rows={3}
              />
            </div>

            {selectedMedia.length > 0 && (
              <div className="composer-preview">
                {selectedMedia.map((item, index) => (
                  <div className="composer-preview-item" key={item.url}>
                    {item.type === "video" ? (
                      <video src={item.url} controls />
                    ) : (
                      <img src={item.url} alt="Post preview" />
                    )}

                    <button
                      type="button"
                      className="remove-media-btn"
                      onClick={() => removeMedia(index)}
                      aria-label="Remove media"
                    >
                      ×
                    </button>

                    <span className="preview-type">
                      {item.type}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {postError && (
              <div className="post-error">{postError}</div>
            )}

            <div className="composer-bottom">
              <div className="composer-tools">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                  multiple
                  hidden
                  onChange={handleMediaSelect}
                />

                <button
                  type="button"
                  className="media-select-btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <svg
                    className="media-tool-icon photo-tool-icon"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="3" width="18" height="18" rx="3" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <path d="m21 15-5-5L5 21" />
                  </svg>
                  <span>Photos</span>
                </button>

                <button
                  type="button"
                  className="media-select-btn video-select-btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <svg
                    className="media-tool-icon video-tool-icon"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="5" width="13" height="14" rx="3" />
                    <path d="m16 10 5-3v10l-5-3" />
                  </svg>
                  <span>Videos</span>
                </button>

                <span className="media-limit">
                  {selectedMedia.length}/8
                </span>
              </div>

              <button
                className="publish-post-btn"
                type="submit"
                disabled={
                  publishing ||
                  (!postText.trim() && selectedMedia.length === 0)
                }
              >
                {publishing ? "Publishing..." : "Publish"}
                <span>↗</span>
              </button>
            </div>
          </form>
        </section>

        {/* LATEST FEED */}
        <section className="latest-feed-section">
          <div className="feed-section-heading latest-heading">
            <div>
              <p className="section-eyebrow">WHAT'S NEW</p>
              <h2>Latest Feed</h2>
              <p>Discover the latest moments from your community.</p>
            </div>

            <button
              className="refresh-feed-btn"
              onClick={loadPosts}
              disabled={postsLoading}
              title="Refresh feed"
            >
              ↻ Refresh
            </button>
          </div>

          {postsLoading ? (
            <div className="feed-state">
              <div className="feed-loader"></div>
              Loading latest posts...
            </div>
          ) : postError && posts.length === 0 ? (
            <div className="feed-state feed-state-error">
              {postError}
              <button onClick={loadPosts}>Try again</button>
            </div>
          ) : posts.length === 0 ? (
            <div className="feed-empty">
              <div className="feed-empty-icon">✦</div>
              <h3>Your feed is waiting</h3>
              <p>
                Be the first to share a photo, video or thought with your community.
              </p>
            </div>
          ) : (
            <div className="posts-list">
              {posts.map((post) => {
                const author = post.author || {};
                const liked = isLiked(post);
                const media = post.media || [];
                const hasVideo = media.some(
                  (item) => item.type === "video"
                );

                return (
                  <article className="feed-post-card" key={post._id}>
                    <div className="post-author-row">
                      <div className="post-author-avatar">
                        {author.avatar ? (
                          <img src={author.avatar} alt={author.name} />
                        ) : (
                          getInitial(author.name)
                        )}
                      </div>

                      <div className="post-author-details">
                        <h3>{author.name || "Hello Xero's User"}</h3>
                        <span>
                          @{author.username || "user"} · {formatDate(post.createdAt)}
                        </span>
                      </div>

                      {hasVideo && (
                        <span className="post-reel-label">
                          <span>▶</span> VIDEO
                        </span>
                      )}
                    </div>

                    {post.text && (
                      <p className="post-caption">{post.text}</p>
                    )}

                    {media.length > 0 && (
                      <div
                        className={`post-media-grid ${media.length === 1 ? "single-media" : ""
                          }`}
                      >
                        {media.map((item, index) => (
                          <div className="post-media-item" key={`${item.publicId || item.url}-${index}`}>
                            {item.type === "video" ? (
                              <video
                                src={item.url}
                                controls
                                playsInline
                                preload="metadata"
                              />
                            ) : (
                              <img
                                src={item.url}
                                alt="Post media"
                                loading="lazy"
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="post-stats">
                      <span>{post.likes?.length || 0} likes</span>
                      <span>{post.comments?.length || 0} comments</span>
                    </div>

                    <div className="post-actions">
                      <button
                        className={`post-action-btn ${liked ? "liked" : ""}`}
                        onClick={() => handleLike(post._id)}
                      >
                        <span>{liked ? "♥" : "♡"}</span>
                        {liked ? "Liked" : "Like"}
                      </button>

                      <button
                        className="post-action-btn"
                        onClick={() => {
                          document
                            .getElementById(`comment-${post._id}`)
                            ?.focus();
                        }}
                      >
                        <span>◯</span>
                        Comment
                      </button>

                      <button
                        className="post-action-btn"
                        onClick={() => {
                          if (navigator.share) {
                            navigator.share({
                              title: "Hello Xero's",
                              text: post.text || "Check out this post!",
                              url: window.location.origin
                            }).catch(() => { });
                          } else {
                            navigator.clipboard?.writeText(
                              `${window.location.origin}/`
                            );
                          }
                        }}
                      >
                        <span>↗</span>
                        Share
                      </button>
                    </div>

                    {post.comments?.length > 0 && (
                      <div className="post-comments">
                        {post.comments.map((comment) => (
                          <div
                            className="post-comment"
                            key={comment._id}
                          >
                            <strong>
                              {comment.user?.name || "User"}
                            </strong>
                            <span>{comment.text}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <form
                      className="comment-form"
                      onSubmit={(event) => handleComment(event, post._id)}
                    >
                      <input
                        id={`comment-${post._id}`}
                        value={commentInputs[post._id] || ""}
                        onChange={(event) =>
                          updateCommentInput(post._id, event.target.value)
                        }
                        placeholder="Write a comment..."
                        maxLength={1000}
                      />

                      <button
                        type="submit"
                        disabled={
                          commentLoading[post._id] ||
                          !(commentInputs[post._id] || "").trim()
                        }
                      >
                        {commentLoading[post._id] ? "..." : "Send"}
                      </button>
                    </form>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* EXISTING PEOPLE SECTION */}
        <section className="people-section">
          <div className="people-heading">
            <div>
              <p className="section-eyebrow">DISCOVER</p>
              <h2>People</h2>
              <p>Find people on Hello Xero's and start chatting.</p>
            </div>

            <span className="people-count">
              {users.length} USERS
            </span>
          </div>

          <div className="people-search">
            <span>⌕</span>

            <input
              type="text"
              placeholder="Search by name or username..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            {search && (
              <button onClick={() => setSearch("")}>×</button>
            )}
          </div>

          {followError && (
            <div className="people-message error" role="alert">
              {followError}
            </div>
          )}

          {loading ? (
            <div className="people-message">Loading people...</div>
          ) : error ? (
            <div className="people-message error">{error}</div>
          ) : users.length === 0 ? (
            <div className="people-empty">
              <div className="empty-icon">✦</div>
              <h3>No people found</h3>
              <p>
                {search
                  ? "Try another name or username."
                  : "No other registered users are available yet."}
              </p>
            </div>
          ) : (
            <div className="people-grid">
              {users.map((person) => (
                <article className="person-card" key={person._id}>
                  <div className="person-card-top">
                    <div className="person-avatar">
                      {person.avatar ? (
                        <img src={person.avatar} alt={person.name} />
                      ) : (
                        getInitial(person.name)
                      )}
                    </div>

                    <span className="person-status">
                      <i className={person.isOnline ? "online" : ""}></i>
                      {person.isOnline ? "Online" : "Offline"}
                    </span>
                  </div>

                  <h3>{person.name}</h3>

                  <p className="person-username">
                    @{person.username}
                  </p>

                  <p className="person-bio">
                    {person.bio || "Welcome to Hello Xero's."}
                  </p>

                  <div className="person-social-stats">
                    <span>
                      <strong>{person.followersCount ?? 0}</strong> followers
                    </span>
                    <span>
                      <strong>{person.followingCount ?? 0}</strong> following
                    </span>
                  </div>

                  <button
                    type="button"
                    className={`follow-user-btn ${person.isFollowing ? "is-following" : ""}`}
                    onClick={() => handleToggleFollow(person._id)}
                    disabled={Boolean(followLoading[person._id])}
                  >
                    {followLoading[person._id]
                      ? "Please wait..."
                      : person.isFollowing
                        ? "Following"
                        : "Follow"}
                  </button>

                  <button
                    className="start-chat-btn"
                    onClick={() => navigate(`/chat/${person._id}`)}
                  >
                    <span>Message</span>
                    <span>↗</span>
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default Home;