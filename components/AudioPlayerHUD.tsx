"use client";

import {
  ChevronUp,
  Heart,
  Pause,
  Play,
  Share,
  Shuffle,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type TransitionEvent } from "react";
import LiquidGlass from "@/components/LiquidGlass";
import MarqueeText from "@/components/MarqueeText";
import StationDetailsBody from "@/components/StationDetailsBody";
import type { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { shareStationLink } from "@/lib/shareStation";
import { parseNowPlaying } from "@/lib/text";

const GLASS_BEZEL = 14;
const INFO_RADIUS = 34;

interface AudioPlayerHUDProps {
  player: ReturnType<typeof useAudioPlayer>;
  onRandomize: () => void;
  canRandomize: boolean;
  statusOverride?: string | null;
  isFavorite?: boolean;
  onToggleFavorite?: (stationId: string) => void;
}

export default function AudioPlayerHUD({
  player,
  onRandomize,
  canRandomize,
  statusOverride = null,
  isFavorite = false,
  onToggleFavorite,
}: AudioPlayerHUDProps) {
  const [shareState, setShareState] = useState<"idle" | "copied">("idle");
  const [expanded, setExpanded] = useState(false);
  const [panelMounted, setPanelMounted] = useState(false);
  const [panelHeight, setPanelHeight] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef(false);
  const [compactPlayer, setCompactPlayer] = useState(false);
  const {
    station,
    status,
    isPlaying,
    volume,
    muted,
    streamTitle,
    error,
    togglePlayback,
    setVolume,
    toggleMute,
  } = player;

  const { artist, song } = parseNowPlaying(streamTitle);
  const statusLine =
    statusOverride ??
    error ??
    (status === "loading" ? "Connecting…" : null) ??
    (status === "reconnecting" ? "Reconnecting…" : null) ??
    (station && status === "paused" ? "Paused" : null);
  const title =
    song ??
    statusLine ??
    (station
      ? "No artist and song info are available"
      : "Turn the globe to find a station");
  const subtitle = artist ?? (statusLine && song ? statusLine : null);

  useEffect(() => {
    setExpanded(false);
    setPanelMounted(false);
    closingRef.current = false;
  }, [station?.id]);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 767px)");
    const update = () => setCompactPlayer(mediaQuery.matches);
    update();
    mediaQuery.addEventListener("change", update);
    return () => mediaQuery.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!expanded) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closePanel();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expanded]);

  useLayoutEffect(() => {
    const dock = dockRef.current;
    if (!dock) return;

    const apply = () => {
      const pill = dock.querySelector<HTMLElement>(".liquid-glass-pill");
      const body = dock.querySelector<HTMLElement>(".console-dock-body");
      if (!pill || !body) return;
      const height = pill.getBoundingClientRect().height;
      if (height < 8) return;
      const pad = parseFloat(getComputedStyle(dock).paddingTop) || 0;
      dock.style.setProperty("--dock-radius", `${height / 2 + pad}px`);

      const br = body.getBoundingClientRect();
      const pr = pill.getBoundingClientRect();
      const w = Math.max(1, Math.round(br.width));
      const h = Math.max(1, Math.round(br.height));
      const x = Math.round(pr.left - br.left);
      const y = Math.round(pr.top - br.top);
      const pw = Math.round(pr.width);
      const ph = Math.round(pr.height);
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'><rect width='100%' height='100%' fill='white'/><rect x='${x}' y='${y}' width='${pw}' height='${ph}' rx='${ph / 2}' fill='black'/></svg>`;
      dock.style.setProperty(
        "--opening-mask",
        `url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
      );
    };

    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(dock);
    return () => observer.disconnect();
  }, []);

  // The window's inner-pane line runs along the sill behind the console. Cut
  // it where the console stands so it doesn't cross the console's curved feet.
  useLayoutEffect(() => {
    const dock = dockRef.current;
    if (!dock) return;

      const apply = () => {
      const pane = document.querySelector<HTMLElement>(".sw-pane-edge");
      const left = dock.querySelector<HTMLElement>(".console-dock-fillet-left");
      const right = dock.querySelector<HTMLElement>(".console-dock-fillet-right");
      if (!pane || !left || !right) return;
      const p = pane.getBoundingClientRect();
      const l = left.getBoundingClientRect();
      const r = right.getBoundingClientRect();
      const x = Math.min(l.left, r.left) - p.left;
      const y = Math.min(l.top, r.top) - p.top;
      pane.style.setProperty("--cut-x", `${x}px`);
      pane.style.setProperty("--cut-y", `${y}px`);
      pane.style.setProperty(
        "--cut-w",
        `${Math.max(l.right, r.right) - p.left - x}px`,
      );
      pane.style.setProperty("--cut-h", `${p.height - y + 2}px`);
    };

    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(dock);
    window.addEventListener("resize", apply);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", apply);
    };
  }, []);

  useLayoutEffect(() => {
    const node = panelRef.current;
    if (!panelMounted || !node) {
      setPanelHeight(0);
      return;
    }
    setPanelHeight(node.offsetHeight);
  }, [panelMounted, station?.id]);

  useEffect(() => {
    if (!panelMounted || panelHeight === 0 || expanded) return;
    if (closingRef.current) return;
    const frame = window.requestAnimationFrame(() => setExpanded(true));
    return () => window.cancelAnimationFrame(frame);
  }, [panelMounted, panelHeight, expanded]);

  useEffect(() => {
    if (expanded || !panelMounted || !closingRef.current) return;
    const timeout = window.setTimeout(() => {
      setPanelMounted(false);
      closingRef.current = false;
    }, 520);
    return () => window.clearTimeout(timeout);
  }, [expanded, panelMounted]);

  async function handleShare() {
    if (!station) return;
    const result = await shareStationLink(station.id, station.name);
    if (result === "copied") {
      setShareState("copied");
      window.setTimeout(() => setShareState("idle"), 1800);
    }
  }

  function closePanel() {
    closingRef.current = true;
    setExpanded(false);
  }

  function toggleExpanded() {
    if (!station) return;
    if (expanded || panelMounted) {
      closePanel();
      return;
    }
    closingRef.current = false;
    setPanelMounted(true);
  }

  function handlePanelTransitionEnd(event: TransitionEvent<HTMLDivElement>) {
    if (event.propertyName !== "height") return;
    if (!expanded) setPanelMounted(false);
  }

  return (
    <div className="player-stack">
      {panelMounted && station ? (
        <div
          className={`player-details ${expanded ? "player-details-open" : ""}`}
          style={{ height: expanded ? panelHeight : 0 }}
          onTransitionEnd={handlePanelTransitionEnd}
        >
          <div className="player-details-anchor" ref={panelRef}>
            <LiquidGlass
              className="player-details-shell"
              radius={INFO_RADIUS}
              bezel={GLASS_BEZEL}
              aria-label="Station details"
            >
              <div className="player-details-body">
                <StationDetailsBody
                  station={station}
                  isPlaying={isPlaying}
                  isFavorite={isFavorite}
                  onToggleFavorite={onToggleFavorite}
                  surface="glass"
                  hideQuickActions
                  streamTitle={song ?? null}
                  streamSubtitle={artist ?? null}
                />
              </div>
            </LiquidGlass>
          </div>
        </div>
      ) : null}

      <div className="console-dock" ref={dockRef}>
        <span className="console-dock-body" aria-hidden="true" />
        <span
          className="console-dock-fillet console-dock-fillet-left"
          aria-hidden="true"
        />
        <span
          className="console-dock-fillet console-dock-fillet-right"
          aria-hidden="true"
        />
        <span className="console-dock-edge" aria-hidden="true" />
        <span
          className="console-dock-edge console-dock-edge-inner"
          aria-hidden="true"
        />
        <div className="console-dock-light" aria-hidden="true">
          <div className="sw-smudge" />
          <div className="console-dock-glare" />
          <div className="console-dock-pane-edge" />
        </div>
        <span
          className="console-dock-status"
          data-live={isPlaying ? "true" : undefined}
          aria-hidden="true"
        />
        <div className="console-dock-player-wrap">
          <LiquidGlass
            className="player-shell w-full"
            pill
            bezel={GLASS_BEZEL}
            aria-label="Now playing"
          >
          <div className="player-hud">
            <button
              type="button"
              className="play"
              onClick={() => void togglePlayback()}
              disabled={!station}
              aria-label={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? (
                <Pause className="play-icon" fill="currentColor" strokeWidth={0} />
              ) : (
                <Play
                  className="play-icon play-icon-off"
                  fill="currentColor"
                  strokeWidth={0}
                />
              )}
            </button>

            <div className="player-copy">
              <MarqueeText
                text={title}
                className="player-title"
                scrollAfter={compactPlayer ? 22 : 28}
              />
              <MarqueeText
                text={subtitle ?? "\u00a0"}
                className="player-artist"
                scrollAfter={compactPlayer ? 26 : 32}
              />
              <MarqueeText
                text={station?.name ?? "No station"}
                className="player-station"
                scrollAfter={compactPlayer ? 28 : 34}
              />
            </div>

            {station ? (
              <button
                type="button"
                className="player-expand-btn"
                onClick={toggleExpanded}
                disabled={!station}
                aria-expanded={expanded}
                aria-label={
                  expanded ? "Hide station details" : "Show station details"
                }
              >
                <ChevronUp
                  className={`player-expand-chevron ${expanded ? "player-expand-chevron-open" : ""}`}
                  strokeWidth={1.75}
                />
              </button>
            ) : null}

            <div className="player-controls">
              <button
                type="button"
                className="control-icon control player-shuffle"
                onClick={onRandomize}
                disabled={!canRandomize}
                aria-label="Play a random station"
              >
                <Shuffle className="control-glyph" strokeWidth={1.75} />
              </button>

              {station ? (
                <button
                  type="button"
                  className="control-icon control player-share"
                  onClick={() => void handleShare()}
                  aria-label={
                    shareState === "copied" ? "Link copied" : "Share station"
                  }
                >
                  <Share className="control-glyph" strokeWidth={1.75} />
                </button>
              ) : null}

              {onToggleFavorite ? (
                <button
                  type="button"
                  className={`control-icon control ${isFavorite ? "control-icon-favorite" : ""}`}
                  onClick={() => station && onToggleFavorite(station.id)}
                  disabled={!station}
                  aria-label={
                    isFavorite ? "Remove from favorites" : "Add to favorites"
                  }
                  aria-pressed={isFavorite}
                >
                  <Heart
                    className={`control-glyph ${
                      isFavorite ? "fill-current text-[#ff6b6b]" : ""
                    }`}
                    strokeWidth={1.75}
                  />
                </button>
              ) : null}

              <button
                type="button"
                className="control-icon control"
                onClick={toggleMute}
                aria-label={muted ? "Unmute" : "Mute"}
              >
                {muted || volume === 0 ? (
                  <VolumeX className="control-glyph" strokeWidth={1.75} />
                ) : (
                  <Volume2 className="control-glyph" strokeWidth={1.75} />
                )}
              </button>

              <input
                className="slider player-volume"
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={muted ? 0 : volume}
                onChange={(event) => setVolume(Number(event.target.value))}
                aria-label="Volume"
              />
            </div>
          </div>
          </LiquidGlass>
        </div>
      </div>
    </div>
  );
}
