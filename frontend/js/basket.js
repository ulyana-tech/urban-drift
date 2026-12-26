"use strict";

async function loadBasket() {
  await cartReady;
  const notice = sessionStorage.getItem(NOTICE_KEY);
  if (notice) {
    showBasketError(new Error(notice));
    if (cart.length || document.querySelector(".empty")) sessionStorage.removeItem(NOTICE_KEY);
  }
  return cart.map((line) => ({ ...line, product: cartProducts.find((p) => p.id === line.id) }));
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
  setPrice(card.querySelector(".line__price"), lineTotal(line.product.price, line.qty));
}

function showTotals(lines) {
  const count = lines.reduce((sum, line) => sum + line.qty, 0);
  const total = lines.reduce((sum, line) => sum + lineTotal(line.product.price, line.qty), 0);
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
