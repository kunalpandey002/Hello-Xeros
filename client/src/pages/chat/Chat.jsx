
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiRequest } from "../../services/api";
import { connectSocket, getSocket } from "../../services/socket";
import { useAuth } from "../../context/AuthContext";
import VideoCall from "../../pages/calls/VideoCall";
import IncomingVideoCall from "../../pages/calls/IncomingVideoCall";
import "../../styles/Chat.css";

function Chat() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const currentUserId = String(user?.id || user?._id || "");

  const [person, setPerson] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [isTyping, setIsTyping] = useState(false);

  // Message request states
  const [requestState, setRequestState] = useState(null);
  const [requestActionLoading, setRequestActionLoading] = useState(false);

  // Call states
  const [incomingCall, setIncomingCall] = useState(null);
  const [activeCall, setActiveCall] = useState(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [callNotice, setCallNotice] = useState("");
  const [audioNeedsPermission, setAudioNeedsPermission] = useState(false);

  const bottomRef = useRef(null);
  const remoteAudioRef = useRef(null);

  const requestIdRef = useRef(0);
  const typingTimeoutRef = useRef(null);
  const typingActiveRef = useRef(false);
  const latestStatusRef = useRef({});

  const activeCallRef = useRef(null);
  const incomingCallRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pendingIceRef = useRef([]);
  const pendingLocalIceRef = useRef([]);
  const signalingReadyRef = useRef(false);

  const updateActiveCall = (call) => {
    activeCallRef.current = call;
    setActiveCall(call);
  };

  const updateIncomingCall = (call) => {
    incomingCallRef.current = call;
    setIncomingCall(call);
  };

  // Stop typing indicator.
  const stopTyping = useCallback(() => {
    const socket = getSocket();

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }

    if (typingActiveRef.current && socket?.connected) {
      socket.emit("typing:stop", { receiverId: userId });
    }

    typingActiveRef.current = false;
  }, [userId]);

  // Typing handler.
  const handleTextChange = (event) => {
    const value = event.target.value;
    setText(value);

    const socket = getSocket();

    if (!socket?.connected || !value.trim()) {
      stopTyping();
      return;
    }

    if (!typingActiveRef.current) {
      socket.emit("typing:start", { receiverId: userId });
      typingActiveRef.current = true;
    }

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(stopTyping, 1200);
  };

  // Load conversation and profile independently.
  const loadConversation = useCallback(async () => {
    const requestId = ++requestIdRef.current;

    try {
      setLoading(true);
      setError("");
      setRequestState(null);

      // Load profile first. A pending message request must not
      // prevent the user's profile from appearing.
      const userData = await apiRequest(`/users/${userId}`);

      if (requestId !== requestIdRef.current) return;

      if (!userData.user) {
        setPerson(null);
        setMessages([]);
        setError("This user could not be found.");
        return;
      }

      const latestStatus = latestStatusRef.current[String(userId)];

      setPerson({
        ...userData.user,
        ...(latestStatus || {})
      });

      // Load chat messages.
      try {
        const messageData = await apiRequest(`/messages/${userId}`);

        if (requestId !== requestIdRef.current) return;

        setMessages(messageData.messages || []);
        setRequestState(null);
      } catch (messageError) {
        if (requestId !== requestIdRef.current) return;

        setMessages([]);

        if (messageError.status === 403 && messageError.data?.blocked) {
          setRequestState({
            type: "blocked",
            message: messageError.message || "Messaging is unavailable."
          });
          return;
        }

        if (
          messageError.status === 403 &&
          messageError.data?.requestPending
        ) {
          try {
            const [incomingData, outgoingData] = await Promise.all([
              apiRequest("/messages/requests?type=incoming"),
              apiRequest("/messages/requests?type=outgoing")
            ]);

            if (requestId !== requestIdRef.current) return;

            const incomingRequest = (incomingData.requests || []).find(
              (request) =>
                String(request.sender?._id || request.sender) === String(userId)
            );

            const outgoingRequest = (outgoingData.requests || []).find(
              (request) =>
                String(request.receiver?._id || request.receiver) === String(userId)
            );

            if (incomingRequest) {
              setRequestState({
                type: "incoming",
                request: incomingRequest
              });
            } else if (outgoingRequest) {
              setRequestState({
                type: "outgoing",
                request: outgoingRequest
              });
            } else {
              setRequestState({
                type: "restricted",
                message: "This conversation is currently unavailable."
              });
            }
          } catch (requestError) {
            console.error("Request loading error:", requestError);

            if (requestId !== requestIdRef.current) return;

            setRequestState({
              type: "restricted",
              message: "Unable to load this message request."
            });
          }

          return;
        }

        setError(messageError.message || "Unable to load messages.");
      }
    } catch (err) {
      if (requestId !== requestIdRef.current) return;

      setPerson(null);
      setMessages([]);
      setError(err.message || "Unable to load this conversation.");
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [userId]);

  useEffect(() => {
    loadConversation();

    return () => {
      requestIdRef.current += 1;
    };
  }, [loadConversation]);

  // Cleanup media and peer connection.
  const cleanupMedia = useCallback(() => {
    if (peerConnectionRef.current) {
      peerConnectionRef.current.onicecandidate = null;
      peerConnectionRef.current.ontrack = null;
      peerConnectionRef.current.onconnectionstatechange = null;
      peerConnectionRef.current.oniceconnectionstatechange = null;

      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        track.stop();
      });

      localStreamRef.current = null;
    }

    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((track) => {
        track.stop();
      });

      remoteStreamRef.current = null;
    }

    if (remoteAudioRef.current) {
      remoteAudioRef.current.pause();
      remoteAudioRef.current.srcObject = null;
    }

    setLocalStream(null);
    setRemoteStream(null);
    setAudioNeedsPermission(false);

    pendingIceRef.current = [];
    pendingLocalIceRef.current = [];
    signalingReadyRef.current = false;

    setIsMuted(false);
    setIsCameraOff(false);
  }, []);

  // Finish active call and notify server.
  const finishCall = useCallback((notice = "") => {
    const socket = getSocket();
    const currentCall = activeCallRef.current;

    if (socket?.connected && currentCall?.callId) {
      socket.emit("call:end", {
        callId: currentCall.callId
      });
    }

    cleanupMedia();
    updateActiveCall(null);
    updateIncomingCall(null);
    setCallNotice(notice);
  }, [cleanupMedia]);

  // Send pending local ICE candidates.
  const flushLocalCandidates = useCallback(() => {
    const socket = getSocket();
    const call = activeCallRef.current;

    if (!socket?.connected || !call?.callId) return;

    signalingReadyRef.current = true;

    const candidates = [...pendingLocalIceRef.current];
    pendingLocalIceRef.current = [];

    candidates.forEach((candidate) => {
      socket.emit("call:ice-candidate", {
        callId: call.callId,
        candidate
      });
    });
  }, []);

  // Add pending remote ICE candidates.
  const flushRemoteCandidates = useCallback(async (peer) => {
    const candidates = [...pendingIceRef.current];
    pendingIceRef.current = [];

    for (const candidate of candidates) {
      try {
        await peer.addIceCandidate(
          new RTCIceCandidate(candidate)
        );
      } catch (err) {
        console.error("ICE candidate error:", err);
      }
    }
  }, []);

  // Create WebRTC connection.
  const createPeerConnection = useCallback(async (callId, callType) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        "Camera and microphone require HTTPS or localhost."
      );
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callType === "video"
    });

    localStreamRef.current = stream;
    setLocalStream(stream);

    const peer = new RTCPeerConnection({
      iceServers: [
        {
          urls: "stun:stun.l.google.com:19302"
        }
      ]
    });

    peerConnectionRef.current = peer;

    const incomingStream = new MediaStream();

    remoteStreamRef.current = incomingStream;
    setRemoteStream(incomingStream);

    stream.getTracks().forEach((track) => {
      peer.addTrack(track, stream);
    });

    // Receive remote audio/video tracks.
    peer.ontrack = (event) => {
      console.log("REMOTE TRACK RECEIVED:", {
        kind: event.track.kind,
        enabled: event.track.enabled,
        muted: event.track.muted,
        readyState: event.track.readyState,
        streams: event.streams?.length
      });

      const tracks = event.streams?.[0]?.getTracks() || [
        event.track
      ];

      tracks.forEach((track) => {
        if (
          track &&
          remoteStreamRef.current &&
          !remoteStreamRef.current.getTracks().some(
            (existing) => existing.id === track.id
          )
        ) {
          remoteStreamRef.current.addTrack(track);
        }
      });

      setRemoteStream(remoteStreamRef.current);
    };

    // Send ICE candidates.
    peer.onicecandidate = (event) => {
      if (!event.candidate) return;

      const candidate = event.candidate.toJSON();

      if (!signalingReadyRef.current) {
        pendingLocalIceRef.current.push(candidate);
        return;
      }

      const socket = getSocket();

      if (socket?.connected) {
        socket.emit("call:ice-candidate", {
          callId,
          candidate
        });
      }
    };

    // Monitor connection.
    peer.onconnectionstatechange = () => {
      console.log(
        "WebRTC connection state:",
        peer.connectionState
      );

      if (
        ["failed", "closed"].includes(peer.connectionState) &&
        activeCallRef.current?.callId === callId
      ) {
        finishCall(
          "Call connection lost. Please try again."
        );
      }
    };

    peer.oniceconnectionstatechange = () => {
      console.log("WEBRTC ICE DIAGNOSTICS:", {
        iceState: peer.iceConnectionState,
        connectionState: peer.connectionState,
        signalingState: peer.signalingState,
        localDescription: peer.localDescription?.type,
        remoteDescription: peer.remoteDescription?.type
      });
    };

    peer.onicecandidateerror = (event) => {
      console.error("ICE CANDIDATE ERROR:", {
        errorCode: event.errorCode,
        errorText: event.errorText,
        url: event.url
      });
    };

    return peer;
  }, [finishCall]);

  // Start audio/video call.
  const startCall = (callType) => {
    const socket = getSocket();

    if (!socket?.connected) {
      setError(
        "Connection lost. Please reconnect and try again."
      );
      return;
    }

    if (activeCallRef.current || incomingCallRef.current) {
      return;
    }

    setCallNotice("");
    setError("");

    socket.emit("call:invite", {
      receiverId: userId,
      callType
    }, (response) => {
      if (!response?.success) {
        setError(
          response?.message || "Unable to start call."
        );
        return;
      }

      updateActiveCall({
        callId: response.callId,
        role: "caller",
        callType,
        status: "ringing"
      });
    });
  };

  // Accept incoming call.
  const acceptIncomingCall = async () => {
    const socket = getSocket();
    const call = incomingCallRef.current;

    if (!socket?.connected || !call) return;

    try {
      setError("");
      setCallNotice("");

      await createPeerConnection(
        call.callId,
        call.callType
      );

      // Receiver state must be set before call:accept.
      updateActiveCall({
        callId: call.callId,
        role: "receiver",
        callType: call.callType,
        status: "connecting"
      });

      updateIncomingCall(null);

      socket.emit("call:accept", {
        callId: call.callId
      }, (response) => {
        if (!response?.success) {
          finishCall(
            response?.message || "Unable to accept call."
          );
        }
      });
    } catch (err) {
      cleanupMedia();

      setError(
        err.message ||
        "Camera or microphone permission was not granted."
      );

      socket.emit("call:reject", {
        callId: call.callId
      });

      updateIncomingCall(null);
    }
  };

  // Reject incoming call.
  const rejectIncomingCall = () => {
    const socket = getSocket();
    const call = incomingCallRef.current;

    if (call && socket?.connected) {
      socket.emit("call:reject", {
        callId: call.callId
      });
    }

    updateIncomingCall(null);
  };

  // End active call.
  const endCurrentCall = () => {
    finishCall("Call ended.");
  };

  // Mute/unmute microphone.
  const toggleMute = () => {
    const stream = localStreamRef.current;

    if (!stream) return;

    const nextMuted = !isMuted;

    stream.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });

    setIsMuted(nextMuted);
  };

  // Enable/disable camera.
  const toggleCamera = () => {
    const stream = localStreamRef.current;

    if (!stream) return;

    const nextCameraOff = !isCameraOff;

    stream.getVideoTracks().forEach((track) => {
      track.enabled = !nextCameraOff;
    });

    setIsCameraOff(nextCameraOff);
  };

  // Audio-only remote playback.
  useEffect(() => {
    if (activeCall?.callType !== "audio") return;

    const audio = remoteAudioRef.current;

    if (!audio) return;

    audio.srcObject = remoteStream || null;

    if (!remoteStream) {
      setAudioNeedsPermission(false);
      return;
    }

    audio.play()
      .then(() => {
        setAudioNeedsPermission(false);
      })
      .catch((err) => {
        console.warn(
          "Remote audio autoplay blocked:",
          err
        );

        setAudioNeedsPermission(true);
      });
  }, [remoteStream, activeCall?.callType]);

  // Enable remote audio after user interaction.
  const enableRemoteAudio = async () => {
    const audio = remoteAudioRef.current;

    if (!audio || !audio.srcObject) return;

    try {
      await audio.play();
      setAudioNeedsPermission(false);
    } catch (err) {
      console.error(
        "Unable to play remote audio:",
        err
      );

      setAudioNeedsPermission(true);
    }
  };

  // Socket event listeners.
  useEffect(() => {
    let socket;

    try {
      socket = getSocket() || connectSocket();
    } catch {
      setError(
        "Socket connection is unavailable. Please login again."
      );
      return;
    }

    const handleConnect = () => {
      setError("");
      socket.emit("presence:sync");
      loadConversation();
    };

    const handleConnectError = () => {
      setError(
        "Connection lost. Please check your internet connection."
      );
    };

    const handleNewMessage = (message) => {
      const senderId = String(
        message.sender?._id || message.sender || ""
      );

      const receiverId = String(
        message.receiver?._id || message.receiver || ""
      );

      const belongsToConversation =
        (senderId === userId && receiverId === currentUserId) ||
        (senderId === currentUserId && receiverId === userId);

      if (!belongsToConversation) return;

      // A normal message means the conversation is accepted.
      setRequestState(null);

      setMessages((previous) => {
        if (
          previous.some((item) => item._id === message._id)
        ) {
          return previous;
        }

        return [...previous, message];
      });
    };

    const handleUserStatus = (status) => {
      const targetId = String(status.userId);

      const updatedStatus = {
        isOnline: Boolean(status.isOnline),
        lastSeen: status.lastSeen
      };

      latestStatusRef.current[targetId] = updatedStatus;

      if (targetId !== String(userId)) return;

      setPerson((previous) =>
        previous
          ? { ...previous, ...updatedStatus }
          : previous
      );
    };

    const handleUserTyping = (data) => {
      if (String(data.userId) === String(userId)) {
        setIsTyping(Boolean(data.isTyping));
      }
    };

    // Incoming call.
    const handleIncomingCall = (data) => {
      if (String(data.callerId) !== String(userId)) {
        return;
      }

      if (
        activeCallRef.current ||
        incomingCallRef.current
      ) {
        socket.emit("call:reject", {
          callId: data.callId
        });

        return;
      }

      updateIncomingCall(data);
      setCallNotice("");
    };

    // Caller receives acceptance.
    const handleCallAccepted = async (data) => {
      const call = activeCallRef.current;

      if (
        !call ||
        call.callId !== data.callId ||
        call.role !== "caller"
      ) {
        return;
      }

      try {
        updateActiveCall({
          ...call,
          status: "connecting"
        });

        const peer = await createPeerConnection(
          call.callId,
          call.callType
        );

        const offer = await peer.createOffer();

        await peer.setLocalDescription(offer);

        socket.emit("call:offer", {
          callId: call.callId,
          offer: peer.localDescription
        }, (response) => {
          if (!response?.success) {
            endCurrentCall();

            setError(
              response?.message ||
              "Could not establish the call."
            );

            return;
          }

          flushLocalCandidates();
        });
      } catch (err) {
        finishCall(
          "Could not access the camera or microphone."
        );

        setError(
          err.message || "Unable to start the call."
        );
      }
    };

    // Receiver handles offer.
    const handleCallOffer = async (data) => {
      const call = activeCallRef.current;
      const peer = peerConnectionRef.current;

      if (
        !call ||
        call.callId !== data.callId ||
        call.role !== "receiver" ||
        !peer
      ) {
        return;
      }

      try {
        await peer.setRemoteDescription(
          new RTCSessionDescription(data.offer)
        );

        await flushRemoteCandidates(peer);

        const answer = await peer.createAnswer();

        await peer.setLocalDescription(answer);

        socket.emit("call:answer", {
          callId: call.callId,
          answer: peer.localDescription
        }, (response) => {
          if (!response?.success) {
            endCurrentCall();

            setError(
              response?.message ||
              "Could not answer the call."
            );

            return;
          }

          flushLocalCandidates();

          updateActiveCall({
            ...activeCallRef.current,
            status: "connected"
          });
        });
      } catch (err) {
        console.error("Call offer error:", err);

        endCurrentCall();

        setError(
          "Unable to establish the connection."
        );
      }
    };

    // Caller handles answer.
    const handleCallAnswer = async (data) => {
      const call = activeCallRef.current;
      const peer = peerConnectionRef.current;

      if (
        !call ||
        call.callId !== data.callId ||
        !peer
      ) {
        return;
      }

      try {
        await peer.setRemoteDescription(
          new RTCSessionDescription(data.answer)
        );

        await flushRemoteCandidates(peer);

        updateActiveCall({
          ...activeCallRef.current,
          status: "connected"
        });
      } catch (err) {
        console.error("Call answer error:", err);

        endCurrentCall();

        setError(
          "Unable to complete the connection."
        );
      }
    };

    // Receive ICE candidates.
    const handleIceCandidate = async (data) => {
      const call = activeCallRef.current;
      const peer = peerConnectionRef.current;

      if (
        !call ||
        call.callId !== data.callId ||
        !data.candidate
      ) {
        return;
      }

      if (!peer?.remoteDescription) {
        pendingIceRef.current.push(data.candidate);
        return;
      }

      try {
        await peer.addIceCandidate(
          new RTCIceCandidate(data.candidate)
        );
      } catch (err) {
        console.error("Remote ICE error:", err);
      }
    };

    // Call ended by remote user.
    const handleCallEnded = (data) => {
      const call = activeCallRef.current;

      if (call && call.callId === data.callId) {
        // Server has already ended this call.
        // Clear local state without sending another end event.
        cleanupMedia();
        updateActiveCall(null);
        updateIncomingCall(null);

        setCallNotice(
          data.reason === "rejected"
            ? "Call was rejected."
            : data.reason === "disconnected"
              ? "The other user disconnected."
              : "Call ended."
        );
      }

      if (
        incomingCallRef.current?.callId === data.callId
      ) {
        updateIncomingCall(null);
      }
    };

    socket.on("connect", handleConnect);
    socket.on("connect_error", handleConnectError);
    socket.on("message:new", handleNewMessage);
    socket.on("user:status", handleUserStatus);
    socket.on("user:typing", handleUserTyping);

    socket.on("call:incoming", handleIncomingCall);
    socket.on("call:accepted", handleCallAccepted);
    socket.on("call:offer", handleCallOffer);
    socket.on("call:answer", handleCallAnswer);
    socket.on("call:ice-candidate", handleIceCandidate);
    socket.on("call:ended", handleCallEnded);

    if (socket.connected) {
      socket.emit("presence:sync");
    }

    return () => {
      socket.off("connect", handleConnect);
      socket.off("connect_error", handleConnectError);
      socket.off("message:new", handleNewMessage);
      socket.off("user:status", handleUserStatus);
      socket.off("user:typing", handleUserTyping);

      socket.off("call:incoming", handleIncomingCall);
      socket.off("call:accepted", handleCallAccepted);
      socket.off("call:offer", handleCallOffer);
      socket.off("call:answer", handleCallAnswer);
      socket.off("call:ice-candidate", handleIceCandidate);
      socket.off("call:ended", handleCallEnded);
    };
  }, [
    userId,
    currentUserId,
    createPeerConnection,
    flushLocalCandidates,
    flushRemoteCandidates,
    finishCall,
    cleanupMedia,
    loadConversation
  ]);

  // Component cleanup.
  useEffect(() => {
    return () => {
      stopTyping();
      cleanupMedia();
    };
  }, [stopTyping, cleanupMedia]);

  // Scroll to latest message.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end"
    });
  }, [messages, isTyping]);

  // Accept message request.
  const acceptRequest = async () => {
    const requestId = requestState?.request?._id;

    if (!requestId || requestActionLoading) return;

    try {
      setRequestActionLoading(true);
      setError("");

      await apiRequest(
        `/messages/requests/${requestId}/accept`,
        { method: "PATCH" }
      );

      setRequestState(null);

      // Load the newly accepted conversation.
      await loadConversation();
    } catch (err) {
      setError(err.message || "Unable to accept request.");
    } finally {
      setRequestActionLoading(false);
    }
  };

  // Decline message request.
  const declineRequest = async () => {
    const requestId = requestState?.request?._id;

    if (!requestId || requestActionLoading) return;

    try {
      setRequestActionLoading(true);
      setError("");

      await apiRequest(
        `/messages/requests/${requestId}/decline`,
        { method: "PATCH" }
      );

      setMessages([]);

      setRequestState({
        type: "declined",
        message: "You declined this message request."
      });
    } catch (err) {
      setError(err.message || "Unable to decline request.");
    } finally {
      setRequestActionLoading(false);
    }
  };

  // Block chat user.
  const blockChatUser = async () => {
    if (requestActionLoading) return;

    const confirmed = window.confirm(
      `Are you sure you want to block ${person?.name || "this user"}?`
    );

    if (!confirmed) return;

    try {
      setRequestActionLoading(true);
      setError("");

      await apiRequest(`/messages/block/${userId}`, {
        method: "POST"
      });

      setMessages([]);

      setRequestState({
        type: "blocked",
        message: "You blocked this user."
      });
    } catch (err) {
      setError(err.message || "Unable to block this user.");
    } finally {
      setRequestActionLoading(false);
    }
  };

  // Send message.
  const sendMessage = (event) => {
    event.preventDefault();

    const messageText = text.trim();

    if (!messageText || sending) return;

    const socket = getSocket();

    if (!socket?.connected) {
      setError(
        "Connection lost. Please refresh and try again."
      );

      return;
    }

    stopTyping();
    setSending(true);
    setError("");

    socket.emit("message:send", {
      receiverId: userId,
      text: messageText
    }, (response) => {
      setSending(false);

      if (!response?.success) {
        setError(
          response?.message || "Message could not be sent."
        );
        return;
      }

      if (response.requestPending) {
        setRequestState({
          type: "outgoing",
          request: response.request || null
        });

        setMessages([]);
        setText("");
        return;
      }

      const newMessage = response.message;

      if (!newMessage?._id) {
        setError("Message confirmation was incomplete.");
        return;
      }

      setText("");
      setRequestState(null);

      setMessages((previous) => {
        if (
          previous.some((item) => item._id === newMessage._id)
        ) {
          return previous;
        }

        return [...previous, newMessage];
      });
    });
  };

  const getInitial = (name) =>
    name?.charAt(0)?.toUpperCase() || "U";

  const formatTime = (date) => {
    if (!date) return "";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return "";

    return parsedDate.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    });
  };

  const formatLastSeen = (date) => {
    if (!date) return "Last seen unavailable";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "Last seen unavailable";
    }

    return `Last seen ${parsedDate.toLocaleString([], {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit"
    })}`;
  };

  return (
    <div className="chat-page">
      <header className="chat-header">
        <button
          className="back-button"
          onClick={() => navigate("/")}
          aria-label="Go back"
        >
          ←
        </button>

        <div className="chat-brand">
          HELLO XERO'S<span>.</span>
        </div>

        <button
          className="chat-home-button"
          onClick={() => navigate("/")}
        >
          Home
        </button>
      </header>

      <main className="chat-container">
        {loading ? (
          <div className="chat-state">
            Loading conversation...
          </div>
        ) : error && !person ? (
          <div className="chat-state chat-error">
            <p>{error}</p>

            <button onClick={() => navigate("/")}>
              Back to people
            </button>
          </div>
        ) : person ? (
          <>
            <section className="conversation-header">
              <div className="conversation-avatar">
                {person.avatar ? (
                  <img
                    src={person.avatar}
                    alt={person.name}
                  />
                ) : (
                  getInitial(person.name)
                )}
              </div>

              <div className="conversation-user">
                <h2>{person.name}</h2>
                <p>@{person.username}</p>

                <small className="conversation-live-status">
                  {isTyping
                    ? "typing..."
                    : person.isOnline
                      ? "Online"
                      : formatLastSeen(person.lastSeen)}
                </small>
              </div>

              <div className="conversation-status">
                <i className={person.isOnline ? "online" : ""}></i>
                {person.isOnline ? "Online" : "Offline"}
              </div>

              <button
                className="call-action-button"
                onClick={() => startCall("audio")}
                disabled={
                  !person.isOnline ||
                  Boolean(activeCall) ||
                  Boolean(incomingCall)
                }
                title="Start voice call"
                aria-label="Start voice call"
              >
                ☎
              </button>

              <button
                className="call-action-button video-call-action"
                onClick={() => startCall("video")}
                disabled={
                  !person.isOnline ||
                  Boolean(activeCall) ||
                  Boolean(incomingCall)
                }
                title="Start video call"
                aria-label="Start video call"
              >
                ▣
              </button>
            </section>

            <section className="messages-area">
              {requestState?.type === "incoming" ? (
                <div className="chat-empty message-request-panel">
                  <div className="chat-empty-icon">✉</div>

                  <h3>New Message Request</h3>

                  <p>
                    {person.name} wants to start a conversation with you.
                  </p>

                  <p className="request-first-message">
                    {requestState.request?.firstMessage}
                  </p>

                  <div className="message-request-actions">
                    <button
                      type="button"
                      onClick={acceptRequest}
                      disabled={requestActionLoading}
                    >
                      {requestActionLoading ? "Please wait..." : "Accept"}
                    </button>

                    <button
                      type="button"
                      onClick={declineRequest}
                      disabled={requestActionLoading}
                    >
                      Decline
                    </button>

                    <button
                      type="button"
                      onClick={blockChatUser}
                      disabled={requestActionLoading}
                    >
                      Block
                    </button>
                  </div>
                </div>
              ) : requestState?.type === "outgoing" ? (
                <div className="chat-empty message-request-panel">
                  <div className="chat-empty-icon">✉</div>

                  <h3>Message Request Sent</h3>

                  <p>
                    Your request is waiting for {person.name} to accept.
                  </p>

                  <span className="request-pending-label">
                    Pending
                  </span>

                  <button
                    type="button"
                    onClick={blockChatUser}
                    disabled={requestActionLoading}
                  >
                    {requestActionLoading ? "Please wait..." : "Block User"}
                  </button>
                </div>
              ) : requestState?.type === "blocked" ||
                requestState?.type === "declined" ||
                requestState?.type === "restricted" ? (
                <div className="chat-empty message-request-panel">
                  <h3>
                    {requestState.type === "blocked"
                      ? "Chat Unavailable"
                      : requestState.type === "declined"
                        ? "Request Declined"
                        : "Chat Restricted"}
                  </h3>

                  <p>{requestState.message}</p>
                </div>
              ) : messages.length === 0 ? (
                <div className="chat-empty">
                  <div className="chat-empty-icon">✦</div>

                  <h3>Start a conversation</h3>

                  <p>
                    Send your first message to {person.name}.
                  </p>
                </div>
              ) : (
                messages.map((message) => {
                  const senderId = String(
                    message.sender?._id ||
                    message.sender ||
                    ""
                  );

                  const isMine = senderId === currentUserId;

                  return (
                    <div
                      className={`message-row ${
                        isMine ? "mine" : "theirs"
                      }`}
                      key={message._id}
                    >
                      <div className="message-bubble">
                        <p>{message.text}</p>
                        <span>
                          {formatTime(message.createdAt)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}

              {!requestState && isTyping && (
                <div className="typing-indicator">
                  <span></span>
                  <span></span>
                  <span></span>

                  <small>
                    {person.name} is typing...
                  </small>
                </div>
              )}

              <div ref={bottomRef} />
            </section>

            {error && (
              <div className="chat-inline-error">
                {error}
              </div>
            )}

            {callNotice && (
              <div className="call-notice">
                {callNotice}
              </div>
            )}

            {!requestState && (
              <form
                className="message-form"
                onSubmit={sendMessage}
              >
                <input
                  type="text"
                  placeholder="Write a message..."
                  value={text}
                  onChange={handleTextChange}
                  maxLength={5000}
                  autoComplete="off"
                />

                <button
                  type="submit"
                  disabled={!text.trim() || sending}
                >
                  {sending ? "..." : "Send"}
                  <span>➤</span>
                </button>
              </form>
            )}
          </>
        ) : null}
      </main>

      {incomingCall &&
        incomingCall.callType === "video" && (
          <IncomingVideoCall
            callerName={person?.name}
            callType="video"
            onAccept={acceptIncomingCall}
            onReject={rejectIncomingCall}
          />
        )}

      {incomingCall &&
        incomingCall.callType === "audio" && (
          <div className="call-overlay">
            <div className="call-card">
              <div className="call-avatar">
                {getInitial(person?.name)}
              </div>

              <p className="call-eyebrow">
                INCOMING VOICE CALL
              </p>

              <h2>
                {person?.name || "Hello Xero's user"}
              </h2>

              <p className="call-subtitle">
                is calling you...
              </p>

              <div className="call-actions">
                <button
                  className="call-reject-button"
                  onClick={rejectIncomingCall}
                >
                  Reject
                </button>

                <button
                  className="call-accept-button"
                  onClick={acceptIncomingCall}
                >
                  Accept
                </button>
              </div>
            </div>
          </div>
        )}

      {activeCall?.callType === "video" && (
        <VideoCall
          localStream={localStream}
          remoteStream={remoteStream}
          onEndCall={endCurrentCall}
          onToggleMute={toggleMute}
          onToggleCamera={toggleCamera}
          isMuted={isMuted}
          isCameraOff={isCameraOff}
        />
      )}

      {activeCall?.callType === "audio" && (
        <div className="call-overlay">
          <div className="call-card">
            <div className="call-avatar call-avatar-active">
              {getInitial(person?.name)}
            </div>

            <p className="call-eyebrow">
              {activeCall.role === "caller"
                ? "OUTGOING VOICE CALL"
                : "VOICE CALL"}
            </p>

            <h2>{person?.name}</h2>

            <p className="call-subtitle">
              {activeCall.status === "ringing"
                ? "Calling..."
                : activeCall.status === "connecting"
                  ? "Connecting..."
                  : "Connected"}
            </p>

            <audio
              ref={remoteAudioRef}
              autoPlay
              playsInline
              style={{ display: "none" }}
            />

            {audioNeedsPermission && (
              <button
                type="button"
                className="enable-audio-button"
                onClick={enableRemoteAudio}
              >
                Tap to Enable Audio
              </button>
            )}

            <div className="call-controls">
              <button
                className={`call-mute-button ${
                  isMuted ? "muted" : ""
                }`}
                onClick={toggleMute}
                disabled={!localStream}
              >
                {isMuted ? "Unmute" : "Mute"}
              </button>

              <button
                className="call-reject-button"
                onClick={endCurrentCall}
              >
                End call
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Chat;
