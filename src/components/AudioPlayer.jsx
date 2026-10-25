import { useEffect, useRef, useState } from "react";
import { useLang } from "../context/LangContext";
import { fmtTime } from "../utils/tts";

let playerSeq = 0;

// Trình phát một phần sách nói (file MP3 do máy chủ phát, hỗ trợ tua nhanh bằng HTTP Range)
export default function AudioPlayer({ part, onStart }) {
  const { t } = useLang();
  const idRef = useRef(++playerSeq);
  const audioRef = useRef(null);
  const startedRef = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [fileDur, setFileDur] = useState(part.durationSec || 0);
  const ready = !!part.fileUrl;
  const duration = fileDur || part.durationSec || 0;

  // Chỉ phát một đoạn tại một thời điểm
  useEffect(() => {
    const onOther = (e) => { if (e.detail !== idRef.current) audioRef.current?.pause(); };
    window.addEventListener("zenith-audio-play", onOther);
    return () => window.removeEventListener("zenith-audio-play", onOther);
  }, []);

  const toggle = async () => {
    const a = audioRef.current;
    if (!a || !ready) return;
    if (a.paused) {
      window.dispatchEvent(new CustomEvent("zenith-audio-play", { detail: idRef.current }));
      try { await a.play(); } catch { return; }
      if (!startedRef.current) { startedRef.current = true; onStart && onStart(); }
    } else a.pause();
  };
  // Kéo thanh tiến độ → tua tới đúng giây đó (đang phát hay đang dừng đều được)
  const seek = (e) => {
    const p = Number(e.target.value);
    setProgress(p);
    const a = audioRef.current;
    if (a && Number.isFinite(a.duration) && a.duration > 0) a.currentTime = p * a.duration;
  };

  return (
    <div className="audio-player">
      {ready && (
        <audio
          ref={audioRef}
          src={part.fileUrl}
          preload="metadata"
          onLoadedMetadata={(e) => Number.isFinite(e.target.duration) && setFileDur(Math.round(e.target.duration))}
          onTimeUpdate={(e) => e.target.duration && setProgress(e.target.currentTime / e.target.duration)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => { setPlaying(false); setProgress(0); }}
        />
      )}
      <button className="audio-play-btn" onClick={toggle} disabled={!ready} aria-label={playing ? t("audio_pause") : t("audio_play")}>
        {playing ? "❚❚" : "▶"}
      </button>
      <div className="audio-track">
        <input type="range" min={0} max={1} step={0.001} value={progress} onChange={seek} className="audio-range" style={{ "--p": `${progress * 100}%` }} disabled={!ready} />
        <div className="audio-times">
          <span>{fmtTime(progress * duration)}</span>
          {!ready && <span className="audio-source">{t("aud_part_not_ready")}</span>}
          <span>{fmtTime(duration)}</span>
        </div>
      </div>
    </div>
  );
}
