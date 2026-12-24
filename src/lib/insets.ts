import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Top padding for a full-screen layout, measured from the real status-bar area
 * instead of guessed. `designed` is the padding the screen was drawn with on a
 * phone whose top inset is about 50 pt; smaller iPhones get less, Dynamic Island
 * phones get a little more.
 */
export function useTopPad(designed: number) {
  const { top } = useSafeAreaInsets();
  return Math.max(top, 20) + designed - 50;
}
