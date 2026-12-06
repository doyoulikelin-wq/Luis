#!/bin/sh
set -eu
source_dir="$SRCROOT/../"
target_dir="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/PlayerAssets/"
mkdir -p "$target_dir"
/usr/bin/rsync -rt --delete-excluded --prune-empty-dirs \
  --include='/start-page.js' --include='/touch.mjs' \
  --include='/skeletal-player/' --include='/skeletal-player/index.html' \
  --include='/skeletal-player/player.css' --include='/skeletal-player/player.mjs' \
  --include='/skeletal-player/vtuber-motion.mjs' --include='/skeletal-player/gesture.mjs' --include='/skeletal-player/motion-response.mjs' \
  --include='/skeletal-player/gpu-renderer.mjs' --include='/skeletal-player/renderer.mjs' --include='/skeletal-player/rig.mjs' \
  --include='/skeletal-player/body-rig.mjs' --include='/skeletal-player/body-renderer.mjs' \
  --include='/skeletal-player/expression.mjs' --include='/skeletal-player/hair-motion.mjs' \
  --include='/skeletal-player/reaction-comparison.mp4' --include='/skeletal-player/reaction-poster.jpg' \
  --include='/skeletal-player/parts/' --include='/skeletal-player/parts/index.html' --include='/skeletal-player/parts/parts.css' \
  --include='/skeletal-player/parts/player.mjs' --include='/skeletal-player/parts/motion.mjs' --include='/skeletal-player/parts/renderer.mjs' \
  --include='/skeletal-player/parts/direct.mjs' --include='/skeletal-player/parts/face.mjs' --include='/skeletal-player/parts/idle.mjs' \
  --include='/skeletal-player/parts/assets/***' --include='/skeletal-player/parts/parts-board.jpg' --include='/skeletal-player/parts/gestures.mp4' \
  --include='/skeletal-player/parts/face-sweep.mp4' \
  --include='/skeletal-player/reference-skin/' --exclude='/skeletal-player/reference-skin/source.png' \
  --include='/skeletal-player/reference-skin/*.png' --include='/examples/' --include='/examples/apricot/' \
  --include='/examples/apricot/character.json' --include='/examples/apricot/layers/' \
  --include='/examples/apricot/layers/manifest.json' --include='/examples/apricot/layers/weight-*.png' \
  --filter='P /fullbody-vtuber/***' --exclude='*' "$source_dir" "$target_dir"

# This sibling route keeps its complete, offline runtime in player/.
fullbody_source="$SRCROOT/../../fullbody-vtuber/player/"
test -s "${fullbody_source}index.html"
/usr/bin/rsync -rt --delete --exclude='.DS_Store' "$fullbody_source" "${target_dir}fullbody-vtuber/"

# Retain the test-only accessibility observer only in Debug products.
probe="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/gesture-probe.js"
if [ "${CONFIGURATION:-}" = Debug ] && [ -f "$SRCROOT/UITests/gesture-probe.js" ]; then
  /bin/cp "$SRCROOT/UITests/gesture-probe.js" "$probe"
elif [ -f "$probe" ]; then
  /bin/rm "$probe"
fi
