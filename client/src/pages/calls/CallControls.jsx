function CallControls({
  isMuted,
  isCameraOff,
  onToggleMute,
  onToggleCamera,
  onEndCall
}) {
  return (
    <div className="video-call-controls">
      <button onClick={onToggleMute}>
        {isMuted ? "Unmute" : "Mute"}
      </button>

      <button onClick={onToggleCamera}>
        {isCameraOff ? "Camera On" : "Camera Off"}
      </button>

      <button
        className="end-call-button"
        onClick={onEndCall}
      >
        End Call
      </button>
    </div>
  );
}

export default CallControls;