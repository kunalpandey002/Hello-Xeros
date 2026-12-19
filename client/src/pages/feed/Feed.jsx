
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import "../../styles/Feed.css";

function Feed() {
  const [postText, setPostText] = useState("");
  const [mediaFiles, setMediaFiles] = useState([]);
  const [posts, setPosts] = useState([]);
  const [likedPosts, setLikedPosts] = useState([]);
  const [mediaError, setMediaError] = useState("");

  const imageInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const allObjectUrls = useRef([]);

  const userName = "You";

  useEffect(() => {
    return () => {
      allObjectUrls.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const handleMediaSelect = (event, mediaType) => {
    const selectedFiles = Array.from(event.target.files || []);

    if (!selectedFiles.length) return;

    setMediaError("");

    const validFiles = selectedFiles.filter((file) => {
      if (mediaType === "image") return file.type.startsWith("image/");
      if (mediaType === "video") return file.type.startsWith("video/");
      return false;
    });

    if (validFiles.length !== selectedFiles.length) {
      setMediaError("Please select valid image or video files.");
    }

    const remainingSlots = 8 - mediaFiles.length;
    const filesToAdd = validFiles.slice(0, remainingSlots);

    if (validFiles.length > remainingSlots) {
      setMediaError("You can add a maximum of 8 media files per post.");
    }

    const newMedia = filesToAdd.map((file) => {
      const url = URL.createObjectURL(file);
      allObjectUrls.current.push(url);

      return {
        id: `${Date.now()}-${Math.random()}`,
        file,
        url,
        type: mediaType,
        name: file.name
      };
    });

    setMediaFiles((previous) => [...previous, ...newMedia]);

    event.target.value = "";
  };

  const removeMedia = (mediaId) => {
    setMediaFiles((previous) => {
      const selected = previous.find((item) => item.id === mediaId);

      if (selected) {
        URL.revokeObjectURL(selected.url);
        allObjectUrls.current = allObjectUrls.current.filter(
          (url) => url !== selected.url
        );
      }

      return previous.filter((item) => item.id !== mediaId);
    });
  };

  const createPost = (event) => {
    event.preventDefault();

    if (!postText.trim() && mediaFiles.length === 0) {
      setMediaError("Write something or add a photo/video first.");
      return;
    }

    const newPost = {
      id: Date.now(),
      author: userName,
      content: postText.trim(),
      media: [...mediaFiles],
      date: "Just now",
      likes: 0,
      comments: 0
    };

    setPosts((previous) => [newPost, ...previous]);
    setPostText("");
    setMediaFiles([]);
    setMediaError("");
  };

  const toggleLike = (postId) => {
    setLikedPosts((previous) =>
      previous.includes(postId)
        ? previous.filter((id) => id !== postId)
        : [...previous, postId]
    );
  };

  return (
    <div className="feed-page">
      <aside className="feed-sidebar">
        <Link to="/" className="feed-logo">
          HELLO <span>XERO'S</span>
        </Link>

        <nav className="feed-navigation">
          <Link to="/" className="feed-nav-item">
            <span>⌂</span> Home
          </Link>

          <Link to="/feed" className="feed-nav-item active">
            <span>◉</span> Feed
          </Link>

          <Link to="/settings" className="feed-nav-item">
            <span>⚙</span> Settings
          </Link>
        </nav>

        <div className="feed-sidebar-bottom">
          <div className="feed-sidebar-profile">
            <div className="feed-avatar">Y</div>
            <div>
              <strong>Your Profile</strong>
              <small>Welcome back</small>
            </div>
          </div>
        </div>
      </aside>

      <main className="feed-main">
        <header className="feed-header">
          <div>
            <h1>Social Feed</h1>
            <p>Discover what's happening around you.</p>
          </div>

          <Link to="/" className="feed-home-link">
            Back to Home
          </Link>
        </header>

        <div className="feed-content">
          <section className="create-post-card">
            <div className="create-post-heading">
              <div className="feed-avatar">Y</div>

              <div>
                <h3>Create a post</h3>
                <p>Share photos, videos and moments.</p>
              </div>
            </div>

            <form onSubmit={createPost}>
              <textarea
                value={postText}
                onChange={(event) => setPostText(event.target.value)}
                placeholder="What's on your mind?"
                rows={3}
              />

              {mediaFiles.length > 0 && (
                <div className="feed-media-preview">
                  {mediaFiles.map((media) => (
                    <div className="feed-preview-item" key={media.id}>
                      {media.type === "image" ? (
                        <img src={media.url} alt={media.name} />
                      ) : (
                        <video src={media.url} controls />
                      )}

                      <button
                        type="button"
                        className="feed-remove-media"
                        onClick={() => removeMedia(media.id)}
                        aria-label="Remove media"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {mediaError && (
                <p className="feed-media-error">{mediaError}</p>
              )}

              <div className="feed-media-toolbar">
                <button
                  type="button"
                  className="feed-media-button photo-button"
                  onClick={() => imageInputRef.current?.click()}
                  disabled={mediaFiles.length >= 8}
                >
                  <span>▧</span> Photo
                </button>

                <button
                  type="button"
                  className="feed-media-button video-button"
                  onClick={() => videoInputRef.current?.click()}
                  disabled={mediaFiles.length >= 8}
                >
                  <span>▶</span> Video
                </button>

                <span className="feed-media-count">
                  {mediaFiles.length}/8 media
                </span>
              </div>

              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(event) => handleMediaSelect(event, "image")}
              />

              <input
                ref={videoInputRef}
                type="file"
                accept="video/*"
                multiple
                hidden
                onChange={(event) => handleMediaSelect(event, "video")}
              />

              <div className="create-post-footer">
                <span>Connect. Chat. Call.</span>

                <button
                  type="submit"
                  disabled={!postText.trim() && mediaFiles.length === 0}
                >
                  Publish Post
                </button>
              </div>
            </form>
          </section>

          <section className="feed-post-list">
            <div className="feed-section-heading">
              <h2>Recent Posts</h2>
              <span>{posts.length} posts</span>
            </div>

            {posts.length === 0 ? (
              <div className="feed-empty">
                <div className="feed-empty-icon">✦</div>
                <h3>Your feed starts here</h3>
                <p>
                  Share your first photo, video or text post
                  and start connecting with your community.
                </p>
              </div>
            ) : (
              posts.map((post) => {
                const isLiked = likedPosts.includes(post.id);

                return (
                  <article className="feed-post-card" key={post.id}>
                    <div className="feed-post-author">
                      <div className="feed-avatar">
                        {post.author.charAt(0)}
                      </div>

                      <div>
                        <strong>{post.author}</strong>
                        <small>{post.date}</small>
                      </div>
                    </div>

                    {post.content && (
                      <p className="feed-post-content">{post.content}</p>
                    )}

                    {post.media?.length > 0 && (
                      <div className="feed-post-media">
                        {post.media.map((media) => (
                          <div
                            className="feed-post-media-item"
                            key={media.id}
                          >
                            {media.type === "image" ? (
                              <img
                                src={media.url}
                                alt={media.name}
                                loading="lazy"
                              />
                            ) : (
                              <video
                                src={media.url}
                                controls
                                preload="metadata"
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="feed-post-stats">
                      <span>
                        {post.likes + (isLiked ? 1 : 0)} Likes
                      </span>
                      <span>{post.comments} Comments</span>
                    </div>

                    <div className="feed-post-actions">
                      <button
                        type="button"
                        className={isLiked ? "liked" : ""}
                        onClick={() => toggleLike(post.id)}
                      >
                        {isLiked ? "♥ Liked" : "♡ Like"}
                      </button>

                      <button type="button" disabled>
                        ◯ Comment
                      </button>

                      <button type="button" disabled>
                        ↗ Share
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

export default Feed;
