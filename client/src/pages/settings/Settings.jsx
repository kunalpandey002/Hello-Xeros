
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import "../../styles/Settings.css";

function Settings() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const {
    themePreference,
    activeTheme,
    saving,
    changeTheme
  } = useTheme();

  const themes = [
    {
      id: "light",
      name: "Light",
      description: "Clean, bright and minimal appearance.",
      icon: "☀"
    },
    {
      id: "dark",
      name: "Dark",
      description: "A premium dark experience with purple accents.",
      icon: "☾"
    },
    {
      id: "system",
      name: "System Default",
      description: "Automatically follows your device appearance.",
      icon: "◐"
    }
  ];

  const handleThemeChange = async (theme) => {
    try {
      await changeTheme(theme);
    } catch (error) {
      alert(error.message || "Unable to save theme preference.");
    }
  };

  return (
    <div className="settings-page">
      <header className="settings-header">
        <button
          className="settings-back-btn"
          onClick={() => navigate("/")}
        >
          ← Back
        </button>

        <div className="settings-brand">
          HELLO XERO'S<span>.</span>
        </div>

        <div className="settings-user">
          {user?.name || "User"}
        </div>
      </header>

      <main className="settings-container">
        <div className="settings-title">
          <p className="settings-eyebrow">PERSONALIZE YOUR EXPERIENCE</p>
          <h1>Settings</h1>
          <p>Make Hello Xero's feel like yours.</p>
        </div>

        <section className="settings-section">
          <div className="settings-section-heading">
            <div className="settings-section-icon">◐</div>

            <div>
              <h2>Appearance</h2>
              <p>Choose how Hello Xero's looks on your device.</p>
            </div>
          </div>

          <div className="theme-options">
            {themes.map((theme) => (
              <button
                key={theme.id}
                className={`theme-option ${
                  themePreference === theme.id ? "selected" : ""
                }`}
                onClick={() => handleThemeChange(theme.id)}
                disabled={saving}
              >
                <div className={`theme-preview ${theme.id}`}>
                  <div className="preview-sidebar"></div>
                  <div className="preview-content">
                    <div className="preview-line"></div>
                    <div className="preview-card"></div>
                    <div className="preview-card small"></div>
                  </div>
                </div>

                <div className="theme-option-details">
                  <div className="theme-option-name">
                    <span className="theme-icon">{theme.icon}</span>
                    <strong>{theme.name}</strong>
                  </div>

                  <p>{theme.description}</p>
                </div>

                <div className="theme-radio">
                  {themePreference === theme.id ? "✓" : ""}
                </div>
              </button>
            ))}
          </div>

          <div className="theme-status">
            <span>
              Current appearance: <strong>{activeTheme}</strong>
            </span>

            {saving && <span>Saving...</span>}
          </div>
        </section>

        <section className="settings-section account-settings">
          <div className="settings-section-heading">
            <div className="settings-section-icon">♙</div>

            <div>
              <h2>Account</h2>
              <p>Your Hello Xero's account information.</p>
            </div>
          </div>

          <div className="settings-account-row">
            <span>Name</span>
            <strong>{user?.name || "Not available"}</strong>
          </div>

          <div className="settings-account-row">
            <span>Username</span>
            <strong>@{user?.username || "user"}</strong>
          </div>

          <div className="settings-account-row">
            <span>Email</span>
            <strong>{user?.email || "Not available"}</strong>
          </div>
        </section>

        <p className="settings-footer">
          HELLO XERO'S · CONNECT. CHAT. CALL.
        </p>
      </main>
    </div>
  );
}

export default Settings;
