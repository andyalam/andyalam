// TakeGrove 471e500 · TypeScript transpiled from editor/domain/{envelope,tracks}.ts
function interpolated(curve, frame) {
    let lo = 0, hi = curve.length - 1;
    if (frame <= curve[lo].frame)
        return curve[lo].gain;
    if (frame >= curve[hi].frame)
        return curve[hi].gain;
    while (hi - lo > 1) {
        const mid = (lo + hi) >>> 1;
        if (frame < curve[mid].frame)
            hi = mid;
        else
            lo = mid;
    }
    const a = curve[lo], b = curve[hi];
    return a.gain + (b.gain - a.gain) * ((frame - a.frame) / (b.frame - a.frame));
}
function clipGain({ start, end, fadeIn, fadeOut, curve }, i) {
    const fade = Math.min(1, fadeIn ? (i - start) / fadeIn : 1, fadeOut ? (end - i - 1) / fadeOut : 1);
    return curve ? (fade * interpolated(curve, i)) / 100 : fade;
}
function sumTracks(output, tracks, right) {
    const solo = tracks.some((t) => t.solo);
    for (const track of tracks) {
        if (track.muted || (solo && !track.solo))
            continue;
        let frame = track.offset;
        const scale = track.volume / (100 * 32768);
        const pan = Math.max(-1, Math.min(1, (track.pan ?? 0) / 100));
        const leftGain = scale * (1 - Math.max(0, pan));
        const rightGain = scale * (1 + Math.min(0, pan));
        for (const clip of track.clips) {
            const { start, end, take, fadeIn, fadeOut } = clip;
            const source = take ?? track.pcm;
            if (right) {
                // Punch-ins are mono unless this clip represents a stereo crossfade.
                const side = take ? clip.sideTake : track.side;
                const fixed = !fadeIn && !fadeOut && !clip.curve;
                for (let i = start; i < end; i++, frame++) {
                    const mid = source[i];
                    const difference = side?.[i] ?? 0;
                    const gain = fixed ? 1 : clipGain(clip, i);
                    output[frame] += (mid + difference) * leftGain * gain;
                    right[frame] += (mid - difference) * rightGain * gain;
                }
                continue;
            }
            if (!fadeIn && !fadeOut && !clip.curve) {
                for (let i = start; i < end; i++)
                    output[frame++] += source[i] * scale;
                continue;
            }
            for (let i = start; i < end; i++) {
                const gain = clipGain(clip, i);
                output[frame++] += source[i] * scale * gain;
            }
        }
    }
}

if (typeof module !== 'undefined') module.exports = {sumTracks,clipGain};
