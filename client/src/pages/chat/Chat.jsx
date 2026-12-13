
// import { useCallback, useEffect, useRef, useState } from "react";
// import { useNavigate, useParams } from "react-router-dom";
// import { apiRequest } from "../../services/api";
// import { connectSocket, getSocket } from "../../services/socket";
// import { useAuth } from "../../context/AuthContext";
// import "../../styles/Chat.css";

// function Chat() {
//   const { userId } = useParams();
//   const navigate = useNavigate();
//   const { user } = useAuth();

//   const currentUserId = String(user?.id || user?._id || "");

//   const [person, setPerson] = useState(null);
//   const [messages, setMessages] = useState([]);
//   const [text, setText] = useState("");
//   const [loading, setLoading] = useState(true);
//   const [sending, setSending] = useState(false);
//   const [error, setError] = useState("");
//   const [isTyping, setIsTyping] = useState(false);

//   const [incomingCall, setIncomingCall] = useState(null);
//   const [activeCall, setActiveCall] = useState(null);
//   const [isMuted, setIsMuted] = useState(false);
//   const [callNotice, setCallNotice] = useState("");

//   const bottomRef = useRef(null);
//   const requestIdRef = useRef(0);
//   const typingTimeoutRef = useRef(null);
//   const typingActiveRef = useRef(false);
//   const latestStatusRef = useRef({});

//   const activeCallRef = useRef(null);
//   const peerConnectionRef = useRef(null);
//   const localStreamRef = useRef(null);
//   const remoteStreamRef = useRef(null);
//   const remoteAudioRef = useRef(null);
//   const pendingIceRef = useRef([]);
//   const pendingLocalIceRef = useRef([]);
//   const signalingReadyRef = useRef(false);

//   const updateActiveCall = (call) => {
//     activeCallRef.current = call;
//     setActiveCall(call);
//   };

//   // Stop typing indicator
//   const stopTyping = useCallback(() => {
//     const socket = getSocket();

//     if (typingTimeoutRef.current) {
//       clearTimeout(typingTimeoutRef.current);
//       typingTimeoutRef.current = null;
//     }

//     if (typingActiveRef.current && socket?.connected) {
//       socket.emit("typing:stop", { receiverId: userId });
//     }

//     typingActiveRef.current = false;
//   }, [userId]);

//   const handleTextChange = (event) => {
//     const value = event.target.value;
//     setText(value);

//     const socket = getSocket();

//     if (!socket?.connected || !value.trim()) {
//       stopTyping();
//       return;
//     }

//     if (!typingActiveRef.current) {
//       socket.emit("typing:start", { receiverId: userId });
//       typingActiveRef.current = true;
//     }

//     if (typingTimeoutRef.current) {
//       clearTimeout(typingTimeoutRef.current);
//     }

//     typingTimeoutRef.current = setTimeout(stopTyping, 1200);
//   };

//   // Load user and conversation
//   const loadConversation = useCallback(async () => {
//     const requestId = ++requestIdRef.current;

//     try {
//       setLoading(true);
//       setError("");

//       const [userData, messageData] = await Promise.all([
//         apiRequest(`/users/${userId}`),
//         apiRequest(`/messages/${userId}`)
//       ]);

//       if (requestId !== requestIdRef.current) return;

//       if (!userData.user) {
//         setPerson(null);
//         setMessages([]);
//         setError("This user could not be found.");
//         return;
//       }

//       const latestStatus = latestStatusRef.current[String(userId)];

//       setPerson({
//         ...userData.user,
//         ...(latestStatus || {})
//       });

//       setMessages(messageData.messages || []);
//     } catch (err) {
//       if (requestId !== requestIdRef.current) return;

//       setPerson(null);
//       setMessages([]);
//       setError(err.message || "Unable to load this conversation.");
//     } finally {
//       if (requestId === requestIdRef.current) {
//         setLoading(false);
//       }
//     }
//   }, [userId]);

//   useEffect(() => {
//     loadConversation();

//     return () => {
//       requestIdRef.current += 1;
//     };
//   }, [loadConversation]);

//   // Close WebRTC connection and release microphone
//   const cleanupMedia = useCallback(() => {
//     if (peerConnectionRef.current) {
//       peerConnectionRef.current.onicecandidate = null;
//       peerConnectionRef.current.ontrack = null;
//       peerConnectionRef.current.close();
//       peerConnectionRef.current = null;
//     }

//     if (localStreamRef.current) {
//       localStreamRef.current.getTracks().forEach((track) => track.stop());
//       localStreamRef.current = null;
//     }

//     if (remoteStreamRef.current) {
//       remoteStreamRef.current.getTracks().forEach((track) => track.stop());
//       remoteStreamRef.current = null;
//     }

//     if (remoteAudioRef.current) {
//       remoteAudioRef.current.srcObject = null;
//     }

