# Ramadan ad: generate the shots with Wan 2.2 (free, open source)

Six vertical (9:16) shots of about 5 seconds each, from `shots.txt`, made with
[Wan 2.2](https://github.com/Wan-Video/Wan2.2) by Alibaba (Apache 2.0: commercial use allowed).
Wan makes silent video: add the voiceover, music and real app screen recordings in the edit.

## 1. Rent a GPU (you need an NVIDIA card; a Mac won't work)
On RunPod (or Vast.ai), create a pod:
- **GPU:** RTX 4090 (24 GB) for `MODEL=5b`, or A100/H100 80 GB for `MODEL=a14b` (better quality)
- **Template:** an official PyTorch template (PyTorch 2.4 or newer)
- **Volume:** at least 100 GB mounted at `/workspace` (model weights are tens of GB)

## 2. Run it (in the pod's terminal)
```bash
cd /workspace && git clone https://github.com/faisalzakariibrahim/muslimpromax.git
cd muslimpromax && git checkout claude/sdk-57-upgrade
bash marketing/ramadan-ad/make_ramadan_ad.sh
```
Options:
- `MODEL=a14b bash …` for the higher-quality model (80 GB GPU)
- `VARIANTS=2 bash …` makes two takes of every shot so you can pick the best
- `ONLY=03-dhikr bash …` redoes a single shot
- Re-running skips shots that are already done, so a disconnect loses nothing.

The first run installs and downloads (about 10–30 min); each shot then takes a few minutes.

## 3. Download the clips
Files land in `marketing/ramadan-ad/out/` (`01-suhoor-take1.mp4` …) plus `preview.mp4`
(all first takes joined). Download them from the pod's file browser, then **stop the pod**
so it stops billing.

## 4. Edit
Assemble in Runway, CapCut or iMovie: voiceover (the app's Brian/Sarah voices), soft music,
subtitles, and real screen recordings of Today's Ramadan card, the Tasbih and the Circle feed
over the phone shots. End card: app icon, "MuslimProMax · Ramadan mode", "Free to download".

Don't let the model draw app screens or text; it garbles them. Overlay the real thing.
