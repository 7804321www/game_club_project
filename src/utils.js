'use strict';

/** Екранує спецсимволи шаблону LIKE (%, _, \), щоб вони шукались як звичайні. */
function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

module.exports = { escapeLike };
