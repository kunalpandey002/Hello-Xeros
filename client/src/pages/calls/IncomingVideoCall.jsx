import "../../styles/VideoCall.css";

function IncomingVideoCall({
  callerName,
  callType = "video",
  onAccept,
  onReject
}) {
  return (
    <div className="incoming-call-overlay">
      <div className="incoming-call-card">
        <div className="incoming-call-avatar">
          {callerName?.charAt(0)?.toUpperCase() || "X"}
        </div>

        <p className="incoming-call-label">
          INCOMING {callType.toUpperCase()} CALL
        </p>

        <h2>{callerName || "Unknown User"}</h2>

        <p className="incoming-call-subtitle">
          is calling you...
        </p>

        <div className="incoming-call-actions">
          <button
            className="incoming-accept-button"
            onClick={onAccept}
          >
            Accept
          </button>

          <button
            className="incoming-reject-button"
            onClick={onReject}
          >
            Reject
          </button>
        </div>
      </div>
    </div>
  );
}

export default IncomingVideoCall;