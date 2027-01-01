import { useEffect, useState } from "react";
import { Clock3 } from "lucide-react";

const RESERVATION_SECONDS = 10 * 60;

const formatTime = (totalSeconds: number) => {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
};

export const LunaReservationTimer = () => {
  const [remaining, setRemaining] = useState(RESERVATION_SECONDS);

  useEffect(() => {
    const deadline = Date.now() + RESERVATION_SECONDS * 1000;
    const interval = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) window.clearInterval(interval);
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  if (!remaining) return null;
  return (
    <div>
    <div
      className="w-full bg-[#15202D] rounded-lg px-4 py-2.5 flex items-center justify-center gap-2"
      role="timer"
      aria-live="off"
    >
      <Clock3 className="w-4 h-4 text-[#C2A063]" aria-hidden="true" />
      <p className="text-xs text-white">
        Seus itens estão reservados por{" "}
        <span className="font-bold text-[#C2A063] tabular-nums">{formatTime(remaining)}</span>
      </p>
    </div>
    <p className="mt-1 text-center text-[11px] text-gray-500">Reserva no carrinho, sem bloqueio de estoque.</p>
    </div>
  );
};

export default LunaReservationTimer;
