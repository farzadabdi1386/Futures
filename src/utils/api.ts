/**
 * Utility for API routing and mobile optimization.
 * Detects if the app is running in a local environment or native webview/container (Android/Capacitor),
 * and dynamically rewrites relative API paths to the live Cloud Run server URL.
 */
export function getApiUrl(path: string): string {
  if (typeof window === "undefined") {
    return path;
  }

  // Detect Android WebView / local file / Capacitor context
  const isWebview =
    window.location.protocol === "file:" ||
    window.location.hostname === "" ||
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname === "10.0.2.2" || // Android Emulator localhost bridge
    window.location.pathname.includes("android_asset") ||
    !window.location.hostname.includes("run.app"); // Running off the production domain

  if (isWebview) {
    // 1. Check if the user has defined a custom server URL in local storage
    let customUrl = localStorage.getItem("custom_server_url");
    if (customUrl && customUrl.includes("ais-pre-")) {
      customUrl = customUrl.replace("ais-pre-", "ais-dev-");
      localStorage.setItem("custom_server_url", customUrl);
    }

    if (customUrl && customUrl.trim() !== "") {
      const sanitized = customUrl.trim().replace(/\/$/, ""); // Strip trailing slash
      return `${sanitized}${path}`;
    }

    // 2. Default fallback pointer (Development App URL pointing to the active dev container running the Express server)
    const serverBaseUrl = "https://ais-dev-ihkccyetaisoikgle7i4d7-408675064979.europe-west1.run.app";
    return `${serverBaseUrl}${path}`;
  }

  return path;
}
