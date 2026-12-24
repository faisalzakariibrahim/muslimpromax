/** Why the camera can't be used, and what to tell the person about it. */
export type CameraProblem = "blocked" | "missing" | "busy" | "unsupported";
export type CameraHelp = { title: string; body: string; label: string; action: "retry" | "settings" };

type Nav = { mediaDevices?: { getUserMedia?: (c: MediaStreamConstraints) => Promise<MediaStream> } };

/**
 * Asks a browser for the camera and says what happened. The camera library
 * reports every failure as "denied", which can't tell a blocked camera from a
 * computer that has none.
 */
export async function openWebCamera(nav: Nav): Promise<"ok" | CameraProblem> {
  if (!nav.mediaDevices?.getUserMedia) return "unsupported";
  try {
    const stream = await nav.mediaDevices.getUserMedia({ video: true });
    stream.getTracks().forEach((t) => t.stop());
    return "ok";
  } catch (e) {
    const name = (e as { name?: string })?.name;
    if (name === "NotAllowedError" || name === "SecurityError") return "blocked";
    if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
    return "busy";
  }
}

export function cameraHelp(problem: CameraProblem, os: string): CameraHelp {
  if (problem === "blocked") {
    return os === "web"
      ? {
          title: "Your camera is blocked",
          body: "This browser isn't letting MuslimProMax use the camera. Tap the icon beside the address bar, set Camera to Allow, then try again.",
          label: "Try again",
          action: "retry",
        }
      : {
          title: "Your camera is off",
          body: "MuslimProMax isn't allowed to use the camera. Turn on Camera in your phone's settings, then come back here.",
          label: "Open settings",
          action: "settings",
        };
  }
  if (problem === "missing") {
    return { title: "No camera found", body: "This device doesn't seem to have a camera. Open MuslimProMax on your phone to use Proof Mode.", label: "Try again", action: "retry" };
  }
  if (problem === "unsupported") {
    return { title: "This browser can't use the camera", body: "Open MuslimProMax in Safari or Chrome to use Proof Mode.", label: "Try again", action: "retry" };
  }
  return { title: "The camera didn't start", body: "Another app may be using it. Close other apps that use the camera, then try again.", label: "Try again", action: "retry" };
}
