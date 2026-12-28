export const alumniKeys = {
  all: ["alumni"] as const,

  requestQueue: () => [...alumniKeys.all, "request-queue"] as const,

  events: () => [...alumniKeys.all, "events"] as const,

  settings: () => [...alumniKeys.all, "settings"] as const,
}
