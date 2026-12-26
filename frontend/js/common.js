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

let serverCart = null;
let cart = [];
const NOTICE_KEY = "urban-cart-notices";

function lineTotal(price, quantity) {
  if (!Number.isFinite(price) || price < 0 || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
    return null;
  }
  return price * quantity;
}

function mergeCart(lines) {
  const result = [];
  for (const { id, size, qty } of lines) {
    if (!Number.isInteger(qty) || qty < 1) return null;
    const same = result.find((item) => item.id === id && item.size === size);
    if (same) same.qty += qty;
    else result.push({ id, size, qty });
    if (qty > MAX_QTY || (same && same.qty > MAX_QTY)) return null;
  }
  return result;
}

async function saveCart(lines) {
  const result = mergeCart(lines);
  if (!result) throw new Error("Максимум 10 штук одного размера.");
  if (result.length > 100) throw new Error("В корзине может быть до 100 позиций.");
  for (const line of result) {
    const product = cartProducts.find((item) => item.id === line.id);
    const available = product?.stock[line.size] || 0;
    if (line.qty > available) throw new Error("В наличии только " + available + " шт. этого размера.");
  }
  if (serverCart) {
    serverCart = await api("/api/cart", {
      method: "PUT",
      body: {
        owner: serverCart.owner,
        previous: serverCart.items,
        items: result.map(({ id, size, qty }) => ({ product_id: id, size, quantity: qty })),
      },
    });
  } else {
    localStorage.setItem(CART_KEY, JSON.stringify(result));
  }
  cart = result;
  updateCartCount();
}

let cartProducts = [];

async function initializeCart() {
  const guest = getCart();
  try {
    serverCart = await api("/api/cart");
  } catch (error) {
    if (error.status !== 401) throw error;
  }
  const saved = serverCart?.items.map((item) => ({
    id: item.product_id, size: item.size, qty: item.quantity,
  })) || [];
  const original = [...saved, ...guest];
  if (original.length) {
    cartProducts = await api("/api/products");
    const notices = [];
    for (const item of original) {
      const product = cartProducts.find((p) => p.id === item?.id);
      const label = (product?.name || "Товар №" + item?.id) + " (" + item?.size + ")";
      let reason = "";
      if (!product) reason = "товара больше нет в каталоге";
      else if (product.price === null) reason = "цена по запросу";
      else if (!product.sizes.includes(item.size)) reason = "размер снят с продажи";
      else if (!product.stock[item.size]) reason = "размер закончился";
      else if (!Number.isInteger(item.qty) || item.qty < 1) reason = "неверное количество";
      if (reason) {
        notices.push(label + " — удалено, " + reason + ".");
        continue;
      }
      const same = cart.find((line) => line.id === item.id && line.size === item.size);
      const requested = (same?.qty || 0) + item.qty;
      const qty = Math.min(requested, MAX_QTY, product.stock[item.size]);
      if (qty < requested) notices.push(label + " — доступно " + qty + " из " + requested + " шт.");
      if (same) same.qty = qty;
      else cart.push({ id: item.id, size: item.size, qty });
    }
    if (JSON.stringify(cart) !== JSON.stringify(serverCart ? saved : guest)) await saveCart(cart);
    if (serverCart && guest.length) localStorage.removeItem(CART_KEY);
    if (notices.length) {
      sessionStorage.setItem(NOTICE_KEY, [sessionStorage.getItem(NOTICE_KEY), ...notices].filter(Boolean).join(" "));
    }
  }
  updateCartCount();
}

async function addToCart(product, size, qty = 1) {
  await cartReady;
  if (!cartProducts.length) cartProducts = [product];
  else if (!cartProducts.some((p) => p.id === product.id)) cartProducts.push(product);
  await saveCart([...cart, { id: product.id, size, qty }]);
}

function updateCartCount() {
  const count = cart.reduce((sum, item) => sum + item.qty, 0);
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
    if (!button) {
      cards.push(card);
      continue;
    }
    if (product.price === null) {
      const more = document.createElement("a");
      more.className = button.className;
      more.href = link;
      more.textContent = "ПОДРОБНЕЕ";
      more.setAttribute("aria-label", "Подробнее — " + product.name);
      button.replaceWith(more);
    } else {
      button.setAttribute("aria-label", "В корзину — " + product.name);
      const select = document.createElement("select");
      select.className = "product__size";
      select.setAttribute("aria-label", "Размер — " + product.name);
      select.add(new Option("Размер", ""));
      for (const size of product.sizes) {
        const available = product.stock[size] || 0;
        const option = new Option(size, size);
        option.disabled = !available;
        if (!available) option.dataset.hint = "Нет";
        select.add(option);
      }
      button.before(select);
      button.disabled = true;
      if (!product.sizes.some((size) => product.stock[size])) {
        select.disabled = true;
        button.textContent = "НЕТ В НАЛИЧИИ";
      }
      makeDropdown(select);
      select.addEventListener("change", () => { button.disabled = !select.value; });
      button.addEventListener("click", async () => {
        button.disabled = true;
        try {
          await addToCart(product, select.value);
          location.href = "cart.html";
        } catch (error) {
          alert(error.message);
          button.disabled = false;
        }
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
  button.disabled = select.disabled;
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
    if (option.disabled) item.setAttribute("aria-disabled", "true");
    else item.addEventListener("click", () => choose(option.value));
    list.append(item);
  }

  function open() {
    list.hidden = false;
    if (select.classList.contains("product__size")) {
      const rect = button.getBoundingClientRect();
      list.classList.toggle("dropdown__list--above",
        rect.bottom + list.offsetHeight + 8 > window.innerHeight && rect.top > list.offsetHeight + 8);
    }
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
    const items = Array.from(list.children).filter((item) => !item.hasAttribute("aria-disabled"));
    const index = items.indexOf(document.activeElement);
    if (event.key === "ArrowDown") items[Math.min(index + 1, items.length - 1)].focus();
    else if (event.key === "ArrowUp") items[Math.max(index - 1, 0)].focus();
    else if (event.key === "Enter" || event.key === " ") {
      if (index >= 0) choose(items[index].dataset.value);
    }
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
const cartReady = initializeCart();
cartReady.catch((error) => {
  if (!document.getElementById("basket-error")) showLoadErrorInHeader(error);
});

function showLoadErrorInHeader(error) {
  const message = document.createElement("p");
  message.className = "load-error";
  message.textContent = error.message;
  document.querySelector("main")?.prepend(message);
}

window.addEventListener("pageshow", (event) => {
  if (event.persisted) location.reload();
});
