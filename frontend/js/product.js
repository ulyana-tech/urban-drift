"use strict";

const CATEGORY_NAMES = {
  hoodies: "Худи",
  pants: "Брюки и джинсы",
  outerwear: "Верхняя одежда",
  shirts: "Футболки",
};

let product;
let quantity = 1;

function readRange(text) {
  return text.split("–").map(Number);
}

function renderGallery() {
  const gallery = document.querySelector(".gallery");
  gallery.replaceChildren();
  product.gallery.forEach(([file, label], index) => {
    const choice = document.createElement("label");
    choice.className = "gallery__choice";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "view";
    input.className = "visually-hidden";
    input.setAttribute("aria-label", label);
    input.checked = index === 0;
    const thumb = document.createElement("img");
    thumb.className = "gallery__thumb";
    thumb.alt = "";
    thumb.src = "assets/images/products/" + file;
    const main = document.createElement("img");
    main.className = "gallery__main";
    main.alt = product.name + ", " + label.toLowerCase();
    main.src = thumb.src;
    choice.append(input, thumb, main);
    gallery.append(choice);
  });
  const badge = document.createElement("span");
  badge.className = "gallery__badge";
  badge.textContent = "LIMITED DROP";
  gallery.append(badge);
}

function renderSizes() {
  const choices = document.querySelector(".choices");
  choices.replaceChildren();
  for (const size of product.sizes) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "size";
    input.value = size;
    input.className = "visually-hidden";
    input.disabled = !product.stock[size];
    input.checked = size === (product.stock[defaultSize(product)] ? defaultSize(product) :
      product.sizes.find((value) => product.stock[value]));
    input.addEventListener("change", updateSum);
    label.append(input, size);
    choices.append(label);
  }
}

function renderChart() {
  const head = document.querySelector(".chart thead tr");
  const body = document.querySelector(".chart tbody");
  const sizeHead = document.createElement("th");
  sizeHead.textContent = "Размер";
  head.replaceChildren(sizeHead);
  for (const [full, short] of product.size_chart.columns) {
    const th = document.createElement("th");
    const desktop = document.createElement("span");
    desktop.className = "desktop";
    desktop.textContent = full;
    const mobile = document.createElement("span");
    mobile.className = "mobile";
    mobile.textContent = short;
    th.append(desktop, mobile);
    head.append(th);
  }
  body.replaceChildren();
  for (const [size, ...values] of product.size_chart.rows) {
    const tr = document.createElement("tr");
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = size;
    tr.append(th);
    for (const value of values) {
      const td = document.createElement("td");
      td.textContent = value;
      tr.append(td);
    }
    body.append(tr);
  }
}

function renderFinder() {
  const form = document.querySelector(".finder");
  const button = form.querySelector(".finder__button");
  const rows = product.size_chart.rows;
  product.size_chart.columns.forEach(([full], index) => {
    if (!rows[0][index + 1].includes("–")) return;
    const id = "finder-" + index;
    const label = document.createElement("label");
    label.append(full + ", см");
    const input = document.createElement("input");
    input.inputMode = "decimal";
    input.required = true;
    input.dataset.column = index + 1;
    input.dataset.min = readRange(rows[0][index + 1])[0];
    input.dataset.max = readRange(rows[rows.length - 1][index + 1])[1];
    input.placeholder = input.dataset.min + "–" + input.dataset.max;
    input.setAttribute("aria-describedby", id + "-error");
    const error = document.createElement("span");
    error.className = "finder__error";
    error.id = id + "-error";
    error.setAttribute("aria-live", "polite");
    label.append(input, error);
    button.before(label);
  });
}

function readMeasurement(field) {
  const text = field.value.trim().replace(",", ".");
  const value = Number(text);
  const min = Number(field.dataset.min);
  const max = Number(field.dataset.max);
  let error = "";
  if (!text) error = "Укажите обхват в сантиметрах.";
  else if (!/^\d+([.]\d+)?$/.test(text)) error = "Введите число, например 90 или 90,5.";
  else if (value < min || value > max) error = "В таблице есть значения от " + min + " до " + max + " см.";
  field.nextElementSibling.textContent = error;
  field.setAttribute("aria-invalid", String(Boolean(error)));
  return error ? null : value;
}

function setupFinder() {
  const form = document.querySelector(".finder");
  const result = form.querySelector("output");
  const rows = Array.from(document.querySelectorAll(".chart tbody tr"));
  const fields = Array.from(form.querySelectorAll("input"));

  function clear() {
    result.textContent = "";
    rows.forEach((row) => row.classList.remove("chart__selected"));
  }

  form.addEventListener("input", (event) => {
    event.target.nextElementSibling.textContent = "";
    event.target.setAttribute("aria-invalid", "false");
    clear();
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    clear();
    const values = fields.map(readMeasurement);
    if (values.includes(null)) {
      fields[values.indexOf(null)].focus();
      return;
    }
    const match = rows.find((row) =>
      fields.every((field, index) => values[index] <= readRange(row.cells[field.dataset.column].textContent)[1])
    );
    const size = match.cells[0].textContent;
    match.classList.add("chart__selected");
    result.textContent = "Ваш размер: " + size;
    const input = document.querySelector('.choices input[value="' + CSS.escape(size) + '"]');
    if (input && !input.disabled) {
      input.checked = true;
      updateSum();
    } else result.textContent += " — нет в наличии";
  });
}

