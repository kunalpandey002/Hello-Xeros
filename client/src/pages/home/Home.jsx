
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { apiRequest } from "../../services/api";
import { connectSocket, getSocket } from "../../services/socket";
import "../../styles/Home.css";

function Home() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const requestIdRef = useRef(0);
  const latestStatusRef = useRef({});

  // Load users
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

      // Apply latest socket status over API status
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

  // Search debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      loadUsers(search);
    }, 300);

    return () => clearTimeout(timer);
  }, [search, loadUsers]);

  // Live socket presence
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

    // Request current online users
    if (socket.connected) {
      socket.emit("presence:sync");
    }

    return () => {
      socket.off("connect", handleConnect);
      socket.off("connect_error", handleConnectError);
      socket.off("user:status", handleUserStatus);
    };
  }, []);

  // Logout
  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  // Initial
  const getInitial = (name) => {
    return name?.charAt(0)?.toUpperCase() || "U";
  };

  return (
    <div className="home-page">
      <header className="home-header">
        <div className="home-logo">
          HELLO XERO'S<span>.</span>
        </div>

        <div className="home-header-right">
          <div className="home-user-info">
            <div className="home-avatar">
              {getInitial(user?.name)}
            </div>
            <span>{user?.name}</span>
          </div>

          <button className="logout-btn" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      <main className="home-dashboard">
        <section className="home-welcome">
          <div>
            <p className="home-tag">YOUR SOCIAL WORLD</p>
            <h1>Welcome, {user?.name || "User"}.</h1>
            <p className="home-subtitle">
              Find your people. Start a conversation.
            </p>
          </div>

          <div className="welcome-decoration">HX</div>
        </section>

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
              onChange={(e) => setSearch(e.target.value)}
            />

            {search && (
              <button onClick={() => setSearch("")}>
                ×
              </button>
            )}
          </div>

          {loading ? (
            <div className="people-message">
              Loading people...
            </div>
          ) : error ? (
            <div className="people-message error">
              {error}
            </div>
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
                <article
                  className="person-card"
                  key={person._id}
                >
                  <div className="person-card-top">
                    <div className="person-avatar">
                      {person.avatar ? (
                        <img
                          src={person.avatar}
                          alt={person.name}
                        />
                      ) : (
                        getInitial(person.name)
                      )}
                    </div>

                    <span className="person-status">
                      <i
                        className={person.isOnline ? "online" : ""}
                      ></i>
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
