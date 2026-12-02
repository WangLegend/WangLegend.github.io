import { spaceArtwork, pageArtwork } from "./space-scenes.mjs";
import { artworkStyle } from "./Artwork.jsx";
import { isSpace } from "../../src/route-policy.mjs";
import AutumnSecret from "./AutumnSecret.jsx";
import { publicPath, routePath, publicMedia } from "./static.mjs";
import { storage as localStorage } from "./storage.mjs";
import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  lazy,
  Suspense,
} from "react";
import { chooseWorld, parseRoute } from "./domain.mjs";
import { SiteContext, Header, Footer, Music, names } from "./ui.jsx";
import Home from "./Homes.jsx";
const PublicPage = lazy(() => import("./Pages.jsx"));
const Admin = lazy(() => import("./Admin.jsx"));
function initialRoute() {
  if (routePath(location.pathname) === "/") {
    let p;
    try {
      p = localStorage.getItem("lx-world");
    } catch {}
    const w = chooseWorld(p);
    try {
      localStorage.setItem("lx-world", w);
    } catch {}
    return parseRoute("/" + w + location.search);
  }
  return parseRoute(routePath(location.pathname + location.search));
}
export default function App() {
  const [route, setRoute] = useState(initialRoute),
    [media, setMedia] = useState({}),
    [lang, setLanguage] = useState(() =>
      (new URLSearchParams(location.search).get("lang") ||
        localStorage.getItem("lx-language")) === "en"
        ? "en"
        : "zh",
    ),
    [transition, setTransition] = useState(null),
    [loading, setLoading] = useState(true);
  const timer = useRef(),
    routeRef = useRef(route);
  routeRef.current = route;
  const dirty = useRef(false),
    discardDraft = useRef(null);
  const [leaveDialog, setLeaveDialog] = useState(null);
  const confirmLeave = useCallback(
    () =>
      !dirty.current
        ? Promise.resolve(true)
        : new Promise((resolve) => setLeaveDialog({ resolve })),
    [],
  );
  function leaveChoice(choice) {
    if (choice === "discard") discardDraft.current?.();
    if (choice !== "cancel") dirty.current = false;
    leaveDialog.resolve(choice !== "cancel");
    setLeaveDialog(null);
  }
  useEffect(() => {
    fetch(publicPath("/media.json"), { cache: "no-cache" })
      .then((r) => r.json())
      .then((value) => setMedia(publicMedia(value)))
      .catch(() => {})
      .finally(() => setLoading(false));
    return () => clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.world = route.world;
    document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
    document.title = `${names[route.world]} — 陆循`;
  }, [route, lang]);
  const go = useCallback(
    async (path, { pop = false } = {}) => {
      if (!(await confirmLeave())) {
        if (pop)
          history.pushState(
            {},
            "",
            publicPath(
              `/${routeRef.current.world}/${routeRef.current.page === "home" ? "" : routeRef.current.page}${routeRef.current.slug ? "/" + routeRef.current.slug : ""}`,
            ),
          );
        return;
      }
      const u = new URL(routePath(path), location.origin);
      if (!u.searchParams.has("lang") && lang === "en")
        u.searchParams.set("lang", "en");
      const next = parseRoute(u.pathname + u.search);
      const prev = routeRef.current;
      if (next.world !== prev.world) {
        setTransition(next.world);
        try {
          localStorage.setItem("lx-world", next.world);
        } catch {}
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setTransition(null), 680);
      }
      if (!pop) {
        history.replaceState(
          { ...history.state, scrollY: scrollY },
          "",
          location.href,
        );
        history.pushState({}, "", publicPath(u.pathname + u.search));
      }
      setRoute(next);
      dirty.current = false;
      window.scrollTo({
        top: pop ? history.state?.scrollY || 0 : 0,
        behavior: "instant",
      });
    },
    [lang, confirmLeave],
  );
  useEffect(() => {
    const pop = () => go(location.pathname + location.search, { pop: true });
    addEventListener("popstate", pop);
    return () => removeEventListener("popstate", pop);
  }, [go]);
  useEffect(() => {
    const shortcut = (event) => {
      const target = event.target;
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k' ||
          target?.closest?.('input, textarea, select') || target?.isContentEditable ||
          document.querySelector('[role="dialog"][aria-modal="true"], dialog[open]')) return;
      event.preventDefault();
      go('/' + routeRef.current.world + '/search');
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [go]);
  const setLang = (l) => {
    setLanguage(l);
    localStorage.setItem("lx-language", l);
    const u = new URL(location.href);
    u.searchParams.set("lang", l);
    history.replaceState(history.state, "", u);
    setRoute((r) => ({ ...r, lang: l }));
  };
  useEffect(() => {
    const warn = (e) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, []);
  const space = isSpace(route.world, route.page),
    pageImage = pageArtwork(route, media),
    spaceImage = space ? spaceArtwork(route.world, media) : pageImage;
  const context = {
    route,
    media,
    lang,
    setLang,
    go,
    confirmLeave,
    setDirty: (v, onDiscard) => {
      dirty.current = v;
      discardDraft.current = onDiscard || null;
    },
  };
  return (
    <SiteContext.Provider value={context}>
      <a className="skip-link" href="#main">
        {lang === "en" ? "Skip to content" : "跳至正文"}
      </a>
      <div
        className={`site-shell world-${route.world} page-${route.page} ${space ? "is-space" : pageImage ? "is-illustrated" : ""}`}
        style={space || pageImage ? artworkStyle(spaceImage?.src) : undefined}
      >
        <Header minimal={isSpace(route.world, route.page)} />
        <main
          id="main"
          key={`${route.world}/${route.page}/${route.slug || ""}`}
          tabIndex="-1"
        >
          <Suspense
            fallback={
              <div
                className="content-width"
                role="status"
                style={{ padding: "80px 0" }}
              >
                {lang === "en" ? "Opening this page…" : "正在打开这一页…"}
              </div>
            }
          >
            {route.page === "home" ? (
              <Home />
            ) : route.page === "admin" ? (
              <Admin />
            ) : (
              <PublicPage />
            )}
          </Suspense>
        </main>
        {route.page !== "home" && !isSpace(route.world, route.page) && (
          <Footer />
        )}
        {!isSpace(route.world, route.page) && <Music />}
        <AutumnSecret />
        {leaveDialog && (
          <div className="draft-modal-backdrop">
            <section
              className="draft-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="draft-title"
            >
              <h2 id="draft-title">
                {lang === "en"
                  ? "Keep your draft before leaving."
                  : "离开前，安放一下草稿。"}
              </h2>
              <p>
                {lang === "en"
                  ? "Keep leaves this draft in the current browser. Discard removes only the local draft; saved server content stays."
                  : "保留会将未提交的内容留在当前浏览器。放弃将移除本机草稿；服务器已保存的内容不受影响。"}
              </p>
              <div className="form-actions">
                <button
                  autoFocus
                  className="button primary"
                  onClick={() => leaveChoice("keep")}
                >
                  {lang === "en" ? "Keep and leave" : "保留并离开"}
                </button>
                <button
                  className="button"
                  onClick={() => leaveChoice("discard")}
                >
                  {lang === "en" ? "Discard draft" : "放弃草稿"}
                </button>
                <button
                  className="text-button"
                  onClick={() => leaveChoice("cancel")}
                >
                  {lang === "en" ? "Keep editing" : "继续编辑"}
                </button>
              </div>
            </section>
          </div>
        )}
        {(loading || transition) && (
          <div
            className={`world-curtain curtain-${transition || route.world} ${loading ? "is-loading" : ""}`}
            role="status"
            aria-live="polite"
          >
            <div className="curtain-symbol">
              <span />
              <span />
              <span />
              <span />
            </div>
            <span>{names[transition || route.world]}</span>
            <small>
              {loading
                ? lang === "en"
                  ? "Opening this world"
                  : "正在打开这个世界"
                : lang === "en"
                  ? "A different world awaits"
                  : "世界正在轻轻转换"}
            </small>
          </div>
        )}
      </div>
    </SiteContext.Provider>
  );
}
