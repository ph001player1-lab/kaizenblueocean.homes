"""Regenerate tracked Telegram invitation images (optional tool; requires Pillow)."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from love_lessons import DATA, PROGRAM

FONTS = Path('/usr/share/fonts/truetype/dejavu')


def font(name, size):
    return ImageFont.truetype(str(FONTS / name), size)


def main():
    folder = DATA / 'posters'
    folder.mkdir(exist_ok=True)
    for key, translations in PROGRAM.items():
        for lang, (title, _) in translations.items():
            image = Image.new('RGB', (1200, 630), '#17483e')
            draw = ImageDraw.Draw(image)
            for x in range(864, 1200, 32):
                draw.line((x, 0, x, 630), fill='#2d574b')
            for y in range(0, 630, 32):
                draw.line((864, y, 1200, y), fill='#2d574b')
            label = font('DejaVuSans.ttf', 34)
            for size in range(82, 36, -2):
                heading = font('DejaVuSerif.ttf', size)
                if draw.textlength(title, font=heading) <= 1060:
                    break
            draw.text((64, 78), 'УРОКИ ЛЮБВИ' if lang == 'ru' else 'LESSONS IN LOVE', font=label, fill='#efd18a')
            draw.text((64, 224), title, font=heading, fill='#fff9ea')
            draw.line((64, 432, 1136, 432), fill='#a4b6a3', width=2)
            draw.text((64, 472), 'Пхукет или онлайн · 90 минут' if lang == 'ru' else 'Phuket or online · 90 minutes',
                      font=label, fill='#fff9ea')
            image.save(folder / f'{key}-{lang}.png', optimize=True)


if __name__ == '__main__':
    main()
