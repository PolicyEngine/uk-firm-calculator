import { PolicyEngineShell } from "@policyengine/ui-kit/layout";
import "@policyengine/ui-kit/styles.css";
import localFont from "next/font/local";
import SiteFooter from "../src/components/SiteFooter";
import { SITE_HEADER_STYLES, SITE_NAV_ITEMS } from "../src/utils/siteNav";

import "./globals.css";
// The PolicyEngine tokens (--pe-color-* and the rest), bundled with the
// page, as on the Autumn Budget 2026 dashboard.
import "@policyengine/ui-kit/legacy/tokens.css";
import "./fonts.css";
import "./siteHeader.css";

// Inter, committed with the page (fonts/: the variable face, Latin subset;
// SIL Open Font License in fonts/OFL.txt), so no font is fetched from a
// third party.
const inter = localFont({
  src: "./fonts/inter-latin-variable.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-inter",
  adjustFontFallback: "Arial",
});

// Pre-release title and robots noindex until the release switch
// (src/lib/release.mjs) is set at G4 on the day.
export const metadata = {
  title: "UK firm calculator 2027-28 | PolicyEngine (local prototype)",
  description: "How illustrative tax policies change a UK firm's taxes in 2027-28, on PolicyEngine UK's draft firm rules.",
  robots: { index: false, follow: false },
};

export const viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    // The inline script marks a link to a view on <html> before hydration
    <html lang="en-GB" className={inter.variable} suppressHydrationWarning>
      <body>
        <PolicyEngineShell
          country="uk"
          showFooter={false}
          headerProps={{ navItems: SITE_NAV_ITEMS, styles: SITE_HEADER_STYLES }}
        >
          {children}
          <SiteFooter />
        </PolicyEngineShell>
      </body>
    </html>
  );
}
