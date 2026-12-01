"""Separate a frontal, warm-haired window portrait and fit a part rig from one flat image."""

import argparse
import hashlib
import io
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageCms
from scipy import ndimage as ndi


def disk(radius):
    return cv2.getStructuringElement(
        cv2.MORPH_ELLIPSE, (2 * radius + 1, 2 * radius + 1)
    )


def grow(mask, radius):
    return cv2.dilate(mask.astype(np.uint8), disk(max(1, int(round(radius))))) != 0


def close(mask, radius):
    return (
        cv2.morphologyEx(
            mask.astype(np.uint8), cv2.MORPH_CLOSE, disk(max(1, int(round(radius))))
        )
        != 0
    )


def components(mask):
    count, labels, stats, centers = cv2.connectedComponentsWithStats(
        mask.astype(np.uint8)
    )
    return [
        (labels == i, centers[i], stats[i])
        for i in sorted(range(1, count), key=lambda j: -stats[j, 4])
        if stats[i, 4] >= max(5, mask.size * 0.00004)
    ]


def bounds(mask):
    y, x = np.where(mask)
    if not len(x):
        raise ValueError("An expected feature has no visible pixels.")
    return [int(x.min()), int(y.min()), int(x.max()) + 1, int(y.max()) + 1]


def separate(rgb):
    h, w = rgb.shape[:2]
    y, x = np.indices((h, w))
    r, g, b = rgb.astype(np.int16).transpose(2, 0, 1)
    rim = rgb[:, int(w * 0.015) : int(w * 0.05)]
    row_color = np.median(rim, axis=1).astype(np.int16)
    rail = (
        int(h * 0.82)
        + np.argmax(np.abs(np.diff(row_color.mean(axis=1)))[int(h * 0.82) :])
        + 1
    )
    difference = np.max(abs(rgb.astype(np.int16) - row_color[:, None]), axis=2)
    colored = (np.maximum.reduce([r, g, b]) - np.minimum.reduce([r, g, b])) > 6
    silhouette = ((difference > 13) & colored) | (difference > 42)
    character = components(close(silhouette, w / 440))[0][0] & grow(silhouette, 1)
    # Two large olive irises establish scale, the facial axes, and all search windows.
    olive = (
        (g > b + 15) & (r > b + 8) & (g >= 0.90 * r) & (y > 0.34 * h) & (y < 0.78 * h)
    )
    eye_seeds = sorted(components(olive)[:2], key=lambda item: item[1][0])
    if len(eye_seeds) != 2:
        raise ValueError(
            "Two visible olive irises are required for this portrait profile."
        )
    (lx, ly), (rx, ry) = [item[1] for item in eye_seeds]
    gap = rx - lx
    if not 0.12 * w < gap < 0.40 * w or abs(ly - ry) > gap * 0.18:
        raise ValueError(
            "Eye landmarks do not fit the frontal window portrait profile."
        )
    mid, ey = (lx + rx) / 2, (ly + ry) / 2
    jaw_strip = rgb[:, int(mid - gap * 0.035) : int(mid + gap * 0.035)].mean(
        axis=(1, 2)
    )
    jaw_min = int(ey + 0.72 * gap)
    jaw = jaw_min + int(np.argmax(-np.diff(jaw_strip)[jaw_min : int(ey + 1.02 * gap)]))
    skin = (r > 157) & (g > 99) & (b > 66) & (r - g < 89) & (r > g + 6) & (g > b + 2)
    face_area = (abs(x - mid) < gap * 1.05) & (y > ey - gap * 1.02) & (y <= jaw + 2)
    peach = skin & (r - g < np.where(y < ey - 0.08 * gap, 63, 88)) & ((g - b) < 48)
    face = np.zeros((h, w), bool)
    for mask, (cx, cy), stats in components(peach & face_area):
        # Hair highlights and the gold clip lie outside the forehead and temple wedges.
        if stats[4] > 0.002 * gap**2 and (
            cy > ey - 0.64 * gap or abs(cx - mid) < 0.70 * gap
        ):
            face |= mask
    face = ndi.binary_fill_holes(close(face, gap * 0.011))
    # Hands are two disconnected skin islands straddling the sill. Include their ink outlines.
    hands = {}
    for side, sign in (("Left", -1), ("Right", 1)):
        field = skin & (sign * (x - mid) > 0.34 * gap) & (y > rail - 0.35 * gap)
        seed = next(
            (
                m
                for m, center, stat in components(field)
                if abs(center[1] - rail) < 0.25 * gap and stat[4] > 0.018 * gap**2
            ),
            None,
        )
        if seed is None:
            raise ValueError(f"Missing {side.lower()} hand at the sill.")
        hands["hand" + side] = (
            grow(ndi.binary_fill_holes(close(seed, gap * 0.013)), gap * 0.017)
            & character
        )
    mouth_field = (
        (abs(x - mid) < 0.32 * gap) & (y > ey + 0.40 * gap) & (y < ey + 0.72 * gap)
    )
    mouth_ink = close(mouth_field & (r - g > 39) & (g < 199) & (r < 248), gap * 0.009)
    mouth_seed = next(
        (
            m
            for m, _, s in components(mouth_ink)
            if s[2] > 0.115 * gap and s[2] > 2 * s[3]
        ),
        None,
    )
    if mouth_seed is None:
        raise ValueError("Could not find the closed mouth stroke below the nose.")
    mouth = grow(ndi.binary_fill_holes(close(mouth_seed, 1)), gap * 0.014)
    face |= mouth
    features = {}
    outer_wings = {}
    for (side, outward), (seed, (cx, cy), _) in zip(
        (("Left", -1), ("Right", 1)), eye_seeds
    ):
        iris = ndi.binary_fill_holes(close(seed, gap * 0.011))
        # Take the dark contour around the olive paint with the iris so that a
        # sideways glance does not leave the old outline on the eye white.
        iris = grow(iris, gap * 0.014)
        u, v = (x - cx) / gap, (y - cy) / gap

        def envelope(points):
            vertices = np.rint(
                [(cx + outward * a * gap, cy + b * gap) for a, b in points]
            ).astype(np.int32)
            return cv2.fillPoly(np.zeros((h, w), np.uint8), [vertices], 1).astype(bool)

        # Mirror the same two search envelopes around the detected iris centers.
        # Their colour-connected contents define the actual boundaries.
        aperture_gate = envelope(
            [
                (-0.235, -0.075),
                (-0.16, -0.195),
                (0.03, -0.24),
                (0.21, -0.19),
                (0.32, -0.095),
                (0.33, 0.005),
                (0.26, 0.13),
                (0.14, 0.185),
                (0, 0.20),
                (-0.16, 0.19),
                (-0.215, 0.11),
            ]
        )
        eye_field = envelope(
            [
                (-0.27, -0.025),
                (-0.225, -0.15),
                (-0.14, -0.245),
                (0.02, -0.30),
                (0.18, -0.29),
                (0.27, -0.245),
                (0.375, -0.28),
                (0.33, -0.178),
                (0.43, -0.115),
                (0.50, -0.12),
                (0.44, -0.064),
                (0.35, -0.026),
                (0.305, 0.08),
                (0.245, 0.16),
                (0.11, 0.21),
                (-0.16, 0.21),
                (-0.24, 0.12),
            ]
        )
        white = (r > 153) & (abs(r - g) < 24) & (abs(g - b) < 24) & (r - b < 42)
        aperture = ndi.binary_fill_holes(
            components(close(iris | (white & aperture_gate), gap * 0.012))[0][0]
        )
        # Follow upper-lash ink next to the aperture, including the tapered outer wing.
        ink_zone = (v < 0.11) & (v > -0.30) & (outward * u < 0.51)
        dark = (r < 126) & (g < 69) & (b < 62)
        lash = dark & eye_field & ink_zone
        candidates = components(lash)
        if candidates:
            lash = candidates[0][0]
        lash = grow(lash, gap * 0.007) & ~iris
        outer_ink = (r < 222) & (g < 164) & (r - g > 19)
        outskirts = outer_ink & eye_field & grow(aperture | lash, gap * 0.061)
        lash |= outskirts & (v < -0.055) & ~iris
        eye = grow(
            ndi.binary_fill_holes(close(aperture | lash | outskirts, gap * 0.012)),
            gap * 0.011,
        )
        face |= eye
        features["white" + side] = eye & ~iris & ~lash
        features["iris" + side] = iris
        features["lash" + side] = lash
        # At an outer eye corner the lash passes in front of the side lock. Infer
        # the skin/hair seam across the stroke from the visible skin above and below.
        y0, y1 = int(cy - 0.178 * gap), int(cy + 0.025 * gap)
        limits = []
        for row in (y0, y1):
            candidates = x[row - 2 : row + 3][
                (
                    peach
                    & (outward * (x - cx) > 0.17 * gap)
                    & (outward * (x - cx) < 0.57 * gap)
                )[row - 2 : row + 3]
            ]
            limits.append(
                np.percentile(candidates, 99 if outward > 0 else 1)
                if candidates.size
                else cx + outward * 0.46 * gap
            )
        edge = limits[0] + (limits[1] - limits[0]) * np.clip((y - y0) / (y1 - y0), 0, 1)
        outside = (
            (outward * (x - edge) > 0)
            & (abs(y - cy) < 0.20 * gap)
            & (abs(x - cx) < 0.58 * gap)
        )
        outer_wings[side] = outside
        features["white" + side] &= ~outside
    # Attach the thin dark jaw outline to skin. Keep the lower neck and collar on the torso.
    face = (
        grow(ndi.binary_fill_holes(close(face, gap * 0.011)), gap * 0.012) & character
    )
    dx = (x - mid) / gap
    eye_art = np.any(list(features.values()), axis=0)
    near_hair = grow(character & ~face, gap * 0.045)
    overlap = (y < ey - 0.055 * gap) | ((abs(dx) > 0.70) & (y < ey + 0.47 * gap))
    dark_strand = (r < 217) & (g < 152) & (r - g > 22)
    face &= ~(overlap & near_hair & dark_strand & ~eye_art)
    # Move the antialiased skin/lock fringe with its ink, including subpixel colour
    # around the pointed tips. A few pixel-sized JPEG-like islands cannot be separate bones.
    clean = cv2.medianBlur(face.astype(np.uint8), 5) != 0
    face = np.where(
        overlap & near_hair & ~eye_art, clean & ~grow(~clean, gap * 0.010), face
    )
    face |= eye_art
    for side, outside in outer_wings.items():
        face &= ~(outside & ~features["lash" + side])
    # The ears are darker and redder than the cheeks. Trace their exposed skin
    # between each side lock and the jaw before separating front and back hair.
    ear_region = (
        (abs(dx) > 0.73)
        & (abs(dx) < 1.08)
        & (y > ey + 0.27 * gap)
        & (y < ey + 0.57 * gap)
    )
    ear_skin = (
        ear_region
        & (r > 147)
        & (g > 86)
        & (g > 0.56 * r)
        & (r - g < 103)
        & (g - b < 48)
    )
    face |= grow(ear_skin, 0.013 * gap) & ear_region & character
    collar = (
        (y > jaw - gap * 0.074 * dx**2)
        & (abs(dx) < 0.38)
        & (skin | (abs(dx) < 0.22))
        & character
    )
    collar |= (
        (g > r * 0.92)
        & (g > b * 0.91)
        & (y > ey + 0.75 * gap)
        & (abs(dx) < 0.74)
        & character
    )
    collar = grow(collar, gap * 0.014) & character
    for hand in hands.values():
        face &= ~hand
        collar &= ~hand
    collar &= ~face & (y < rail)
    hair = character & ~face & ~collar & (y < rail)
    for hand in hands.values():
        hair &= ~hand
    front = hair & ((y < ey + 0.06 * gap) | ((abs(dx) < 1.15) & (y < ey + 0.41 * gap)))
    # Fit the lower outline of each side lock. At a column where it crosses
    # the ear, the downward transition from brown ink to skin is pronounced.
    # Skin also appears *above* the pointed end; a first-skin scan would cut
    # that tip in half. Track the lower edge, then keep connected brown ink.
    v = (y - ey) / gap
    u = abs(dx)
    expected = ey + gap * np.interp(
        u[0],
        [0.57, 0.68, 0.72, 0.79, 0.86, 0.95, 1.02, 1.14, 1.30],
        [0.29, 0.34, 0.35, 0.376, 0.376, 0.352, 0.305, 0.215, 0.11],
    )
    rows = np.arange(h)
    bright = rgb.astype(np.float32).mean(axis=2)
    step = cv2.Sobel(bright, cv2.CV_32F, 0, 1, ksize=3) / 8
    score = step - 1.0 * np.abs(rows[:, None] - expected[None, :])
    score[np.abs(rows[:, None] - expected[None, :]) > 0.048 * gap] = -np.inf
    edge = np.argmax(score, axis=0)
    field = (u > 0.57) & (u < 1.3) & (v > 0.195) & (y <= edge[None, :])
    strand_rgb = (r < 181) & (g < 112) & (r > g + 25)
    candidate = field & strand_rgb
    lock_tip = np.zeros_like(face)
    for sign in [-1, 1]:
        strands = components(candidate & (sign * dx > 0))
        if strands:
            lock_tip |= strands[0][0]
    lock_tip = grow(lock_tip, 0.006 * gap) & character
    face &= ~lock_tip
    hair |= lock_tip
    front |= lock_tip
    eyes = {
        name: mask for name, mask in features.items() if not name.startswith("lash")
    }
    lashes = {name: mask for name, mask in features.items() if name.startswith("lash")}
    masks = {
        "backHair": hair & ~front,
        "torso": collar,
        "face": face,
        **eyes,
        "mouth": mouth,
        "frontHair": front,
        **lashes,
        **hands,
    }
    # Establish one visible owner per source pixel before painting underneath any other layer.
    covered = np.zeros_like(face)
    for name in reversed(masks):
        masks[name] = masks[name] & ~covered
        covered |= masks[name]
    return (
        masks,
        row_color,
        outer_wings,
        {
            "eyes": [[lx, ly], [rx, ry]],
            "gap": gap,
            "middle": mid,
            "eyeY": ey,
            "jawY": jaw,
            "railY": rail,
        },
    )