//     pendingIceRef.current = [];
//     pendingLocalIceRef.current = [];
//     signalingReadyRef.current = false;
//     setIsMuted(false);
//   }, []);

//   const finishCall = useCallback((notice = "") => {
//     cleanupMedia();
//     updateActiveCall(null);
//     setIncomingCall(null);
//     setCallNotice(notice);
//   }, [cleanupMedia]);

//   // Send queued local ICE candidates after offer/answer is sent
//   const flushLocalCandidates = () => {
//     const socket = getSocket();
//     const call = activeCallRef.current;

//     if (!socket?.connected || !call?.callId) return;

//     signalingReadyRef.current = true;

//     const candidates = [...pendingLocalIceRef.current];
//     pendingLocalIceRef.current = [];

//     candidates.forEach((candidate) => {
//       socket.emit("call:ice-candidate", {
//         callId: call.callId,
//         candidate
//       });
//     });
//   };

//   // Apply candidates received before remote description
//   const flushRemoteCandidates = async (peer) => {
//     const candidates = [...pendingIceRef.current];
//     pendingIceRef.current = [];

//     for (const candidate of candidates) {
//       try {
//         await peer.addIceCandidate(new RTCIceCandidate(candidate));
//       } catch (err) {
//         console.error("ICE candidate error:", err);
//       }
//     }
//   };

//   // Create peer connection and request microphone permission
//   const createPeerConnection = async (callId) => {
//     if (!navigator.mediaDevices?.getUserMedia) {
//       throw new Error("Microphone access requires HTTPS or localhost.");
//     }

//     const stream = await navigator.mediaDevices.getUserMedia({
//       audio: true,
//       video: false
//     });

//     localStreamRef.current = stream;

//     const peer = new RTCPeerConnection({
//       iceServers: [
//         { urls: "stun:stun.l.google.com:19302" }
//       ]
//     });

//     peerConnectionRef.current = peer;
//     remoteStreamRef.current = new MediaStream();

//     stream.getTracks().forEach((track) => {
//       peer.addTrack(track, stream);
//     });

//     peer.ontrack = (event) => {
//       event.streams[0]?.getTracks().forEach((track) => {
//         if (
//           remoteStreamRef.current &&
//           !remoteStreamRef.current.getTracks().some(
//             (existing) => existing.id === track.id
//           )
//         ) {
//           remoteStreamRef.current.addTrack(track);
//         }
//       });

//       if (remoteAudioRef.current && remoteStreamRef.current) {
//         remoteAudioRef.current.srcObject = remoteStreamRef.current;
//         remoteAudioRef.current.play().catch(() => {
//           setCallNotice("Tap the audio control if you cannot hear the other person.");
//         });
//       }
//     };

//     peer.onicecandidate = (event) => {
//       if (!event.candidate) return;

//       const candidate = event.candidate.toJSON();

//       if (!signalingReadyRef.current) {
//         pendingLocalIceRef.current.push(candidate);
//         return;
//       }

//       const socket = getSocket();

//       if (socket?.connected) {
//         socket.emit("call:ice-candidate", {
//           callId,
//           candidate
//         });
//       }
//     };

//     peer.onconnectionstatechange = () => {
//       if (
//         ["failed", "closed"].includes(peer.connectionState) &&
//         activeCallRef.current?.callId === callId
//       ) {
//         finishCall("Call connection lost.");
//       }
//     };

//     return peer;
//   };

//   // Start outgoing voice call
//   const startVoiceCall = () => {
//     const socket = getSocket();

//     if (!socket?.connected) {
//       setError("Connection lost. Please reconnect and try again.");
//       return;
//     }

//     if (activeCallRef.current || incomingCall) return;

//     setCallNotice("");
//     setError("");

//     socket.emit(
//       "call:invite",
//       {
//         receiverId: userId,
//         callType: "audio"
//       },
//       (response) => {
//         if (!response?.success) {
//           setError(response?.message || "Unable to start call.");
//           return;
//         }

//         updateActiveCall({
//           callId: response.callId,
//           role: "caller",
//           callType: "audio",
//           status: "ringing"
//         });
//       }
//     );
//   };

//   // Accept incoming voice call
//   const acceptIncomingCall = async () => {
//     const socket = getSocket();
//     const call = incomingCall;

//     if (!socket?.connected || !call) return;

//     try {
//       setError("");
//       setCallNotice("");

//       await createPeerConnection(call.callId);

//       socket.emit("call:accept", { callId: call.callId }, (response) => {
//         if (!response?.success) {
//           finishCall(response?.message || "Unable to accept call.");
//           return;
//         }

//         updateActiveCall({
//           callId: call.callId,
//           role: "receiver",
//           callType: "audio",
//           status: "connecting"
//         });

//         setIncomingCall(null);
//       });
//     } catch (err) {
//       cleanupMedia();
//       setError(err.message || "Microphone permission was not granted.");
//       socket.emit("call:reject", { callId: call.callId });
//       setIncomingCall(null);
//     }
//   };

