import { createContext, useContext, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { getSocket } from "@/lib/socket";

const OddsCtx = createContext(null);

export function OddsProvider({ children }) {
  const [matches, setMatches] = useState([]);
  const [fancy, setFancy] = useState([]);
  const [scores, setScores] = useState({});
  const [source, setSource] = useState("simulated");
  const [connected, setConnected] = useState(false);
  const [flash, setFlash] = useState({});
  const [selection, setSelection] = useState(null);
  const [pinned, setPinned] = useState(() => JSON.parse(localStorage.getItem("rb_pins") || "[]"));
  const prev = useRef({});

  useEffect(() => {
    const apply = (snap) => {
      const next = {};
      const changes = {};
      snap.matches.forEach((m) =>
        m.runners.forEach((r) => {
          ["back", "lay"].forEach((side) => {
            const k = `${m.id}|${r.name}|${side}`;
            next[k] = r[side];
            const old = prev.current[k];
            if (old !== undefined && old !== r[side]) changes[k] = r[side] > old ? "up" : "down";
          });
        })
      );
      prev.current = next;
      setMatches(snap.matches);
      setFancy(snap.fancy || []);
      setScores(snap.scores || {});
      setSource(snap.source);
      if (Object.keys(changes).length) {
        setFlash(changes);
        setTimeout(() => setFlash({}), 900);
      }
    };
    api.get("/odds").then((r) => apply(r.data)).catch(() => {});
    const s = getSocket();
    s.on("odds", apply);
    s.on("connect", () => setConnected(true));
    s.on("disconnect", () => setConnected(false));
    setConnected(s.connected);
    return () => {
      s.off("odds", apply);
    };
  }, []);

  const togglePin = (id) => {
    const next = pinned.includes(id) ? pinned.filter((x) => x !== id) : [...pinned, id];
    setPinned(next);
    localStorage.setItem("rb_pins", JSON.stringify(next));
  };

  return (
    <OddsCtx.Provider value={{ matches, fancy, scores, source, connected, flash, selection, setSelection, pinned, togglePin }}>
      {children}
    </OddsCtx.Provider>
  );
}

export const useOdds = () => useContext(OddsCtx);
