import { headerLinks, footerLinks } from "./world-nav.mjs";
import { staticMode, staticApi, publicPath } from "./static.mjs";
import { storage as localStorage } from "./storage.mjs";
import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
export const SiteContext = createContext(null);
export const useSite = () => useContext(SiteContext);
export { worldNames as names } from "../../src/route-policy.mjs";
import { worldNames as names } from "../../src/route-policy.mjs";
export function Icon({ name = "circle", size = 20, ...props }) {
  const paths = {
    person: (
      <>
        <circle cx="12" cy="8" r="3" />
        <path d="M5 20v-2a7 7 0 0 1 14 0v2" />
      </>
    ),
    link: (
      <>
        <path d="m10 13 4-4M8 15l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0M16 9l1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0" />
      </>
    ),
    message: (
      <>
        <path d="M4 4h16v12H9l-5 4Z" />
        <path d="M8 8h8M8 12h5" />
      </>
    ),
    circle: (
      <>
        <circle cx="12" cy="12" r="8" />
        <circle cx="12" cy="12" r="2" />
      </>
    ),
    wave: (
      <>
        <path d="M3 8q4-6 9 0t9 0M3 15q4-6 9 0t9 0" />
      </>
    ),
    triangle: (
      <>
        <path d="M12 3 22 20H2Z" />
        <path d="M12 9v6" />
      </>
    ),
    diamond: (
      <>
        <path d="m12 2 10 10-10 10L2 12Z" />
        <path d="M8 12h8M12 8v8" />
      </>
    ),
    arrow: (
      <>
        <path d="M5 12h14m-5-5 5 5-5 5" />
      </>
    ),
    sound: (
      <>
        <path d="m3 9 5 0 5-5v16l-5-5H3Z" />
        <path d="M17 8q6 4 0 8" />
      </>
    ),
    mute: (
      <>
        <path d="m3 9 5 0 5-5v16l-5-5H3Z" />
        <path d="m17 9 5 6m0-6-5 6" />
      </>
    ),
    play: <path d="m7 3 14 9-14 9Z" />,
    pause: (
      <>
        <path d="M8 4v16M16 4v16" />
      </>
    ),
    search: (
      <>
        <circle cx="10" cy="10" r="6" />
        <path d="m15 15 6 6" />
      </>
    ),
    close: <path d="m5 5 14 14M19 5 5 19" />,
    back: <path d="M19 12H5m5-5-5 5 5 5" />,
    menu: <path d="M3 6h18M3 12h18M3 18h18" />,
    check: <path d="m4 12 5 5L20 6" />,
    plus: <path d="M12 4v16M4 12h16" />,
    logout: (
      <>
        <path d="M10 3H4v18h6M10 12h12m-5-5 5 5-5 5" />
      </>
    ),
    rss: (
      <>
        <path d="M4 10a10 10 0 0 1 10 10M4 3a17 17 0 0 1 17 17" />
        <circle cx="5" cy="19" r="1" />
      </>
    ),
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {paths[name] || paths.circle}
    </svg>
  );
}
export function Link({ to, children, ...props }) {
  const { go } = useSite();
  return (
    <a
      href={publicPath(to)}
      {...props}
      onClick={(e) => {
        props.onClick?.(e);
        if (
          e.defaultPrevented ||
          e.button !== 0 ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          props.target
        )
          return;
        e.preventDefault();
        go(to);
      }}
    >
      {children}
    </a>
  );
}
export async function api(path, options = {}) {
  if (staticMode()) return staticApi(path, options);
  const { body, ...rest } = options;
  const payload =
    body ?? (rest.method && rest.method !== "GET" ? {} : undefined);
  const res = await fetch(path, {
    credentials: "same-origin",
    ...rest,
    headers: {
      ...(payload ? { "Content-Type": "application/json" } : {}),
      ...rest.headers,
    },
    ...(payload !== undefined ? { body: JSON.stringify(payload) } : {}),
  });
  let data;
  try {
    data = await res.json();
  } catch {
    data = { error: "服务返回了无法读取的响应" };
  }
  if (!res.ok) throw Error(data.error || `请求失败 ${res.status}`);
  return data;
}
export function useData(path, initial = []) {
  const activePath = useRef(path);
  activePath.current = path;
  const [resource, setResource] = useState(() => ({
    path,
    data: initial,
    error: "",
    loading: true,
  }));
  async function refresh() {
    const expected = path;
    setResource((v) => ({
      path: expected,
      data: v.path === expected ? v.data : initial,
      error: "",
      loading: true,
    }));
    try {
      const value = await api(expected);
      if (activePath.current === expected)
        setResource({ path: expected, data: value, error: "", loading: false });
    } catch (e) {
      if (activePath.current === expected)
        setResource({
          path: expected,
          data: initial,
          error: e.message,
          loading: false,
        });
    }
  }
  useEffect(() => {
    let ignore = false;
    setResource({ path, data: initial, error: "", loading: true });
    api(path)
      .then((data) => {
        if (!ignore) setResource({ path, data, error: "", loading: false });
      })
      .catch((e) => {
        if (!ignore)
          setResource({
            path,
            data: initial,
            error: e.message,
            loading: false,
          });
      });
    return () => {
      ignore = true;
    };
  }, [path]);
  const visible =
    resource.path === path
      ? resource
      : { path, data: initial, error: "", loading: true };
  return {
    ...visible,
    refresh,
    setData: (value) =>
      setResource((v) => ({
        ...v,
        data: typeof value === "function" ? value(v.data) : value,
      })),
  };
}
export function Empty({ title = "这里还没有内容", children }) {
  return (
    <div className="empty">
      <span className="empty-mark">∅</span>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
    </div>
  );
}
export function Notice({ children, error = false }) {
  return children ? (
    <p
      className={error ? "notice error" : "notice"}
      role={error ? "alert" : "status"}
    >
      {children}
    </p>
  ) : null;
}
export function PageHead({ label, title, children }) {
  return (
    <header className="page-head">
      {label && <p className="page-label">{label}</p>}
      <h1>{title}</h1>
      {children && <p className="page-intro">{children}</p>}
    </header>
  );
}
function WorldSwitch() {
  const { route, lang } = useSite(),
    w = route.world;
  return (
    <div
      className="world-switch"
      role="group"
      aria-label={lang === "en" ? "Switch worlds" : "世界切换"}
    >
      {Object.keys(names).map((key, i) => (
        <Link
          key={key}
          to={`/${key}`}
          className={key === w ? "world-symbol selected" : "world-symbol"}
          aria-label={`${lang === "en" ? "Enter " : "进入"}${names[key]}`}
          title={names[key]}
          aria-current={key === w ? "page" : undefined}
        >
          <Icon name={["circle", "wave", "triangle", "diamond"][i]} size={19} />
        </Link>
      ))}
    </div>
  );
}
export function Header({ minimal = false }) {
  const { route, lang, setLang } = useSite();
  const [open, setOpen] = useState(false);
  const w = route.world;
  useEffect(() => setOpen(false), [route]);
  const links = headerLinks[w];
  if (minimal)
    return (
      <header className="site-header space-header">
        <WorldSwitch />
      </header>
    );
  return (
    <header className="site-header">
      <Link to={`/${w}`} className="world-brand">
        {names[w]}
      </Link>
      <nav
        hidden={minimal}
        className={open ? "main-nav open" : "main-nav"}
        aria-label={lang === "en" ? "Site navigation" : "站内导航"}
      >
        {links.map(({ page: p, zh, en }) => (
          <Link
            key={p}
            to={`/${w}/${p}`}
            onClick={(e) => {
              if (w === "summer" && route.page === "home" && p === "about") {
                e.preventDefault();
                dispatchEvent(new Event("lx-summer-about"));
              }
            }}
          >
            {lang === "en" ? en : zh}
          </Link>
        ))}
        <Link className="mobile-search-link" to={`/${w}/search`}>
          {lang === "en" ? "Search" : "搜索"}
        </Link>
      </nav>
      <div className="header-controls">
        <Link
          hidden={minimal}
          to={`/${w}/search`}
          className="icon-button search-button"
          aria-label={lang === "en" ? "Search" : "搜索"}
        >
          <Icon name="search" size={17} />
        </Link>
        <button
          className="language-button"
          onClick={() => setLang(lang === "zh" ? "en" : "zh")}
          aria-label={lang === "en" ? "Switch language" : "切换中英文"}
        >
          {lang === "zh" ? "EN" : "中"}
        </button>
        <WorldSwitch />
        <button
          hidden={minimal}
          className="icon-button menu-button"
          aria-label={lang === "en" ? "Open navigation" : "展开导航"}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <Icon name="menu" />
        </button>
      </div>
    </header>
  );
}
export function Footer() {
  const { route, lang } = useSite(),
    w = route.world;
  return (
    <footer className="site-footer">
      <span>
        陆循 <span className="footer-domain">LuXun</span>
      </span>
      <nav aria-label={lang === "en" ? "Footer" : "页脚"}>
        {footerLinks(w).map(({ page: p, zh, en }) =>
          p === "rss" ? (
            <a key={p} href={publicPath(`/rss/${w}.xml`)}>
              RSS
            </a>
          ) : (
            <Link key={p} to={`/${w}/${p}`}>
              {lang === "en" ? en : zh}
            </Link>
          ),
        )}
      </nav>
    </footer>
  );
}
export function Music() {
  const { route, media, lang } = useSite(),
    audio = useRef(null),
    [expanded, setExpanded] = useState(false),
    [playing, setPlaying] = useState(false),
    [muted, setMuted] = useState(
      () => localStorage.getItem("lx-muted") === "1",
    ),
    [progress, setProgress] = useState(0),
    [duration, setDuration] = useState(0),
    [volume, setVolume] = useState(() =>
      Math.min(
        1,
        Math.max(0, Number(localStorage.getItem("lx-volume") || ".45") || 0),
      ),
    ),
    [blocked, setBlocked] = useState(false),
    current = useRef(""),
    volumeRef = useRef(volume),
    pausedBySecret = useRef(false),
    pausedByRecord = useRef(false),
    secretActive = useRef(false),
    secretFade = useRef(null),
    playbackState = useRef({});
  volumeRef.current = volume;
  const track = media[route.world]?.music?.[0];
  playbackState.current = { track, muted };
  useEffect(() => {
    const a = audio.current;
    const fade = (target, done) => {
      cancelAnimationFrame(secretFade.current);
      const initial = a.volume, start = performance.now();
      const step = now => {
        const ratio = Math.min(1, (now - start) / 320);
        a.volume = Math.max(0, Math.min(1, initial + (target - initial) * ratio));
        if (ratio < 1) secretFade.current = requestAnimationFrame(step);
        else done?.();
      };
      secretFade.current = requestAnimationFrame(step);
    };
    const duck = event => {
      secretActive.current = Boolean(event.detail?.active);
      if (secretActive.current) {
        if (!a.paused) {
          pausedBySecret.current = true;
          fade(0, () => a.pause());
        }
      } else if (pausedBySecret.current) {
        pausedBySecret.current = false;
        cancelAnimationFrame(secretFade.current);
        if (playbackState.current.track && !playbackState.current.muted && !pausedByRecord.current) {
          a.volume = 0;
          a.play().then(() => {
            if (!secretActive.current) fade(volumeRef.current);
          }).catch(() => setBlocked(true));
        }
      }
    };
    const pauseForRecord = () => {
      pausedByRecord.current = true;
      pausedBySecret.current = false;
      if (!a.paused) fade(0, () => { a.pause(); setPlaying(false); });
    };
    window.addEventListener('lx-pause-bgm', pauseForRecord);
    window.addEventListener('lx-secret-audio', duck);
    return () => {
      window.removeEventListener('lx-secret-audio', duck);
      window.removeEventListener('lx-pause-bgm', pauseForRecord);
      cancelAnimationFrame(secretFade.current);
    };
  }, []);
  useEffect(() => {
    const a = audio.current;
    let disposed = false,
      timer;
    async function change() {
      let v = a.volume;
      for (let i = 0; i < 8 && !disposed; i++) {
        a.volume = Math.max(0, v * (1 - i / 7));
        await new Promise((r) => {
          timer = setTimeout(r, 45);
        });
      }
      if (disposed) return;
      a.pause();
      setPlaying(false);
      setProgress(0);
      if (!track) {
        a.removeAttribute("src");
        a.load();
        current.current = "";
        return;
      }
      pausedBySecret.current = false;
      a.src = track.src;
      current.current = track.src;
      a.load();
      a.volume = 0;
      if (pausedByRecord.current) return;
      if (secretActive.current) { pausedBySecret.current = true; return; }
      try {
        await a.play();
        setBlocked(false);
      } catch {
        setBlocked(true);
      }
      for (let i = 0; i < 8 && !disposed && !secretActive.current && !pausedByRecord.current; i++) {
        a.volume = ((i + 1) / 8) * volumeRef.current;
        await new Promise((r) => {
          timer = setTimeout(r, 50);
        });
      }
    }
    change();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [track?.src]);
  useEffect(() => {
    audio.current.muted = muted;
    localStorage.setItem("lx-muted", muted ? "1" : "0");
  }, [muted]);
  useEffect(() => {
    if (!secretActive.current) audio.current.volume = volume;
    localStorage.setItem("lx-volume", volume);
  }, [volume]);
  async function toggle() {
    const a = audio.current;
    if (!track || secretActive.current) return;
    if (a.paused) {
      pausedByRecord.current = false;
      a.volume = volumeRef.current;
      try {
        await a.play();
        setBlocked(false);
      } catch {
        setBlocked(true);
      }
    } else a.pause();
  }
  useEffect(() => {
    const start = () => {
      if (
        !secretActive.current &&
        !pausedByRecord.current &&
        audio.current?.paused &&
        current.current &&
        localStorage.getItem("lx-muted") !== "1"
      )
        audio.current
          .play()
          .then(() => setBlocked(false))
          .catch(() => {});
    };
    document.addEventListener("pointerdown", start, { once: true });
    return () => document.removeEventListener("pointerdown", start);
  }, []);
  return (
    <aside
      style={{ display: track ? undefined : "none" }}
      className={`music-player ${expanded ? "expanded" : ""}`}
      aria-label={lang === "en" ? "Background music" : "背景音乐"}
    >
      <audio
        ref={audio}
        loop
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setProgress(e.target.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.target.duration || 0)}
      />
      <button
        className="music-disc"
        onClick={() => setExpanded(!expanded)}
        aria-label={
          expanded
            ? lang === "en"
              ? "Collapse player"
              : "收起播放器"
            : lang === "en"
              ? "Expand player"
              : "展开播放器"
        }
      >
        <span className={playing ? "disc spinning" : "disc"}>
          <span />
        </span>
      </button>
      {playing && <span className="music-wave" aria-hidden="true"><i/><i/><i/><i/></span>}
      {expanded && (
        <div className="music-details">
          <strong>{track?.title}</strong>
          {track ? (
            <>
              <div className="music-actions">
                <button
                  className="icon-button"
                  aria-label={
                    playing
                      ? lang === "en"
                        ? "Pause music"
                        : "暂停音乐"
                      : lang === "en"
                        ? "Play music"
                        : "播放音乐"
                  }
                  onClick={toggle}
                >
                  <Icon name={playing ? "pause" : "play"} size={17} />
                </button>
                <input
                  aria-label={lang === "en" ? "Music progress" : "音乐进度"}
                  type="range"
                  min="0"
                  max={duration || 1}
                  value={Math.min(progress, duration || 1)}
                  onChange={(e) => {
                    audio.current.currentTime = Number(e.target.value);
                  }}
                />
                <button
                  className="icon-button"
                  aria-label={
                    muted
                      ? lang === "en"
                        ? "Unmute"
                        : "取消静音"
                      : lang === "en"
                        ? "Mute"
                        : "静音"
                  }
                  onClick={() => setMuted(!muted)}
                >
                  <Icon name={muted ? "mute" : "sound"} size={17} />
                </button>
              </div>
              <label className="volume-control">
                {lang === "en" ? "Volume" : "音量"}
                <input
                  aria-label={lang === "en" ? "Volume" : "音量"}
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                />
              </label>
              {blocked && (
                <small>
                  {lang === "en"
                    ? "Press play to start the soundtrack"
                    : "点击播放，开启这个世界的声音"}
                </small>
              )}
            </>
          ) : (
            <small>
              {lang === "en"
                ? "Quiet for now, until the next song."
                : "保留安静，等待下一首歌。"}
            </small>
          )}
        </div>
      )}
    </aside>
  );
}
