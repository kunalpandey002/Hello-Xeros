
import { useCallback, useEffect, useRef, useState } from "react";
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
  const [audioNeedsPermission, setAudioNeedsPermission] = useState(false);

  const playRemoteMedia = useCallback(async () => {
    const video = remoteVideoRef.current;

    if (!video || !remoteStream) return;

    try {
      video.srcObject = remoteStream;
      await video.play();
      setAudioNeedsPermission(false);
    } catch (error) {
      console.warn("Remote media autoplay was blocked:", error);
      setAudioNeedsPermission(true);
    }
  }, [remoteStream]);

  useEffect(() => {
    const localVideo = localVideoRef.current;

    if (localVideo) {
      localVideo.srcObject = localStream || null;

      if (localStream) {
        localVideo.play().catch((error) => {
          console.warn("Local video playback failed:", error);
        });
      }
    }

    const remoteVideo = remoteVideoRef.current;

    if (remoteVideo) {
      remoteVideo.srcObject = remoteStream || null;

      if (remoteStream) {
        playRemoteMedia();
      } else {
        setAudioNeedsPermission(false);
      }
    }

    return () => {
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }

      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = null;
      }
    };
  }, [localStream, remoteStream, playRemoteMedia]);

  const enableRemoteAudio = async () => {
    await playRemoteMedia();
  };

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

      {audioNeedsPermission && remoteStream && (
        <button
          type="button"
          className="enable-audio-button"
          onClick={enableRemoteAudio}
        >
          Tap to Enable Audio
        </button>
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
        <button type="button" onClick={onToggleMute}>
          {isMuted ? "Unmute" : "Mute"}
        </button>

        <button type="button" onClick={onToggleCamera}>
          {isCameraOff ? "Camera On" : "Camera Off"}
        </button>

        <button
          type="button"
          className="end-call-button"
          onClick={onEndCall}
        >
          End Call
        </button>
      </div>
    </div>
  );
}

export default VideoCall;
