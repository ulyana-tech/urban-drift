"use strict";

async function loadBasket() {
  const products = await api("/api/products");
  const lines = [];
  for (const item of getCart()) {
    const product = products.find((p) => p.id === item.id);
    if (!product || product.price === null || !product.sizes.includes(item.size)) continue;
    const qty = Math.min(MAX_QTY, Math.max(1, Number(item.qty) || 1));
    lines.push({ id: item.id, size: item.size, qty, product });
  }
  saveCart(lines);
  return lines;
}

function createLine(line) {
  const card = document.getElementById("cart-line").content.firstElementChild.cloneNode(true);
  const link = "product.html?id=" + encodeURIComponent(line.product.slug);
  card.querySelector(".line__image").href = link;
  const image = card.querySelector("img");
  image.src = "assets/images/products/" + line.product.image;
  image.alt = line.product.name;
  const name = card.querySelector(".line__name");
  name.href = link;
  name.textContent = line.product.name;
  card.querySelector(".line__color").textContent = line.product.color;
  updateLine(card, line);
  return card;
}

function updateLine(card, line) {
  card.querySelector(".line__qty").textContent = line.qty;
  setPrice(card.querySelector(".line__price"), line.product.price * line.qty);
}

function showTotals(lines) {
  const count = lines.reduce((sum, line) => sum + line.qty, 0);
  const total = lines.reduce((sum, line) => sum + line.product.price * line.qty, 0);
  for (const node of document.querySelectorAll(".amount")) node.textContent = count;
  for (const id of ["subtotal", "total", "pay-total"]) {
    const node = document.getElementById(id);
    if (node) setPrice(node, total);
  }
}

function showBasketError(error) {
  const box = document.getElementById("basket-error");
  box.textContent = error.message;
  box.hidden = false;
}
