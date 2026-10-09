import SunMascot from "./SunMascot";

// Znit — đơn vị điểm của Zenith Books, ký hiệu bằng mặt trời trung cổ (không khuôn mặt)
export default function ZnitIcon({ size = 20 }) {
  return (
    <span className="znit-icon" title="Znit" style={{ width: size, height: size }}>
      <SunMascot size={size} spin={false} />
    </span>
  );
}