//   // Reject incoming call
//   const rejectIncomingCall = () => {
//     const socket = getSocket();

//     if (incomingCall && socket?.connected) {
//       socket.emit("call:reject", {
//         callId: incomingCall.callId
//       });
//     }

//     setIncomingCall(null);
//   };

//   // End current call
//   const endCurrentCall = () => {
//     const socket = getSocket();
//     const call = activeCallRef.current;

//     if (call && socket?.connected) {
//       socket.emit("call:end", { callId: call.callId });
//     }

//     finishCall("Call ended.");
//   };

//   // Toggle microphone
//   const toggleMute = () => {
//     const stream = localStreamRef.current;

//     if (!stream) return;

//     const nextMuted = !isMuted;

//     stream.getAudioTracks().forEach((track) => {
//       track.enabled = !nextMuted;
//     });

//     setIsMuted(nextMuted);
//   };

//   // Socket events
//   useEffect(() => {
//     let socket;

//     try {
//       socket = getSocket() || connectSocket();
//     } catch {
//       setError("Socket connection is unavailable. Please login again.");
//       return;
//     }

//     const handleConnect = () => {
//       setError("");
//       socket.emit("presence:sync");
//     };

//     const handleConnectError = () => {
//       setError("Connection lost. Please check your internet connection.");
//     };

//     const handleNewMessage = (message) => {
//       const senderId = String(message.sender?._id || message.sender || "");
//       const receiverId = String(message.receiver?._id || message.receiver || "");

//       const belongsToConversation =
//         (senderId === userId && receiverId === currentUserId) ||
//         (senderId === currentUserId && receiverId === userId);

//       if (!belongsToConversation) return;

//       setMessages((previous) => {
//         if (previous.some((item) => item._id === message._id)) return previous;
//         return [...previous, message];
//       });
//     };

//     const handleUserStatus = (status) => {
//       const targetId = String(status.userId);

//       const updatedStatus = {
//         isOnline: Boolean(status.isOnline),
//         lastSeen: status.lastSeen
//       };

//       latestStatusRef.current[targetId] = updatedStatus;

//       if (targetId !== String(userId)) return;

//       setPerson((previous) =>
//         previous ? { ...previous, ...updatedStatus } : previous
//       );
//     };

//     const handleUserTyping = (data) => {
//       if (String(data.userId) === String(userId)) {
//         setIsTyping(Boolean(data.isTyping));
//       }
//     };

//     const handleIncomingCall = (data) => {
//       if (String(data.callerId) !== String(userId)) return;

//       if (activeCallRef.current || incomingCall) {
//         socket.emit("call:reject", { callId: data.callId });
//         return;
//       }

//       setIncomingCall(data);
//       setCallNotice("");
//     };

//     const handleCallAccepted = async (data) => {
//       const call = activeCallRef.current;

//       if (!call || call.callId !== data.callId || call.role !== "caller") {
//         return;
//       }

//       try {
//         updateActiveCall({ ...call, status: "connecting" });

//         const peer = await createPeerConnection(call.callId);
//         const offer = await peer.createOffer();

//         await peer.setLocalDescription(offer);

//         socket.emit(
//           "call:offer",
//           {
//             callId: call.callId,
//             offer: peer.localDescription
//           },
//           (response) => {
//             if (!response?.success) {
//               endCurrentCall();
//               setError(response?.message || "Could not establish the call.");
//               return;
//             }

//             flushLocalCandidates();
//           }
//         );
//       } catch (err) {
//         socket.emit("call:end", { callId: call.callId });
//         finishCall("Could not access the microphone or establish the call.");
//         setError(err.message || "Unable to start audio.");
//       }
//     };

//     const handleCallOffer = async (data) => {
//       const call = activeCallRef.current;
//       const peer = peerConnectionRef.current;

//       if (
//         !call ||
//         call.callId !== data.callId ||
//         call.role !== "receiver" ||
//         !peer
//       ) return;

//       try {
//         await peer.setRemoteDescription(new RTCSessionDescription(data.offer));
//         await flushRemoteCandidates(peer);

//         const answer = await peer.createAnswer();
//         await peer.setLocalDescription(answer);

//         socket.emit(
//           "call:answer",
//           {
//             callId: call.callId,
//             answer: peer.localDescription
//           },
//           (response) => {
//             if (!response?.success) {
//               endCurrentCall();
//               setError(response?.message || "Could not answer the call.");
//               return;
//             }

//             flushLocalCandidates();
//             updateActiveCall({
//               ...call,
//               status: "connected"
//             });
//           }
//         );
//       } catch (err) {
//         console.error("Call offer error:", err);
//         endCurrentCall();
//         setError("Unable to establish the audio connection.");
//       }
//     };

//     const handleCallAnswer = async (data) => {
//       const call = activeCallRef.current;
//       const peer = peerConnectionRef.current;

