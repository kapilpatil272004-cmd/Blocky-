import json
import os
import subprocess
import sys

def build_video(storyboard_path, vo_path, output_path):
    with open(storyboard_path, 'r', encoding='utf-8') as f:
        sb = json.load(f)

    fps = sb.get('fps', 30)
    # 1. Stitch rendered frames into raw silent MP4
    raw_video = 'raw_render.mp4'
    cmd_stitch = [
        'ffmpeg', '-y', '-framerate', str(fps),
        '-i', 'frames/frame_%05d.png',
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', raw_video
    ]
    subprocess.run(cmd_stitch, check=True)

    # 2. Generate SRT captions from storyboard shots
    srt_path = 'captions.srt'
    current_time = 0.0
    with open(srt_path, 'w', encoding='utf-8') as srt:
        for idx, shot in enumerate(sb.get('shots', []), start=1):
            dur = float(shot.get('duration', 2.0))
            caption = shot.get('caption', '').replace('**', '')
            start_ts = format_ts(current_time)
            end_ts = format_ts(current_time + dur)
            srt.write(f"{idx}\n{start_ts} --> {end_ts}\n{caption}\n\n")
            current_time += dur

    # 3. Burn subtitles + mix voice-over (if provided) + normalize loudness (-14 LUFS)
    vf_sub = f"subtitles={srt_path}:force_style='Alignment=2,FontSize=22,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=2,MarginV=80'"

    if vo_path and os.path.exists(vo_path):
        cmd_final = [
            'ffmpeg', '-y', '-i', raw_video, '-i', vo_path,
            '-vf', vf_sub,
            '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11',
            '-c:v', 'libx264', '-c:a', 'aac', '-shortest', output_path
        ]
    else:
        cmd_final = [
            'ffmpeg', '-y', '-i', raw_video,
            '-vf', vf_sub,
            '-c:v', 'libx264', output_path
        ]

    subprocess.run(cmd_final, check=True)
    print(f"Final video exported to {output_path}")

def format_ts(seconds):
    hrs = int(seconds // 3600)
    mins = int((seconds % 3600) // 60)
    secs = int(seconds % 60)
    ms = int((seconds - int(seconds)) * 1000)
    return f"{hrs:02d}:{mins:02d}:{secs:02d},{ms:03d}"

if __name__ == '__main__':
    sb_file = sys.argv[1] if len(sys.argv) > 1 else 'storyboard.json'
    vo_file = sys.argv[2] if len(sys.argv) > 2 else ''
    out_file = sys.argv[3] if len(sys.argv) > 3 else 'output.mp4'
    build_video(sb_file, vo_file, out_file)
