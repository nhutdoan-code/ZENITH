import { useEffect, useRef, useState } from "react";
import { useLang } from "../context/LangContext";
import { LANG_BCP, fmtTime, pickVoice, splitChunks, ttsSupported } from "../utils/tts";

let playerSeq = 0;

// Trình phát một phần sách nói. source "file": phát file âm thanh; source "tts": giọng đọc AI (đọc văn bản).
export default function AudioPlayer({ part, lang = "vi", onStart }) {
  const { t } = useLang();
  const idRef = useRef(++playerSeq);
  const audioRef = useRef(null);
  const runRef = useRef(0);
  const ttsRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0); // 0..1
  const [fileDur, setFileDur] = useState(part.durationSec || 0);

  const isFile = part.source === "file" && part.fileUrl;
  const duration = isFile ? fileDur || part.durationSec || 0 : part.durationSec || 0;
  const unsupported = !isFile && !ttsSupported();

  // chỉ phát một đoạn tại một thời điểm
  useEffect(() => {
    const onOther = (e) => { if (e.detail !== idRef.current) stopAll(false); };
    window.addEventListener("zenith-audio-play", onOther);
    return () => { window.removeEventListener("zenith-audio-play", onOther); stopAll(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function stopAll(resetProgress = true) {
    runRef.current++;
    if (ttsSupported()) window.speechSynthesis.cancel();
    if (audioRef.current) audioRef.current.pause();
    setPlaying(false);
    setPaused(false);
    if (resetProgress) setProgress(0);
  }

  // ---- giọng đọc AI ----
  function speakFrom(i) {
    if (!ttsRef.current) ttsRef.current = splitChunks(part.text || "");
    const { chunks, starts, total } = ttsRef.current;
    if (i >= chunks.length) { stopAll(true); return; }
    const run = ++runRef.current;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(chunks[i]);
    u.lang = LANG_BCP[lang] || "vi-VN";
    u.rate = part.rate || 1;
    const v = pickVoice(lang, part.voiceURI);
    if (v) u.voice = v;
    setProgress(starts[i] / total);
    u.onboundary = (e) => { if (run === runRef.current) setProgress((starts[i] + (e.charIndex || 0)) / total); };
    u.onend = () => { if (run === runRef.current) speakFrom(i + 1); };
    u.onerror = () => { if (run === runRef.current) stopAll(false); };
    window.speechSynthesis.speak(u);
    setPlaying(true);
    setPaused(false);
  }

  const begin = (fromProgress = 0) => {
    window.dispatchEvent(new CustomEvent("zenith-audio-play", { detail: idRef.current }));
    if (fromProgress === 0 && !playing && !paused && onStart) onStart();
    if (isFile) {
      const a = audioRef.current;
      if (fromProgress) a.currentTime = fromProgress * (a.duration || duration);
      a.play();
      setPlaying(true);
      setPaused(false);
    } else {
      if (!ttsRef.current) ttsRef.current = splitChunks(part.text || "");
      const { starts, total } = ttsRef.current;
      let idx = 0;
      starts.forEach((s, k) => { if (s / total <= fromProgress) idx = k; });
      speakFrom(idx);
    }
  };

  const toggle = () => {
    if (unsupported) return;
    if (playing) {
      if (isFile) audioRef.current.pause(); else window.speechSynthesis.pause();
      setPlaying(false);
      setPaused(true);
    } else if (paused) {
      window.dispatchEvent(new CustomEvent("zenith-audio-play", { detail: idRef.current }));
      if (isFile) audioRef.current.play(); else window.speechSynthesis.resume();
      setPlaying(true);
      setPaused(false);
    } else {
      begin(progress >= 0.999 ? 0 : progress);
    }
  };

  const seek = (e) => {
    const p = Number(e.target.value);
    setProgress(p);
    if (isFile) { if (audioRef.current) audioRef.current.currentTime = p * (audioRef.current.duration || duration); }
    else if (playing || paused) begin(p);
  };

  return (
    <div className="audio-player">
      {isFile && (
        <audio
          ref={audioRef}
          src={part.fileUrl}
          preload="metadata"
          onLoadedMetadata={(e) => setFileDur(Math.round(e.target.duration))}
          onTimeUpdate={(e) => setProgress(e.target.duration ? e.target.currentTime / e.target.duration : 0)}
          onEnded={() => { setPlaying(false); setPaused(false); setProgress(0); }}
        />
      )}
      <button className="audio-play-btn" onClick={toggle} disabled={unsupported} aria-label={playing ? t("audio_pause") : t("audio_play")}>
        {playing ? "❚❚" : "▶"}
      </button>
      <div className="audio-track">
        <input type="range" min={0} max={1} step={0.001} value={progress} onChange={seek} className="audio-range" style={{ "--p": `${progress * 100}%` }} disabled={unsupported} />
        <div className="audio-times">
          <span>{fmtTime(progress * duration)}</span>
          <span className="audio-source">{isFile ? t("aud_source_file") : t("aud_source_tts")}</span>
          <span>{fmtTime(duration)}</span>
        </div>
      </div>
      {unsupported && <p className="form-error" style={{ margin: 0 }}>{t("audio_tts_unsupported")}</p>}
    </div>
  );
}
