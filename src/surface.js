// SPDX-License-Identifier: GPL-3.0-or-later
//
// Memory image in RGB565 with the drawing functions of TFT_eSPI that the screens use. It plays the
// role of the display and of its sprites, and does not need a browser.

export class Surface {
  constructor(width, height, color = 0) {
    this.width = Math.max(0, width);
    this.height = Math.max(0, height);
    this.pixels = new Uint16Array(this.width * this.height).fill(color);
  }

  pixel(x, y, color) {
    if (x >= 0 && y >= 0 && x < this.width && y < this.height) this.pixels[y * this.width + x] = color;
  }

  get(x, y) {
    return this.pixels[y * this.width + x];
  }

  fillRect(x, y, width, height, color) {
    const left = Math.max(0, x);
    const right = Math.min(this.width, x + width);
    const bottom = Math.min(this.height, y + height);
    if (left >= right) return;
    for (let row = Math.max(0, y); row < bottom; row++) {
      this.pixels.fill(color, row * this.width + left, row * this.width + right);
    }
  }

  drawRect(x, y, width, height, color) {
    if (width <= 0 || height <= 0) return;
    this.fillRect(x, y, width, 1, color);
    this.fillRect(x, y + height - 1, width, 1, color);
    this.fillRect(x, y, 1, height, color);
    this.fillRect(x + width - 1, y, 1, height, color);
  }

  drawLine(x0, y0, x1, y1, color) {
    const steep = Math.abs(y1 - y0) > Math.abs(x1 - x0);
    if (steep) [x0, y0, x1, y1] = [y0, x0, y1, x1];
    if (x0 > x1) [x0, y0, x1, y1] = [x1, y1, x0, y0];
    const dx = x1 - x0;
    const dy = Math.abs(y1 - y0);
    const step = y0 < y1 ? 1 : -1;
    let error = dx >> 1;
    for (; x0 <= x1; x0++) {
      if (steep) this.pixel(y0, x0, color);
      else this.pixel(x0, y0, color);
      error -= dy;
      if (error < 0) {
        y0 += step;
        error += dx;
      }
    }
  }

  drawRoundRect(x, y, width, height, radius, color) {
    this.fillRect(x + radius, y, width - 2 * radius, 1, color);
    this.fillRect(x + radius, y + height - 1, width - 2 * radius, 1, color);
    this.fillRect(x, y + radius, 1, height - 2 * radius, color);
    this.fillRect(x + width - 1, y + radius, 1, height - 2 * radius, color);

    // The four corners, as in TFT_eSPI::drawCircleHelper()
    const left = x + radius;
    const right = x + width - radius - 1;
    const top = y + radius;
    const bottom = y + height - radius - 1;
    let r = radius;
    if (r <= 0) return;
    let f = 1 - r;
    let ddfX = 1;
    let ddfY = -2 * r;
    let start = 0;
    let end = 0;
    do {
      while (f < 0) {
        end++;
        ddfX += 2;
        f += ddfX;
      }
      ddfY += 2;
      f += ddfY;
      for (let i = start + 1; i <= end; i++) {
        for (const [a, b] of [[i, r], [r, i]]) {
          this.pixel(left - a, top - b, color);
          this.pixel(right + a, top - b, color);
          this.pixel(right + a, bottom + b, color);
          this.pixel(left - a, bottom + b, color);
        }
      }
      start = end;
    } while (end < r--);
  }

  // TFT_eSPI::fillRoundRect(). Its corners are not the ones of drawRoundRect()
  fillRoundRect(x, y, width, height, radius, color) {
    this.fillRect(x, y + radius, width, height - 2 * radius, color);
    const top = y + radius;
    const bottom = y + height - radius - 1;
    // A row at each end, side pixels wider than the straight part on both sides
    const rows = (distance, side) => {
      const left = x + radius - side;
      this.fillRect(left, top - distance, width - 2 * (radius - side), 1, color);
      this.fillRect(left, bottom + distance, width - 2 * (radius - side), 1, color);
    };
    let r = radius;
    let f = 1 - r;
    let ddfX = 1;
    let ddfY = -2 * r;
    for (let i = 0; i < r; ) {
      if (f >= 0) {
        rows(r, i);
        r--;
        ddfY += 2;
        f += ddfY;
      }
      i++;
      ddfX += 2;
      f += ddfX;
      rows(i, r);
    }
  }

  // Icon of 16 rows of 16 bits, where 0 is drawn
  drawBitmap(x, y, rows, color, background) {
    rows.forEach((bits, row) => {
      for (let column = 0; column < 16; column++) {
        this.pixel(x + column, y + row, bits & (0x8000 >> column) ? background : color);
      }
    });
  }

  // Copies another surface, all of it, as pushSprite()
  push(source, x, y) {
    for (let row = 0; row < source.height; row++) {
      for (let column = 0; column < source.width; column++) this.pixel(x + column, y + row, source.get(column, row));
    }
  }

  // Pixels as RGBA, for ImageData. Each pixel is repeated scale x scale times
  toRGBA(scale = 1) {
    const width = this.width * scale;
    const height = this.height * scale;
    const out = new Uint32Array(width * height); // Little endian: ABGR
    for (let y = 0; y < height; y++) {
      const row = Math.floor(y / scale) * this.width;
      for (let x = 0; x < width; x++) {
        const color = this.pixels[row + Math.floor(x / scale)];
        const red = color >> 11;
        const green = (color >> 5) & 0x3f;
        const blue = color & 0x1f;
        out[y * width + x] =
          (0xff000000 | (((blue << 3) | (blue >> 2)) << 16) | (((green << 2) | (green >> 4)) << 8) | (red << 3) | (red >> 2)) >>> 0;
      }
    }
    return { width, height, data: new Uint8ClampedArray(out.buffer) };
  }
}
