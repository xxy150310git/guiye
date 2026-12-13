#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把要上传到虚拟主机的文件打成 zip。

会排除：.git / .github / tools / dist / CNAME / README.md，
以及 download/ 下除 manifest.json 以外的所有文件（客户端安装包走 GitHub Release）。

用法：
    python tools/build_dist.py            # 生成 dist/guiye-wiki.zip
    python tools/build_dist.py --list     # 只列出会打包的文件，不写 zip
"""

import argparse
import os
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "dist")
OUT_NAME = "guiye-wiki.zip"

SKIP_DIRS = {".git", ".github", "tools", "dist", "node_modules", "__pycache__"}
SKIP_NAMES = {"CNAME", "README.md", ".gitignore"}
# download/ 里只放清单，安装包不随站上传
DOWNLOAD_KEEP = {"manifest.json"}


def collect(include_htaccess=False):
    files = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        # 原地剪枝，避免进入被排除的目录
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)

        rel_dir = os.path.relpath(dirpath, ROOT).replace("\\", "/")
        if rel_dir == ".":
            rel_dir = ""

        for name in sorted(filenames):
            if name in SKIP_NAMES or name.startswith(".tmp"):
                continue
            # 首次部署默认不带 .htaccess：主机若不支持 AllowOverride 会 500
            if name == ".htaccess" and not include_htaccess:
                continue
            if rel_dir == "download" and name not in DOWNLOAD_KEEP:
                continue
            full = os.path.join(dirpath, name)
            rel = (rel_dir + "/" + name) if rel_dir else name
            files.append((full, rel))
    return files


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--list", action="store_true", help="只列出文件")
    ap.add_argument("--htaccess", action="store_true",
                    help="一并打包 .htaccess（确认主机支持后再加上，默认不带）")
    args = ap.parse_args()

    files = collect(args.htaccess)
    if not files:
        print("没有可打包的文件，检查一下工作目录", file=sys.stderr)
        return 1

    total = sum(os.path.getsize(f) for f, _ in files)

    if args.list:
        print("共 %d 个文件，原始大小 %.1f MB" % (len(files), total / 1048576))
        for _, rel in files:
            print("  " + rel)
        return 0

    os.makedirs(OUT_DIR, exist_ok=True)
    out = os.path.join(OUT_DIR, OUT_NAME)

    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for full, rel in files:
            z.write(full, rel)

    # 校验：条目数与源文件数一致
    with zipfile.ZipFile(out) as z:
        n = len(z.namelist())
        bad = z.testzip()

    print("打包完成：%s" % out)
    print("  文件数 %d（校验 %d）  原始 %.1f MB  压缩后 %.1f MB"
          % (len(files), n, total / 1048576, os.path.getsize(out) / 1048576))
    if bad:
        print("  ! 损坏条目：%s" % bad, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