//       if (!call || call.callId !== data.callId || !peer) return;

//       try {
//         await peer.setRemoteDescription(new RTCSessionDescription(data.answer));
//         await flushRemoteCandidates();

//         updateActiveCall({
//           ...call,
//           status: "connected"
//         });
//       } catch (err) {
//         console.error("Call answer error:", err);
//         endCurrentCall();
//         setError("Unable to complete the audio connection.");
//       }
//     };

//     const handleIceCandidate = async (data) => {
//       const call = activeCallRef.current;
//       const peer = peerConnectionRef.current;

//       if (!call || call.callId !== data.callId || !data.candidate) return;

//       if (!peer?.remoteDescription) {
//         pendingIceRef.current.push(data.candidate);
//         return;
//       }

//       try {
//         await peer.addIceCandidate(new RTCIceCandidate(data.candidate));
//       } catch (err) {
//         console.error("Remote ICE error:", err);
//       }
//     };

//     const handleCallEnded = (data) => {
//       const call = activeCallRef.current;

//       if (call && call.callId === data.callId) {
//         finishCall(
//           data.reason === "rejected"
//             ? "Call was rejected."
//             : data.reason === "disconnected"
//               ? "The other user disconnected."
//               : "Call ended."
//         );
//       }

//       setIncomingCall((previous) =>
//         previous?.callId === data.callId ? null : previous
//       );
//     };

//     socket.on("connect", handleConnect);
//     socket.on("connect_error", handleConnectError);
//     socket.on("message:new", handleNewMessage);
//     socket.on("user:status", handleUserStatus);
//     socket.on("user:typing", handleUserTyping);

//     socket.on("call:incoming", handleIncomingCall);
//     socket.on("call:accepted", handleCallAccepted);
//     socket.on("call:offer", handleCallOffer);
//     socket.on("call:answer", handleCallAnswer);
//     socket.on("call:ice-candidate", handleIceCandidate);
//     socket.on("call:ended", handleCallEnded);

//     if (socket.connected) {
//       socket.emit("presence:sync");
//     }

//     return () => {
//       socket.off("connect", handleConnect);
//       socket.off("connect_error", handleConnectError);
//       socket.off("message:new", handleNewMessage);
//       socket.off("user:status", handleUserStatus);
//       socket.off("user:typing", handleUserTyping);

//       socket.off("call:incoming", handleIncomingCall);
//       socket.off("call:accepted", handleCallAccepted);
//       socket.off("call:offer", handleCallOffer);
//       socket.off("call:answer", handleCallAnswer);
//       socket.off("call:ice-candidate", handleIceCandidate);
//       socket.off("call:ended", handleCallEnded);
//     };
//   }, [userId, currentUserId, incomingCall, createPeerConnection, finishCall]);

//   // Cleanup typing and media on unmount
//   useEffect(() => {
//     return () => {
//       stopTyping();
//       cleanupMedia();
//     };
//   }, [stopTyping, cleanupMedia]);

//   // Auto scroll
//   useEffect(() => {
//     bottomRef.current?.scrollIntoView({
//       behavior: "smooth",
//       block: "end"
//     });
//   }, [messages, isTyping]);

//   // Send message
//   const sendMessage = (event) => {
//     event.preventDefault();

//     const messageText = text.trim();

//     if (!messageText || sending) return;

//     const socket = getSocket();

//     if (!socket?.connected) {
//       setError("Connection lost. Please refresh and try again.");
//       return;
//     }

//     stopTyping();
//     setSending(true);
//     setError("");

//     socket.emit("message:send", {
//       receiverId: userId,
//       text: messageText
//     }, (response) => {
//       setSending(false);

//       if (!response?.success) {
//         setError(response?.message || "Message could not be sent.");
//         return;
//       }

//       setText("");

//       const newMessage = response.message;

//       if (!newMessage?._id) {
//         setError("Message was sent, but confirmation was incomplete.");
//         return;
//       }

//       setMessages((previous) => {
//         if (previous.some((item) => item._id === newMessage._id)) return previous;
//         return [...previous, newMessage];
//       });
//     });
//   };

//   const getInitial = (name) => name?.charAt(0)?.toUpperCase() || "U";

//   const formatTime = (date) => {
//     if (!date) return "";

//     const parsedDate = new Date(date);

//     if (Number.isNaN(parsedDate.getTime())) return "";

//     return parsedDate.toLocaleTimeString([], {
//       hour: "2-digit",
//       minute: "2-digit"
//     });
//   };

//   const formatLastSeen = (date) => {
//     if (!date) return "Last seen unavailable";

//     const parsedDate = new Date(date);

//     if (Number.isNaN(parsedDate.getTime())) {
//       return "Last seen unavailable";
//     }

//     return `Last seen ${parsedDate.toLocaleString([], {
//       day: "numeric",
//       month: "short",
//       hour: "2-digit",
//       minute: "2-digit"
//     })}`;
//   };

