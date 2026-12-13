import { useEffect, useRef } from "react";
import "../../styles/VideoCall.css";

function VideoCall({
  localStream,
  remoteStream,
  onEndCall,
  onToggleMute,
  onToggleCamera,
  isMuted,
  isCameraOff
}) {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream || null;
    }

    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream || null;
    }
  }, [localStream, remoteStream]);

  return (
    <div className="video-call-screen">
      <video
        ref={remoteVideoRef}
        className="remote-video"
        autoPlay
        playsInline
      />

      {!remoteStream && (
        <div className="video-waiting">
          <h2>Waiting for participant...</h2>
          <p>Connecting your video call</p>
        </div>
      )}

      <video
        ref={localVideoRef}
        className="local-video"
        autoPlay
        muted
        playsInline
      />

      <div className="video-call-header">
        <span>HELLO XERO'S VIDEO CALL</span>
      </div>

      <div className="video-call-controls">
        <button onClick={onToggleMute}>
          {isMuted ? "Unmute" : "Mute"}
        </button>

        <button onClick={onToggleCamera}>
          {isCameraOff ? "Camera On" : "Camera Off"}
        </button>

        <button className="end-call-button" onClick={onEndCall}>
          End Call
        </button>
      </div>
    </div>
  );
}

export default VideoCall;