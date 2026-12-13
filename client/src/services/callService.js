const ICE_SERVERS = {
  iceServers: [
    {
      urls: "stun:stun.l.google.com:19302"
    }
  ]
};

export function createCallConnection({
  socket,
  callId,
  onRemoteStream,
  onIceCandidate,
  onConnectionState
}) {
  const peer = new RTCPeerConnection(ICE_SERVERS);

  const remoteStream = new MediaStream();

  peer.ontrack = (event) => {
    event.streams[0]?.getTracks().forEach((track) => {
      remoteStream.addTrack(track);
    });

    onRemoteStream?.(remoteStream);
  };

  peer.onicecandidate = (event) => {
    if (event.candidate) {
      onIceCandidate?.(event.candidate);
    }
  };

  peer.onconnectionstatechange = () => {
    onConnectionState?.(peer.connectionState);
  };

  const addLocalStream = (stream) => {
    stream.getTracks().forEach((track) => {
      peer.addTrack(track, stream);
    });
  };

  const createOffer = async () => {
    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);

    socket.emit("call:offer", {
      callId,
      offer
    });
  };

  const createAnswer = async (offer) => {
    await peer.setRemoteDescription(
      new RTCSessionDescription(offer)
    );

    const answer = await peer.createAnswer();
    await peer.setLocalDescription(answer);

    socket.emit("call:answer", {
      callId,
      answer
    });
  };

  const setAnswer = async (answer) => {
    await peer.setRemoteDescription(
      new RTCSessionDescription(answer)
    );
  };

  const addIceCandidate = async (candidate) => {
    if (!candidate) return;

    await peer.addIceCandidate(
      new RTCIceCandidate(candidate)
    );
  };

  const close = () => {
    peer.ontrack = null;
    peer.onicecandidate = null;
    peer.onconnectionstatechange = null;
    peer.close();
  };

  return {
    peer,
    addLocalStream,
    createOffer,
    createAnswer,
    setAnswer,
    addIceCandidate,
    close
  };
}