// 本物のブラウザのページに読み込ませる: 悪い回線(net-badline.ts)を通すための細工
// 悪い回線の試験: 相手の候補を、試験側が用意した中継の口(net-badline.ts)に差し替える
const viaLine = (window as any).viaLine as undefined | ((ip: string, port: number) => Promise<{ ip: string; port: number }>);
if (viaLine) {
  /** 候補の行を書き換える。中継を通せない TCP の候補は使わせない */
  const bend = async (line: string): Promise<string | null> => {
    const m = /^(.*candidate:\S+ \d udp \d+ )(\S+) (\d+)( typ .*)$/i.exec(line);
    if (!m) return null;
    const to = await viaLine(m[2], Number(m[3]));
    return `${m[1]}${to.ip} ${to.port}${m[4]}`;
  };
  const { addIceCandidate, setRemoteDescription } = RTCPeerConnection.prototype as any;
  Object.assign(RTCPeerConnection.prototype, {
    async addIceCandidate(c: RTCIceCandidateInit) {
      const candidate = await bend(c.candidate!);
      if (candidate) await addIceCandidate.call(this, { ...c, candidate });
    },
    async setRemoteDescription(d: RTCSessionDescriptionInit) {
      const lines = await Promise.all(d.sdp!.split('\r\n').map((l) => (l.startsWith('a=candidate') ? bend(l) : l)));
      await setRemoteDescription.call(this, { type: d.type, sdp: lines.filter((l) => l !== null).join('\r\n') });
    },
  });
}
export {};
