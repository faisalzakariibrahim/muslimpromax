/**
 * The Today backdrop: a short silent loop of the Kaaba under the colours of
 * the current prayer. The still picture shows until the video is ready, when
 * it can't play, and always for people who reduce motion.
 */
import { useCallback } from "react";
import { Image, StyleSheet, useWindowDimensions, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useVideoPlayer, VideoView } from "expo-video";
import { useFocusEffect } from "expo-router";
import { useReducedMotion } from "react-native-reanimated";
import type { PrayerName } from "./prayerTimes";
import { VIDEO_TINT } from "./skin";

// Cut from the clip the owner supplied, 16243383_3840_2160_60fps.mp4.
const CLIPS = {
  tall: { still: require("../../assets/video/kaaba-tall.jpg"), video: require("../../assets/video/kaaba-tall.mp4") },
  wide: { still: require("../../assets/video/kaaba-wide.jpg"), video: require("../../assets/video/kaaba-wide.mp4") },
};

function Loop({ source }: { source: number }) {
  const player = useVideoPlayer(source, (p) => {
    p.loop = true;
    p.muted = true;
    // The phone can still go to sleep on this screen.
    p.keepScreenOnWhilePlaying = false;
    // Never pauses the user's own music or a playing adhan.
    p.audioMixingMode = "mixWithOthers";
  });
  // Plays only while Today is in front, to save battery.
  useFocusEffect(
    useCallback(() => {
      player.play();
      return () => {
        // Leaving for good releases the player before this runs.
        try {
          player.pause();
        } catch {}
      };
    }, [player])
  );
  return (
    <VideoView
      player={player}
      style={s.media}
      contentFit="cover"
      nativeControls={false}
      playsInline
    />
  );
}

export function KaabaSky({ prayer }: { prayer: PrayerName }) {
  const { width, height } = useWindowDimensions();
  const still = useReducedMotion();
  const shape = width > height * 0.75 ? "wide" : "tall";
  const clip = CLIPS[shape];
  const tint = VIDEO_TINT[prayer];
  return (
    <View style={s.fill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image source={clip.still} style={s.media} resizeMode="cover" />
      {!still && <Loop key={shape} source={clip.video} />}
      <LinearGradient
        colors={tint.map((t) => t.color) as unknown as [string, string, ...string[]]}
        locations={tint.map((t) => t.offset) as unknown as [number, number, ...number[]]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

const s = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, overflow: "hidden", pointerEvents: "none" },
  // Browsers ignore the edges and use the file's own size, so set it outright.
  media: { ...StyleSheet.absoluteFill, width: "100%", height: "100%" },
});