//   return (
//     <div className="chat-page">
//       <header className="chat-header">
//         <button
//           className="back-button"
//           onClick={() => navigate("/")}
//           aria-label="Go back"
//         >
//           ←
//         </button>

//         <div className="chat-brand">
//           HELLO XERO'S<span>.</span>
//         </div>

//         <button className="chat-home-button" onClick={() => navigate("/")}>
//           Home
//         </button>
//       </header>

//       <main className="chat-container">
//         {loading ? (
//           <div className="chat-state">Loading conversation...</div>
//         ) : error && !person ? (
//           <div className="chat-state chat-error">
//             <p>{error}</p>
//             <button onClick={() => navigate("/")}>Back to people</button>
//           </div>
//         ) : person ? (
//           <>
//             <section className="conversation-header">
//               <div className="conversation-avatar">
//                 {person.avatar ? (
//                   <img src={person.avatar} alt={person.name} />
//                 ) : (
//                   getInitial(person.name)
//                 )}
//               </div>

//               <div className="conversation-user">
//                 <h2>{person.name}</h2>
//                 <p>@{person.username}</p>
//                 <small className="conversation-live-status">
//                   {isTyping
//                     ? "typing..."
//                     : person.isOnline
//                       ? "Online"
//                       : formatLastSeen(person.lastSeen)}
//                 </small>
//               </div>

//               <div className="conversation-status">
//                 <i className={person.isOnline ? "online" : ""}></i>
//                 {person.isOnline ? "Online" : "Offline"}
//               </div>

//               <button
//                 className="call-action-button"
//                 onClick={startVoiceCall}
//                 disabled={!person.isOnline || Boolean(activeCall) || Boolean(incomingCall)}
//                 title="Start voice call"
//                 aria-label="Start voice call"
//               >
//                 <span>☎</span>
//               </button>
//             </section>

//             <section className="messages-area">
//               {messages.length === 0 ? (
//                 <div className="chat-empty">
//                   <div className="chat-empty-icon">✦</div>
//                   <h3>Start a conversation</h3>
//                   <p>Send your first message to {person.name}.</p>
//                 </div>
//               ) : (
//                 messages.map((message) => {
//                   const senderId = String(
//                     message.sender?._id || message.sender || ""
//                   );

//                   const isMine = senderId === currentUserId;

//                   return (
//                     <div
//                       className={`message-row ${isMine ? "mine" : "theirs"}`}
//                       key={message._id}
//                     >
//                       <div className="message-bubble">
//                         <p>{message.text}</p>
//                         <span>{formatTime(message.createdAt)}</span>
//                       </div>
//                     </div>
//                   );
//                 })
//               )}

//               {isTyping && (
//                 <div className="typing-indicator">
//                   <span></span>
//                   <span></span>
//                   <span></span>
//                   <small>{person.name} is typing...</small>
//                 </div>
//               )}

//               <div ref={bottomRef} />
//             </section>

//             {error && <div className="chat-inline-error">{error}</div>}
//             {callNotice && <div className="call-notice">{callNotice}</div>}

//             <form className="message-form" onSubmit={sendMessage}>
//               <input
//                 type="text"
//                 placeholder="Write a message..."
//                 value={text}
//                 onChange={handleTextChange}
//                 maxLength={5000}
//                 autoComplete="off"
//               />

//               <button type="submit" disabled={!text.trim() || sending}>
//                 {sending ? "..." : "Send"}
//                 <span>➤</span>
//               </button>
//             </form>
//           </>
//         ) : null}
//       </main>

//       <audio ref={remoteAudioRef} autoPlay playsInline />

//       {incomingCall && (
//         <div className="call-overlay">
//           <div className="call-card">
//             <div className="call-avatar">
//               {getInitial(person?.name)}
//             </div>
//             <p className="call-eyebrow">INCOMING VOICE CALL</p>
//             <h2>{person?.name || "Hello Xero's user"}</h2>
//             <p className="call-subtitle">is calling you...</p>

//             <div className="call-actions">
//               <button className="call-reject-button" onClick={rejectIncomingCall}>
//                 Reject
//               </button>
//               <button className="call-accept-button" onClick={acceptIncomingCall}>
//                 Accept
//               </button>
//             </div>
//           </div>
//         </div>
//       )}

//       {activeCall && (
//         <div className="call-overlay">
//           <div className="call-card">
//             <div className="call-avatar call-avatar-active">
//               {getInitial(person?.name)}
//             </div>

//             <p className="call-eyebrow">
//               {activeCall.role === "caller" ? "OUTGOING VOICE CALL" : "VOICE CALL"}
//             </p>

//             <h2>{person?.name}</h2>

//             <p className="call-subtitle">
//               {activeCall.status === "ringing"
//                 ? "Calling..."
//                 : activeCall.status === "connecting"
//                   ? "Connecting..."
//                   : "Connected"}
//             </p>

