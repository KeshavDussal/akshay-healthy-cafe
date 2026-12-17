import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

export default function RouteProgressBar() {
  const { pathname, search } = useLocation();
  const isInitialMount = useRef(true);
  const [navKey, setNavKey] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    setNavKey((prev) => prev + 1);
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 450);
    return () => window.clearTimeout(timer);
  }, [pathname, search]);

  if (!visible) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[90] h-[3px] overflow-hidden bg-forest/10"
    >
      <div
        key={navKey}
        className="animate-akshav-route h-full bg-gradient-to-r from-forest via-terracotta to-forest-soft"
      />
    </div>
  );
}