def paint_under(rgb, visible, support, donors=None, smooth_fill=False, base_tint=None):
    """Preserve all visible source texels. Extend adjacent colours only under higher layers."""
    donors = visible if donors is None else donors
    distance, nearest = ndi.distance_transform_edt(~donors, return_indices=True)
    fill = rgb[tuple(nearest)]
    smooth = cv2.GaussianBlur(fill, (0, 0), max(1, rgb.shape[1] * 0.003))
    if smooth_fill:
        scale = rgb.shape[1] * 0.018
        counts = cv2.GaussianBlur(donors.astype(np.float32), (0, 0), scale)
        total = cv2.GaussianBlur(
            rgb.astype(np.float32) * donors[:, :, None], (0, 0), scale
        )
        prior = np.median(rgb[donors], axis=0) if base_tint is None else base_tint
        # A small continuous prior keeps large concealed regions at the local skin
        # colour, without rings at the edge of the last observed forehead pixel.
        prior_weight = 0.015 if base_tint is not None else 0.0002
        far = (total + prior * prior_weight) / (counts[:, :, None] + prior_weight)
        local = np.exp(-((distance / (rgb.shape[1] * 0.012)) ** 2))[:, :, None]
        smooth = far * (1 - local) + smooth * local
        smooth = np.clip(np.rint(smooth), 0, 255).astype(np.uint8)
    rgba = np.dstack([smooth, support.astype(np.uint8) * 255])
    rgba[visible, :3] = rgb[visible]
    rgba[~support, :3] = 0
    return Image.fromarray(rgba)


