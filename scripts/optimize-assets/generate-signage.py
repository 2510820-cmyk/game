"""Generate the original Korean storefront atlas. Requires Pillow and Noto Sans CJK KR."""
import argparse
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

SIGNS = [
    ("모퉁이약국", "CORNER PHARMACY", "#086654", "#f2faf4"),
    ("윤슬커피", "YUNSEUL COFFEE", "#501e28", "#fff0d8"),
    ("한결김밥", "김밥 · 분식 · 도시락", "#e3ac41", "#312216"),
    ("강남골국수", "손으로 빚은 우리 밀", "#302e2a", "#f4e8d5"),
    ("오늘문구", "STATIONERY & PAPER", "#e2d6ad", "#203a31"),
    ("새벽서점", "DAWN BOOKS", "#1f3447", "#f4e5c8"),
    ("모아편의점", "매일 오전 7시부터", "#087f65", "#ffffff"),
    ("다정한끼", "가정식 백반", "#6f2924", "#fbe8d1"),
    ("서초안경", "OPTICAL STUDIO", "#252a36", "#e2eef1"),
    ("길목빵집", "매일 굽는 빵", "#e3d2af", "#40271a"),
    ("초록꽃방", "꽃다발 · 작은 정원", "#d0dfcb", "#314635"),
    ("새로미용실", "SAERO HAIR STUDIO", "#302d36", "#e9c7bf"),
    ("테헤란식탁", "KOREAN KITCHEN", "#e9d5a6", "#473026"),
    ("진달래만두", "손만두 전문점", "#9b3135", "#fff0d8"),
    ("강남수선", "의류 수선 · 생활 세탁", "#426282", "#f8f3e2"),
    ("모퉁이사진관", "PORTRAIT STUDIO", "#dae0de", "#2b3035"),
    ("다온빌딩", "DAON BUILDING", "#46505b", "#f6eee1"),
    ("정담치과", "JUNGDAM DENTAL", "#e1e9ec", "#215768"),
    ("담소차방", "TEA ROOM", "#463326", "#ead5a7"),
    ("고요책방", "책과 커피", "#d0b798", "#433631"),
    ("서리골냉면", "물냉면 · 비빔냉면", "#1b556b", "#f4f4e6"),
    ("느린우체통", "SLOW POST", "#ac753f", "#fff0d8"),
    ("한강공인중개사", "상가 · 사무실 임대", "#e6ead1", "#344d29"),
    ("정든밥집", "오늘의 백반", "#32352d", "#f4cc87"),
    ("강남역", "GANGNAM STATION", "#2b6c43", "#ffffff"),
    ("테헤란로", "TEHERAN-RO", "#1c543e", "#e9f6ef"),
    ("강남대로", "GANGNAM-DAERO", "#235d43", "#e9f6ef"),
    ("동네세탁소", "드라이클리닝", "#405c6b", "#eff6e0"),
    ("도담한의원", "DODAM CLINIC", "#875c45", "#fbede0"),
    ("첫잔커피", "THE FIRST CUP", "#daae72", "#2f2e31"),
    ("느티나무", "생활 소품", "#747350", "#fdf4df"),
    ("평일상점", "DAILY GOODS", "#2e3e56", "#e2ebec"),
]


def generate(destination, blade_destination, font_file):
    @lru_cache(maxsize=None)
    def font(size):
        return ImageFont.truetype(font_file, size, index=1 if font_file.endswith(".ttc") else 0)

    atlas = Image.new("RGB", (1024, 1024))
    pen = ImageDraw.Draw(atlas)
    for index, (title, secondary, background, foreground) in enumerate(SIGNS):
        left = (index % 4) * 256
        top = (index // 4) * 128
        pen.rectangle((left, top, left + 255, top + 127), fill=background)
        accent = Image.blend(
            Image.new("RGB", (1, 1), background), Image.new("RGB", (1, 1), foreground), 0.38
        ).getpixel((0, 0))
        if index in (24, 25, 26) or index % 4 == 0:
            pen.rounded_rectangle((left + 7, top + 8, left + 248, top + 119), 3, outline=accent, width=2)
            pen.line((left + 20, top + 86, left + 236, top + 86), fill=accent, width=1)
        elif index % 4 == 1:
            pen.rectangle((left + 9, top + 8, left + 13, top + 118), fill=foreground)
            pen.line((left + 24, top + 83, left + 234, top + 83), fill=accent, width=2)
        elif index % 4 == 2:
            pen.rectangle((left + 7, top + 87, left + 248, top + 119), fill=accent)
        else:
            pen.line((left + 24, top + 17, left + 232, top + 17), fill=accent, width=2)
            pen.line((left + 62, top + 80, left + 194, top + 80), fill=accent, width=2)
        size = 45
        while pen.textlength(title, font=font(size)) > 219:
            size -= 1
        pen.text(
            (left + 128, top + 48), title, font=font(size), fill=foreground, anchor="mm",
            stroke_width=1, stroke_fill=foreground
        )
        pen.text((left + 128, top + 100), secondary, font=font(14), fill=foreground, anchor="mm")
    destination.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(destination, optimize=True)

    blade = Image.new("RGB", (1024, 1024))
    pen = ImageDraw.Draw(blade)
    for index, (title, _, background, foreground) in enumerate(SIGNS):
        left, top = index % 8 * 128, index // 8 * 256
        pen.rectangle((left, top, left + 127, top + 255), fill=background)
        if index % 2 == 0:
            pen.rounded_rectangle((left + 14, top + 10, left + 113, top + 245), radius=6, outline=foreground, width=3)
        else:
            pen.rectangle((left + 17, top + 17, left + 21, top + 239), fill=foreground)
            pen.rectangle((left + 106, top + 17, left + 110, top + 239), fill=foreground)
        step = min(46, 213 / len(title))
        start = top + 128 - step * (len(title) - 1) / 2
        for position, letter in enumerate(title):
            pen.text((left + 64, start + position * step), letter, font=font(int(step * 0.92)),
                     fill=foreground, anchor="mm", stroke_width=1, stroke_fill=foreground)
    blade_destination.parent.mkdir(parents=True, exist_ok=True)
    blade.save(blade_destination, optimize=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--font", default="/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc")
    parser.add_argument(
        "--output", type=Path,
        default=Path(__file__).resolve().parents[2] / "public/assets/textures/storefront-signs.png"
    )
    parser.add_argument(
        "--blade-output", type=Path,
        default=Path(__file__).resolve().parents[2] / "public/assets/textures/storefront-blades.png"
    )
    options = parser.parse_args()
    generate(options.output, options.blade_output, options.font)
