"use client"

import { useState } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { retryUnlessAuthRejected } from "@/lib/query-retry"
import { ReactQueryDevtools } from "@tanstack/react-query-devtools"
import { SessionProvider } from "next-auth/react"
import { ThemeProvider } from "@/components/theme-provider"
import AuthSessionBridge from "@/providers/AuthSessionBridge"
import { Toaster } from "sonner"

export default function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 1000 * 60 * 2, // 2 min
            /*
             * NEVER RETRY AN AUTH REJECTION.
             *
             * A 401 has already been through apiClient's single
             * refresh attempt by the time it reaches here — the
             * interceptor tries `refreshAccessToken` once, guarded
             * by `_retry`, before it throws. Retrying the query
             * cannot produce a different answer; it just re-runs
             * the same refused refresh.
             *
             * This was costing four requests per failure, not one:
             * `retry` sat commented out, so queries took react-
             * query's default of 3. On a POLLING query — the bell
             * reads notifications every MESSAGES_POLL_MS from every
             * screen — a lapsed session produced four 401s and four
             * refused refreshes per tick, for as long as the tab
             * stayed open.
             *
             * Everything else keeps the default count, so this
             * narrows the retry predicate rather than turning
             * retries off: a flaky network still gets its three.
             */
            retry: retryUnlessAuthRejected,
            refetchOnWindowFocus: false,
          },
          mutations: {
            retry: 0,
          },
        },
      })
  )

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <SessionProvider>
        <AuthSessionBridge>
          <QueryClientProvider client={queryClient}>
            {children}
            <Toaster
              position="top-right"
              toastOptions={{
                classNames: {
                  toast:
                    "bg-card border border-border text-card-foreground shadow-lg rounded-xl",
                  title: "text-sm font-semibold",
                  description: "text-xs text-muted-foreground",
                  success: "!border-[oklch(0.8_0.1_165/0.5)]",
                  error: "!border-destructive",
                },
              }}
            />
            {process.env.NODE_ENV === "development" && (
              <ReactQueryDevtools initialIsOpen={false} />
            )}
          </QueryClientProvider>
        </AuthSessionBridge>
      </SessionProvider>
    </ThemeProvider>
  )
}