function updateSum() {
  const selected = document.querySelector(".choices input:checked");
  const available = selected ? product.stock[selected.value] : 0;
  quantity = Math.min(quantity, Math.max(1, available));
  document.getElementById("stock").textContent = available ? "В наличии: " + available + " шт." : "Нет в наличии";
  document.getElementById("buy").disabled = !available;
  document.getElementById("buy-error").textContent = "";
  document.getElementById("qty").textContent = quantity;
  document.getElementById("qty-minus").disabled = quantity <= 1;
  document.getElementById("qty-plus").disabled = quantity >= Math.min(MAX_QTY, available);
  if (product.price !== null) setPrice(document.querySelector(".purchase__sum"), product.price * quantity);
}

function setupPurchase() {
  document.getElementById("qty-minus").addEventListener("click", () => {
    quantity = Math.max(1, quantity - 1);
    updateSum();
  });
  document.getElementById("qty-plus").addEventListener("click", () => {
    quantity = Math.min(MAX_QTY, quantity + 1);
    updateSum();
  });
  document.getElementById("buy").addEventListener("click", async () => {
    const size = document.querySelector('.choices input[name="size"]:checked');
    if (!size) {
      document.getElementById("buy-error").textContent = "Выберите размер.";
      return;
    }
    const buy = document.getElementById("buy");
    buy.disabled = true;
    try {
      await addToCart(product, size.value, quantity);
      location.href = "cart.html";
    } catch (error) {
      document.getElementById("buy-error").textContent = error.message;
      buy.disabled = false;
    }
  });
  updateSum();
}

function setupGallerySwipe() {
  const gallery = document.querySelector(".gallery");
  const views = Array.from(gallery.querySelectorAll('input[name="view"]'));
  let startTouch = null;

  gallery.addEventListener("touchstart", (event) => {
    startTouch = event.touches.length === 1 && event.target.matches(".gallery__main") ? event.touches[0] : null;
  });

  gallery.addEventListener(
    "touchend",
    (event) => {
      if (!startTouch) return;
      const end = event.changedTouches[0];
      const dx = end.clientX - startTouch.clientX;
      const dy = end.clientY - startTouch.clientY;
      startTouch = null;
      if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy)) return;
      event.preventDefault();
      const current = views.findIndex((view) => view.checked);
      const step = dx < 0 ? 1 : -1;
      views[(current + step + views.length) % views.length].checked = true;
    },
    { passive: false }
  );
}

function renderProduct() {
  document.title = product.name + " — Urban Drift";
  const category = document.getElementById("crumb-category");
  category.href = "catalog.html#" + product.category;
  category.textContent = CATEGORY_NAMES[product.category];
  document.querySelector(".crumbs__current").textContent = "/ " + product.name;
  document.querySelector(".purchase__title").textContent = product.name.toUpperCase();
  document.getElementById("spec-1").textContent = product.specs[0][0];
  document.getElementById("spec-1-value").textContent = product.specs[0][1];
  document.getElementById("spec-2").textContent = product.specs[1][0];
  document.getElementById("spec-2-value").textContent = product.specs[1][1];
  document.getElementById("color").textContent = product.color;
  document.getElementById("description").textContent = product.description;
  document.getElementById("care").textContent = product.care;

  const price = document.getElementById("price");
  setPrice(price, product.price);
  if (product.old_price) {
    const oldPrice = document.getElementById("old-price");
    setPrice(oldPrice, product.old_price);
    oldPrice.hidden = false;
  }
  if (product.price === null) {
    price.classList.add("price__request");
    document.getElementById("stock").hidden = true;
    document.getElementById("buy").hidden = true;
    document.getElementById("quantity").hidden = true;
    const more = document.getElementById("more");
    more.href = "catalog.html#" + product.category;
    more.textContent = "ЕЩЁ " + CATEGORY_NAMES[product.category].toUpperCase();
    more.hidden = false;
  }

  renderGallery();
  renderSizes();
  renderChart();
  renderFinder();
  setupFinder();
  setupPurchase();
  setupGallerySwipe();
}

async function loadProduct() {
  const slug = new URLSearchParams(location.search).get("id");
  const error = document.getElementById("product-error");
  try {
    if (!slug) throw new Error("Товар не найден");
    const [item, list] = await Promise.all([api("/api/products/" + encodeURIComponent(slug)), api("/api/products")]);
    product = item;
    renderProduct();
    const related = list.filter((other) => other.id !== product.id && other.price !== null).slice(0, 6);
    renderCards(document.querySelector(".related__grid"), related);
  } catch (err) {
    error.textContent = err.message;
    error.hidden = false;
    return;
  }
  document.getElementById("product").hidden = false;
  updatePrices();
  if (location.hash === "#sizes") document.getElementById("sizes").scrollIntoView();
}

loadProduct();
