import { Href, router } from "expo-router";

/** Close a screen. After a refresh or a direct link there is nothing to go back to, so open Today (or `to`). */
export function leave(to: Href = "/") {
  if (router.canGoBack()) router.back();
  else router.replace(to);
}
