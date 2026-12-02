#!/bin/sh
# Вклеивает трек в видео сторис: sh promo/music/mux.sh tech phonk → promo/build/story/warden-story-<трек>.mp4
set -e
cd "$(dirname "$0")/../build"
for v in "$@"; do
  ffmpeg -v error -y -i story/warden-story.mp4 -i "music/$v.wav" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -ar 48000 \
    -shortest -movflags +faststart "story/warden-story-$v.mp4"
  echo "story/warden-story-$v.mp4"
done