def make_rig(masks, marks):
    d, m, ey, jaw, rail = [marks[k] for k in ("gap", "middle", "eyeY", "jawY", "railY")]
    bones = []

    def joint(name, parent, group, x, y):
        bones.append(
            {
                "id": name,
                "parent": parent,
                "group": group,
                "at": [round(float(x), 2), round(float(y), 2)],
            }
        )
        return bones[-1]

    # Estimate the lower outline from the source skin, including the ink on
    # the jaw. A small median window rejects individual antialiasing pixels.
    def outline(x):
        column = int(round(x))
        ys, xs = np.where(masks["face"][:, max(0, column - 2) : column + 3])
        bottoms = [ys[xs == i].max() for i in np.unique(xs)]
        return float(np.median(bottoms)) if bottoms else float(jaw)

    def cheek_controls(side, sign):
        # Distances and influence radii are measured in interocular distances.
        # Each soft control is a sibling on the skull or rigid mandible.
        rows = [
            ("cheekUpper", .58, .235, .235, .155, .10, .06),
            ("cheek",      .64, .382, .225, .180, .20, .24),
            ("cheekOuter", .81, .407, .185, .175, .16, .12),
            ("cheekInner", .365,.445, .225, .175, .23, .28),
            ("cheekLower", .48, .620, .230, .175, .56, .92),
            ("jawOuter",   .69, None, .205, .155, None, .64),
            ("jawInner",   .345,None, .220, .145, None, 1.0),
        ]
        for name, offset, height, rx, ry, upward, chin_share in rows:
            x = m + sign * offset * d
            if height is None:
                span = .055 * d
                slope = (outline(x + span) - outline(x - span)) / (2 * span)
                normal = np.array([slope, -1.0])
                y = outline(x) - .044 * d
                parent = "jaw"
            else:
                normal = np.array([-sign * (1 - upward**2) ** .5, -upward])
                y = ey + height * d
                parent = "face"
            bone = joint(name + side, parent, "face", x, y)
            bone["tissue"] = {
                "radius": [rx, ry],
                "inward": np.round(normal / np.linalg.norm(normal), 4).tolist(),
                "chinShare": chin_share,
            }

    joint("root", None, "stage", m, rail)
    joint("chest", "root", "body", m, jaw + 0.13 * d)
    joint("head", "chest", "face", m, jaw - 0.02 * d)
    joint("face", "head", "face", m, ey + 0.14 * d)
    joint("jaw", "face", "face", m, jaw - 0.035 * d)
    hair_top = bounds(masks["frontHair"])[1]
    joint("crown", "head", "hair", m, hair_top + 0.19 * d)
    joint("fringe", "crown", "hair", m, ey - 0.31 * d)
    ml, mt, mr, mb = bounds(masks["mouth"])
    mx, my = (ml + mr) / 2, (mt + mb) / 2
    joint("mouth", "face", "mouth", mx, my)
    joint("lipMiddle", "mouth", "mouth", mx, my + (mb - mt) * 0.28)
    for i, (side, sign) in enumerate((("Left", -1), ("Right", 1))):
        ex, ey_side = marks["eyes"][i]
        joint("lockRoot" + side, "crown", "hair", m + sign * 0.97 * d, ey - 0.56 * d)
        joint(
            "lockTip" + side,
            "lockRoot" + side,
            "hair",
            m + sign * 1.00 * d,
            ey + 0.38 * d,
        )
        cheek_controls(side, sign)
        joint("eye" + side, "head", "eyes", ex, ey_side)
        il, it, ir, ib = bounds(masks["iris" + side])
        joint("pupil" + side, "eye" + side, "eyes", ex, ey_side + 0.035 * d)
        joint("lid" + side, "eye" + side, "eyes", ex, it - 0.011 * d)
        joint("lip" + side, "mouth", "mouth", ml + 2 if sign < 0 else mr - 2, my)
        hl, ht, hr, hb = bounds(masks["hand" + side])
        hx = (hl + hr) / 2
        joint("pin" + side, "root", "hands", hx, min(hb - 2, rail + 0.06 * d))
        joint("knuckle" + side, "pin" + side, "hands", hx, ht + (rail - ht) * 0.48)
        joint(
            "wrist" + side,
            "knuckle" + side,
            "hands",
            hx - sign * (hr - hl) * 0.22,
            ht + (rail - ht) * 0.16,
        )
    return bones


