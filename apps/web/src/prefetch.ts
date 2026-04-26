const prefetchTargets = [
  () => import("./pages/missions/missions-list.js"),
  () => import("./pages/missions/board.js"),
  () => import("./pages/organisations/orgchart.js"),
  () => import("./pages/activity/activity-heatmap-page.js"),
  () => import("./pages/dashboard/analytics.js"),
];

let prefetched = false;

export function prefetchCriticalRoutes() {
  if (prefetched) return;
  prefetched = true;

  const run = () => {
    for (const load of prefetchTargets) {
      load().catch(() => {});
    }
  };

  if ("requestIdleCallback" in window) {
    requestIdleCallback(run, { timeout: 4000 });
  } else {
    setTimeout(run, 2000);
  }
}
