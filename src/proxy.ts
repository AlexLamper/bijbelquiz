import { getToken } from "next-auth/jwt"
import { NextResponse, type NextRequest } from "next/server"

import { siteUrl } from "@/config/routes"
import { appLinkTarget } from "@/lib/mobile-platform"

/**
 * Signed-out visitors to the pages below are sent to the sign-in page. This was
 * `withAuth` from next-auth/middleware, which builds that redirect from the
 * request host - correct on bijbelquiz.com and on biblequizzes.app, but wrong on
 * the prefixed languages, which are proxied: the browser was sent to the
 * deployment's own vercel.app host instead of biblequizzes.app/<lang>. `siteUrl`
 * uses the site's public base URL and the localized path, so the address bar
 * keeps showing the site the person is on.
 */
export default async function middleware(request: NextRequest) {
  // /app is the one link for bios and posts: phones go to their store, desktop
  // to "/". 307 + no-store: the target changes with the device and when the
  // Play URL is filled in, and a browser must not remember an old answer.
  if (request.nextUrl.pathname === "/app") {
    const target = appLinkTarget(
      request.headers.get("user-agent") ?? "",
      request.nextUrl.searchParams.get("toon") === "1",
    )
    if (target) {
      const res = NextResponse.redirect(target.startsWith("/") ? siteUrl(target, request.url) : target, 307)
      res.headers.set("Cache-Control", "no-store")
      return res
    }
    return NextResponse.next()
  }

  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET })
  if (token) return NextResponse.next()

  const target = siteUrl("/inloggen", request.url)
  // `nextUrl.pathname` has the basePath stripped, so on /es, /pt, /de and /fr the
  // callback has to come from the original URL or sign-in would send the person
  // to the English page of the same name.
  const original = new URL(request.url)
  target.searchParams.set("callbackUrl", original.pathname + original.search)
  return NextResponse.redirect(target)
}

// Only the pages that are meaningless without an account. Playing, browsing
// and the leaderboard are open to everybody; an account is asked for where
// there is something to keep. The pages that need one but are not listed here
// (profiel, instellingen, beoordeling) redirect themselves.
//
// The Dutch paths, not the English ones: `next.config.ts` redirects the old
// routes before the middleware ever runs, so an English entry here matched
// nothing.
//
// Not `/account-verwijderen`: it is linked from the footer and the app store
// listings, and has to explain deletion to visitors who are not signed in.
export const config = {
  matcher: [
    "/app",
    "/beheer/:path*",
    "/dashboard/:path*",
    "/premium/succes/:path*",
    // intl serves this page at its English URL; NL redirects it before this runs.
    "/premium/success/:path*"
  ]
}