//             <div className="call-controls">
//               <button
//                 className={`call-mute-button ${isMuted ? "muted" : ""}`}
//                 onClick={toggleMute}
//                 disabled={!localStreamRef.current}
//               >
//                 {isMuted ? "Unmute" : "Mute"}
//               </button>

//               <button className="call-reject-button" onClick={endCurrentCall}>
//                 End call
//               </button>
//             </div>
//           </div>
//         </div>
//       )}
//     </div>
//   );
// }

// export default Chat;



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

  const [incomingCall, setIncomingCall] = useState(null);
  const [activeCall, setActiveCall] = useState(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [callNotice, setCallNotice] = useState("");

  const bottomRef = useRef(null);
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

  const loadConversation = useCallback(async () => {
    const requestId = ++requestIdRef.current;

    try {
      setLoading(true);
      setError("");

      const [userData, messageData] = await Promise.all([
        apiRequest(`/users/${userId}`),
        apiRequest(`/messages/${userId}`)
      ]);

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

      setMessages(messageData.messages || []);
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

  const cleanupMedia = useCallback(() => {
    if (peerConnectionRef.current) {
      peerConnectionRef.current.onicecandidate = null;
      peerConnectionRef.current.ontrack = null;
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((track) => track.stop());
      remoteStreamRef.current = null;
    }

    setLocalStream(null);
    setRemoteStream(null);
    pendingIceRef.current = [];
    pendingLocalIceRef.current = [];
    signalingReadyRef.current = false;
    setIsMuted(false);
    setIsCameraOff(false);
  }, []);

  const finishCall = useCallback((notice = "") => {
    cleanupMedia();
    updateActiveCall(null);
    updateIncomingCall(null);
    setCallNotice(notice);
  }, [cleanupMedia]);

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

  const flushRemoteCandidates = useCallback(async (peer) => {
    const candidates = [...pendingIceRef.current];
    pendingIceRef.current = [];

    for (const candidate of candidates) {
      try {
        await peer.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.error("ICE candidate error:", err);
      }
    }
  }, []);

  const createPeerConnection = useCallback(async (callId, callType) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Camera and microphone require HTTPS or localhost.");
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callType === "video"
    });

    localStreamRef.current = stream;
    setLocalStream(stream);

    const peer = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" }
      ]
    });

    peerConnectionRef.current = peer;
    remoteStreamRef.current = new MediaStream();
    setRemoteStream(remoteStreamRef.current);

    stream.getTracks().forEach((track) => {
      peer.addTrack(track, stream);
    });

    peer.ontrack = (event) => {
      const incomingStream = event.streams[0];

      if (incomingStream) {
        incomingStream.getTracks().forEach((track) => {
          if (
            remoteStreamRef.current &&
            !remoteStreamRef.current.getTracks().some(
              (existing) => existing.id === track.id
            )
          ) {
            remoteStreamRef.current.addTrack(track);
          }
        });

        setRemoteStream(remoteStreamRef.current);
      }
    };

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

    peer.onconnectionstatechange = () => {
      if (
        ["failed", "closed"].includes(peer.connectionState) &&
        activeCallRef.current?.callId === callId
      ) {
        finishCall("Call connection lost.");
      }
    };

    return peer;
  }, [finishCall]);

  const startCall = (callType) => {
    const socket = getSocket();

    if (!socket?.connected) {
      setError("Connection lost. Please reconnect and try again.");
      return;
    }

    if (activeCallRef.current || incomingCallRef.current) return;

    setCallNotice("");
    setError("");

    socket.emit("call:invite", {
      receiverId: userId,
      callType
    }, (response) => {
      if (!response?.success) {
        setError(response?.message || "Unable to start call.");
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

  const acceptIncomingCall = async () => {
    const socket = getSocket();
    const call = incomingCallRef.current;

    if (!socket?.connected || !call) return;

    try {
      setError("");
      setCallNotice("");

      await createPeerConnection(call.callId, call.callType);

      socket.emit("call:accept", {
        callId: call.callId
      }, (response) => {
        if (!response?.success) {
          finishCall(response?.message || "Unable to accept call.");
          return;
        }

        updateActiveCall({
          callId: call.callId,
          role: "receiver",
          callType: call.callType,
          status: "connecting"
        });

        updateIncomingCall(null);
      });
    } catch (err) {
      cleanupMedia();
      setError(err.message || "Camera or microphone permission was not granted.");
      socket.emit("call:reject", { callId: call.callId });
      updateIncomingCall(null);
    }
  };

  const rejectIncomingCall = () => {
    const socket = getSocket();
    const call = incomingCallRef.current;

    if (call && socket?.connected) {
      socket.emit("call:reject", { callId: call.callId });
    }

    updateIncomingCall(null);
  };

  const endCurrentCall = () => {
    const socket = getSocket();
    const call = activeCallRef.current;

    if (call && socket?.connected) {
      socket.emit("call:end", { callId: call.callId });
    }

    finishCall("Call ended.");
  };

  const toggleMute = () => {
    const stream = localStreamRef.current;
    if (!stream) return;

    const nextMuted = !isMuted;

    stream.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });

    setIsMuted(nextMuted);
  };

  const toggleCamera = () => {
    const stream = localStreamRef.current;
    if (!stream) return;

    const nextCameraOff = !isCameraOff;

    stream.getVideoTracks().forEach((track) => {
      track.enabled = !nextCameraOff;
    });

    setIsCameraOff(nextCameraOff);
  };

  useEffect(() => {
    let socket;

    try {
      socket = getSocket() || connectSocket();
    } catch {
      setError("Socket connection is unavailable. Please login again.");
      return;
    }

    const handleConnect = () => {
      setError("");
      socket.emit("presence:sync");
    };

    const handleConnectError = () => {
      setError("Connection lost. Please check your internet connection.");
    };

    const handleNewMessage = (message) => {
      const senderId = String(message.sender?._id || message.sender || "");
      const receiverId = String(message.receiver?._id || message.receiver || "");

      const belongsToConversation =
        (senderId === userId && receiverId === currentUserId) ||
        (senderId === currentUserId && receiverId === userId);

      if (!belongsToConversation) return;

      setMessages((previous) => {
        if (previous.some((item) => item._id === message._id)) return previous;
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
        previous ? { ...previous, ...updatedStatus } : previous
      );
    };

    const handleUserTyping = (data) => {
      if (String(data.userId) === String(userId)) {
        setIsTyping(Boolean(data.isTyping));
      }
    };

    const handleIncomingCall = (data) => {
      if (String(data.callerId) !== String(userId)) return;

      if (activeCallRef.current || incomingCallRef.current) {
        socket.emit("call:reject", { callId: data.callId });
        return;
      }

      updateIncomingCall(data);
      setCallNotice("");
    };

    const handleCallAccepted = async (data) => {
      const call = activeCallRef.current;

      if (!call || call.callId !== data.callId || call.role !== "caller") {
        return;
      }

      try {
        updateActiveCall({ ...call, status: "connecting" });

        const peer = await createPeerConnection(call.callId, call.callType);
        const offer = await peer.createOffer();

        await peer.setLocalDescription(offer);

        socket.emit("call:offer", {
          callId: call.callId,
          offer: peer.localDescription
        }, (response) => {
          if (!response?.success) {
            endCurrentCall();
            setError(response?.message || "Could not establish the call.");
            return;
          }

          flushLocalCandidates();
        });
      } catch (err) {
        socket.emit("call:end", { callId: call.callId });
        finishCall("Could not access the camera or microphone.");
        setError(err.message || "Unable to start the call.");
      }
    };

    const handleCallOffer = async (data) => {
      const call = activeCallRef.current;
      const peer = peerConnectionRef.current;

      if (
        !call ||
        call.callId !== data.callId ||
        call.role !== "receiver" ||
        !peer
      ) return;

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
            setError(response?.message || "Could not answer the call.");
            return;
          }

          flushLocalCandidates();

          updateActiveCall({
            ...call,
            status: "connected"
          });
        });
      } catch (err) {
        console.error("Call offer error:", err);
        endCurrentCall();
        setError("Unable to establish the connection.");
      }
    };

    const handleCallAnswer = async (data) => {
      const call = activeCallRef.current;
      const peer = peerConnectionRef.current;

      if (!call || call.callId !== data.callId || !peer) return;

      try {
        await peer.setRemoteDescription(
          new RTCSessionDescription(data.answer)
        );

        await flushRemoteCandidates(peer);

        updateActiveCall({
          ...call,
          status: "connected"
        });
      } catch (err) {
        console.error("Call answer error:", err);
        endCurrentCall();
        setError("Unable to complete the connection.");
      }
    };

    const handleIceCandidate = async (data) => {
      const call = activeCallRef.current;
      const peer = peerConnectionRef.current;

      if (!call || call.callId !== data.callId || !data.candidate) return;

      if (!peer?.remoteDescription) {
        pendingIceRef.current.push(data.candidate);
        return;
      }

      try {
        await peer.addIceCandidate(new RTCIceCandidate(data.candidate));
      } catch (err) {
        console.error("Remote ICE error:", err);
      }
    };

    const handleCallEnded = (data) => {
      const call = activeCallRef.current;

      if (call && call.callId === data.callId) {
        finishCall(
          data.reason === "rejected"
            ? "Call was rejected."
            : data.reason === "disconnected"
              ? "The other user disconnected."
              : "Call ended."
        );
      }

      if (incomingCallRef.current?.callId === data.callId) {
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
    finishCall
  ]);

  useEffect(() => {
    return () => {
      stopTyping();
      cleanupMedia();
    };
  }, [stopTyping, cleanupMedia]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end"
    });
  }, [messages, isTyping]);

  const sendMessage = (event) => {
    event.preventDefault();

    const messageText = text.trim();

    if (!messageText || sending) return;

    const socket = getSocket();

    if (!socket?.connected) {
      setError("Connection lost. Please refresh and try again.");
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
        setError(response?.message || "Message could not be sent.");
        return;
      }

      setText("");

      const newMessage = response.message;

      if (!newMessage?._id) {
        setError("Message was sent, but confirmation was incomplete.");
        return;
      }

      setMessages((previous) => {
        if (previous.some((item) => item._id === newMessage._id)) return previous;
        return [...previous, newMessage];
      });
    });
  };

  const getInitial = (name) => name?.charAt(0)?.toUpperCase() || "U";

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

        <button className="chat-home-button" onClick={() => navigate("/")}>
          Home
        </button>
      </header>

      <main className="chat-container">
        {loading ? (
          <div className="chat-state">Loading conversation...</div>
        ) : error && !person ? (
          <div className="chat-state chat-error">
            <p>{error}</p>
            <button onClick={() => navigate("/")}>Back to people</button>
          </div>
        ) : person ? (
          <>
            <section className="conversation-header">
              <div className="conversation-avatar">
                {person.avatar ? (
                  <img src={person.avatar} alt={person.name} />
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
                disabled={!person.isOnline || Boolean(activeCall) || Boolean(incomingCall)}
                title="Start voice call"
                aria-label="Start voice call"
              >
                ☎
              </button>

              <button
                className="call-action-button video-call-action"
                onClick={() => startCall("video")}
                disabled={!person.isOnline || Boolean(activeCall) || Boolean(incomingCall)}
                title="Start video call"
                aria-label="Start video call"
              >
                ▣
              </button>
            </section>

            <section className="messages-area">
              {messages.length === 0 ? (
                <div className="chat-empty">
                  <div className="chat-empty-icon">✦</div>
                  <h3>Start a conversation</h3>
                  <p>Send your first message to {person.name}.</p>
                </div>
              ) : (
                messages.map((message) => {
                  const senderId = String(
                    message.sender?._id || message.sender || ""
                  );

                  const isMine = senderId === currentUserId;

                  return (
                    <div
                      className={`message-row ${isMine ? "mine" : "theirs"}`}
                      key={message._id}
                    >
                      <div className="message-bubble">
                        <p>{message.text}</p>
                        <span>{formatTime(message.createdAt)}</span>
                      </div>
                    </div>
                  );
                })
              )}

              {isTyping && (
                <div className="typing-indicator">
                  <span></span>
                  <span></span>
                  <span></span>
                  <small>{person.name} is typing...</small>
                </div>
              )}

              <div ref={bottomRef} />
            </section>

            {error && <div className="chat-inline-error">{error}</div>}
            {callNotice && <div className="call-notice">{callNotice}</div>}

            <form className="message-form" onSubmit={sendMessage}>
              <input
                type="text"
                placeholder="Write a message..."
                value={text}
                onChange={handleTextChange}
                maxLength={5000}
                autoComplete="off"
              />

              <button type="submit" disabled={!text.trim() || sending}>
                {sending ? "..." : "Send"}
                <span>➤</span>
              </button>
            </form>
          </>
        ) : null}
      </main>

      {incomingCall && incomingCall.callType === "video" && (
        <IncomingVideoCall
          callerName={person?.name}
          callType="video"
          onAccept={acceptIncomingCall}
          onReject={rejectIncomingCall}
        />
      )}

      {incomingCall && incomingCall.callType === "audio" && (
        <div className="call-overlay">
          <div className="call-card">
            <div className="call-avatar">{getInitial(person?.name)}</div>
            <p className="call-eyebrow">INCOMING VOICE CALL</p>
            <h2>{person?.name || "Hello Xero's user"}</h2>
            <p className="call-subtitle">is calling you...</p>

            <div className="call-actions">
              <button className="call-reject-button" onClick={rejectIncomingCall}>
                Reject
              </button>
              <button className="call-accept-button" onClick={acceptIncomingCall}>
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
              {activeCall.role === "caller" ? "OUTGOING VOICE CALL" : "VOICE CALL"}
            </p>

            <h2>{person?.name}</h2>

            <p className="call-subtitle">
              {activeCall.status === "ringing"
                ? "Calling..."
                : activeCall.status === "connecting"
                  ? "Connecting..."
                  : "Connected"}
            </p>

            <div className="call-controls">
              <button
                className={`call-mute-button ${isMuted ? "muted" : ""}`}
                onClick={toggleMute}
                disabled={!localStream}
              >
                {isMuted ? "Unmute" : "Mute"}
              </button>

              <button className="call-reject-button" onClick={endCurrentCall}>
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