def build(source, target):
    with Image.open(source) as original:
        artwork = original.convert("RGB")
        if original.info.get("icc_profile"):
            profile = ImageCms.ImageCmsProfile(io.BytesIO(original.info["icc_profile"]))
            artwork = ImageCms.profileToProfile(
                artwork, profile, ImageCms.createProfile("sRGB"), outputMode="RGB"
            )
    rgb = np.asarray(artwork)
    h, w = rgb.shape[:2]
    masks, row_color, wings, marks = separate(rgb)
    d = marks["gap"]
    assets = []
    target.mkdir(parents=True, exist_ok=True)
    reconstructed = Image.new("RGBA", (w, h))
    ownership = np.any(list(masks.values()), axis=0)
    background = rgb.copy()
    background[ownership] = np.broadcast_to(row_color[:, None, :], rgb.shape)[ownership]

    def save(name, group, image):
        box = image.getbbox()
        if not box:
            raise ValueError("Empty layer: " + name)
        path = target / (name + ".png")
        image.crop(box).save(path, optimize=True)
        assets.append(
            {"id": name, "group": group, "rect": list(box), "file": path.name}
        )
        reconstructed.alpha_composite(image)

    save("stage", "stage", Image.fromarray(background).convert("RGBA"))
    order = list(masks)
    for index, name in enumerate(order):
        visible = masks[name]
        above = (
            np.any([masks[k] for k in order[index + 1 :]], axis=0)
            if index + 1 < len(order)
            else np.zeros_like(visible)
        )
        donors = None
        base_tint = None
        if name == "face":
            features = np.any(
                [
                    masks[k]
                    for k in order
                    if k.startswith(("white", "iris", "lash")) or k == "mouth"
                ],
                axis=0,
            )
            y, x = np.indices(visible.shape)
            forehead = ((x - marks["middle"]) / (1.04 * d)) ** 2 + (
                (y - (marks["eyeY"] - 0.12 * d)) / (1.18 * d)
            ) ** 2 < 1
            cheeks = abs(x - marks["middle"]) < 0.83 * d
            support = (
                visible
                | features
                | (
                    (forehead | (grow(visible, 0.042 * d) & cheeks))
                    & masks["frontHair"]
                )
            )
            colors = rgb.astype(np.int16)
            donors = (
                visible
                & (colors[:, :, 0] > 243)
                & (colors[:, :, 1] > 188)
                & (colors[:, :, 0] - colors[:, :, 1] < 59)
            )
            donors |= (
                visible
                & (y > marks["eyeY"] + 0.19 * d)
                & (colors[:, :, 0] > 146)
                & (colors[:, :, 1] > 85)
                & (colors[:, :, 0] - colors[:, :, 1] < 102)
            )
            bridge = (
                donors
                & (abs(x - marks["middle"]) < 0.15 * d)
                & (abs(y - marks["eyeY"]) < 0.11 * d)
            )
            base_tint = np.median(rgb[bridge if np.any(bridge) else donors], axis=0)
        elif name.startswith("white"):
            side = name[5:]
            support = visible | masks["iris" + side]
            donors = visible & (rgb[:, :, 0] > 175)
        elif name == "backHair":
            # The head is opaque behind the eye wings, ears and bangs. Fill this
            # concealed region with samples from both hair masses before binding.
            support = visible | (above & ~masks["handLeft"] & ~masks["handRight"])
            # The two hair meshes sample along different triangle edges. Carry a
            # narrow strip of their shared source colour under the join so bilinear
            # filtering cannot expose a transparent line in the moving cutout.
            visible = visible | (grow(visible, 0.022 * d) & masks["frontHair"])
            colors = rgb.astype(np.int16)
            brown = (
                (colors[:, :, 0] < 175)
                & (colors[:, :, 0] > 1.64 * colors[:, :, 1])
                & (colors[:, :, 1] < 90)
            )
            donors = (visible | masks["frontHair"]) & brown
        elif name == "frontHair":
            support = visible.copy()
            for side, outside in wings.items():
                support |= outside & masks["lash" + side]
        elif name == "torso":
            support = visible | (grow(visible, 0.16 * d) & above)
        else:
            support = visible
        group = (
            "hair"
            if name.endswith("Hair")
            else "eyes"
            if name.startswith(("white", "iris", "lash"))
            else "hands"
            if name.startswith("hand")
            else "body"
            if name == "torso"
            else name
        )
        save(
            name,
            group,
            paint_under(
                rgb,
                visible,
                support,
                donors,
                name == "face" or name.startswith("white"),
                base_tint,
            ),
        )
        if name == "backHair":
            # Isolating the hair should expose the face opening, while the composite
            # needs the concealed back of the wig when the cheek moves aside.
            cutout = Image.fromarray(
                np.dstack([rgb, visible.astype(np.uint8) * 255])
            ).crop(tuple(assets[-1]["rect"]))
            pixels = np.array(cutout)
            pixels[pixels[:, :, 3] == 0, :3] = 0
            filename = "backHair-visible.png"
            Image.fromarray(pixels).save(target / filename, optimize=True)
            assets[-1]["soloFile"] = filename
    delta = np.abs(np.asarray(reconstructed.convert("RGB")).astype(np.int16) - rgb)
    if delta.max() != 0:
        raise ValueError("The rest composite no longer matches the input portrait.")
    rig = {
        "schema": "luis.apricot-parts.v2",
        "size": [w, h],
        "workingColorSpace": "sRGB",
        "sourceSHA256": hashlib.sha256(source.read_bytes()).hexdigest(),
        "interocular": round(float(d), 3),
        "railY": int(marks["railY"]),
        "bones": make_rig(masks, marks),
        "layers": assets,
        "neutralRGBMaxError": int(delta.max()),
    }
    with (target / "rig.json").open("w", encoding="utf-8", newline="\n") as output:
        json.dump(rig, output, ensure_ascii=False, indent=2)
        output.write("\n")
    return rig


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path)
    cli.add_argument("output", type=Path)
    args = cli.parse_args()
    rig = build(args.source, args.output)
    print(
        f"{len(rig['layers'])} layers, {len(rig['bones'])} joints, rest RGB max error {rig['neutralRGBMaxError']}."
    )
