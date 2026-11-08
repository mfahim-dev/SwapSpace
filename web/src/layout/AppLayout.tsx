import { useEffect, useRef } from "react";
import { Outlet, useLocation } from "react-router";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

// Header + page + footer. On every page change, keyboard and screen-reader focus moves
// to the start of the new content (otherwise it stays on the link that was clicked,
// and a screen-reader user wouldn't know the page changed).
export function AppLayout() {
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    mainRef.current?.focus();
    window.scrollTo?.(0, 0);
  }, [pathname]);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <SiteHeader />
      <main
        id="main"
        className="site-main"
        tabIndex={-1}
        ref={mainRef}
        style={{ outline: "none" }}
      >
        <Outlet />
      </main>
      <SiteFooter />
    </>
  );
}
