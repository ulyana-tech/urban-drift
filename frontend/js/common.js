"use strict";

const CART_KEY = "urban-drift-cart";
const MAX_QTY = 10;

async function api(path, options = {}) {
  const settings = { method: options.method || "GET", headers: {}, credentials: "same-origin" };
  if (options.body) {
    settings.headers["Content-Type"] = "application/json";
    settings.body = JSON.stringify(options.body);
  }
  let response;
  try {
    response = await fetch(path, settings);
  } catch {
    throw new Error("Сервер недоступен. Проверьте подключение и попробуйте ещё раз.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data && typeof data.detail === "string" ? data.detail : "Ошибка сервера");
    error.status = response.status;
    error.field = data?.field;
    throw error;
  }
  return data;
}

function getCart() {
  try {
    const cart = JSON.parse(localStorage.getItem(CART_KEY));
    return Array.isArray(cart) ? cart : [];
  } catch {
    return [];
  }
}

function saveCart(cart) {
  const result = [];
  for (const item of cart) {
    const same = result.find((line) => line.id === item.id && line.size === item.size);
    if (same) same.qty = Math.min(MAX_QTY, same.qty + item.qty);
    else result.push({ id: item.id, size: item.size, qty: item.qty });
  }
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(result));
  } catch {}
  updateCartCount();
  return result;
}

function addToCart(id, size, qty = 1) {
  const cart = getCart();
  cart.push({ id, size, qty });
  saveCart(cart);
}

function updateCartCount() {
  const count = getCart().reduce((sum, item) => sum + item.qty, 0);
  for (const node of document.querySelectorAll(".cart-count")) node.textContent = count;
}

function setPrice(node, rubles) {
  if (rubles === null) {
    delete node.dataset.rub;
    node.textContent = "Цена по запросу";
  } else {
    node.dataset.rub = rubles;
    node.textContent = formatPrice(rubles);
  }
}

function fillStrips() {
  for (const strip of document.querySelectorAll(".strip[data-text]")) {
    for (let i = 0; i < Number(strip.dataset.count); i++) {
      const span = document.createElement("span");
      span.setAttribute("aria-hidden", "true");
      span.textContent = strip.dataset.text;
      strip.append(span);
    }
  }
}

function defaultSize(product) {
  return product.sizes.includes("M") ? "M" : product.sizes[0];
}

function renderCards(container, products) {
  const template = document.getElementById("product-card");
  const cards = [];
  for (const product of products) {
    const card = template.content.firstElementChild.cloneNode(true);
    const link = "product.html?id=" + encodeURIComponent(product.slug);
    card.classList.add("product--" + product.category);
    if (product.price === null) card.classList.add("product--extra");
    card.dataset.id = product.id;
    const image = card.querySelector(".product__image");
    image.src = "assets/images/products/" + product.image;
    image.alt = product.name;
    card.querySelector(".product__tag").textContent = product.tag;
    const name = card.querySelector(".product__link");
    name.href = link;
    name.textContent = product.name;
    setPrice(card.querySelector(".product__price"), product.price);
    const button = card.querySelector(".product__button");
    if (product.price === null) {
      const more = document.createElement("a");
      more.className = button.className;
      more.href = link;
      more.textContent = "ПОДРОБНЕЕ";
      more.setAttribute("aria-label", "Подробнее — " + product.name);
      button.replaceWith(more);
    } else {
      button.setAttribute("aria-label", "В корзину — " + product.name);
      button.addEventListener("click", () => {
        addToCart(product.id, defaultSize(product));
        location.href = "cart.html";
      });
    }
    cards.push(card);
  }
  container.replaceChildren(...cards);
  return cards;
}

function showLoadError(container, error) {
  const message = document.createElement("p");
  message.className = "load-error";
  message.textContent = error.message;
  container.replaceChildren(message);
}

function makeDropdown(select) {
  const box = document.createElement("div");
  box.className = "dropdown";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "dropdown__button " + select.className;
  button.setAttribute("aria-haspopup", "listbox");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-label", select.getAttribute("aria-label"));
  const list = document.createElement("ul");
  list.className = "dropdown__list";
  list.setAttribute("role", "listbox");
  list.hidden = true;

  for (const option of select.options) {
    const item = document.createElement("li");
    item.className = "dropdown__item";
    item.setAttribute("role", "option");
    item.tabIndex = -1;
    item.dataset.value = option.value;
    item.textContent = option.textContent;
    if (option.dataset.hint) {
      const hint = document.createElement("small");
      hint.textContent = option.dataset.hint;
      item.append(hint);
    }
    item.addEventListener("click", () => choose(option.value));
    list.append(item);
  }

  function open() {
    list.hidden = false;
    button.setAttribute("aria-expanded", "true");
    const current = list.querySelector('[aria-selected="true"]') || list.firstElementChild;
    current.focus();
  }

  function close() {
    list.hidden = true;
    button.setAttribute("aria-expanded", "false");
  }

  function choose(value) {
    close();
    button.focus();
    if (select.value === value) return;
    select.value = value;
    refreshDropdown(select);
    select.dispatchEvent(new Event("change"));
  }

  button.addEventListener("click", () => (list.hidden ? open() : close()));
  list.addEventListener("keydown", (event) => {
    const items = Array.from(list.children);
    const index = items.indexOf(document.activeElement);
    if (event.key === "ArrowDown") items[Math.min(index + 1, items.length - 1)].focus();
    else if (event.key === "ArrowUp") items[Math.max(index - 1, 0)].focus();
    else if (event.key === "Enter" || event.key === " ") choose(items[index].dataset.value);
    else if (event.key === "Escape" || event.key === "Tab") {
      close();
      button.focus();
    } else return;
    event.preventDefault();
  });
  select.hidden = true;
  select.after(box);
  box.append(button, list);
  refreshDropdown(select);
}

function refreshDropdown(select) {
  const box = select.nextElementSibling;
  if (!box || !box.classList.contains("dropdown")) return;
  for (const item of box.querySelectorAll(".dropdown__item")) {
    item.setAttribute("aria-selected", String(item.dataset.value === select.value));
  }
  box.querySelector(".dropdown__button").textContent = select.options[select.selectedIndex].textContent;
}

document.addEventListener("click", (event) => {
  for (const box of document.querySelectorAll(".dropdown")) {
    if (box.contains(event.target)) continue;
    box.querySelector(".dropdown__list").hidden = true;
    box.querySelector(".dropdown__button").setAttribute("aria-expanded", "false");
  }
});

for (const select of document.querySelectorAll("select.currency, select.sorting__select")) {
  makeDropdown(select);
}
const menu = document.getElementById("menu");
if (menu) {
  for (const link of menu.querySelectorAll("a")) {
    link.addEventListener("click", () => menu.hidePopover());
  }
}

fillStrips();
updateCartCount();
window.addEventListener("pageshow", updateCartCount);
