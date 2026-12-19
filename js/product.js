"use strict";

// Берём границы размеров из таблицы открытого товара.
const form = document.querySelector(".finder");
const result = form.querySelector("output");
const rows = Array.from(document.querySelectorAll(".chart tbody tr"));
const fields = Array.from(form.querySelectorAll("input"));

function readRange(cell) {
  return cell.textContent.trim().split("–").map(Number);
}

fields.forEach((field, index) => {
  const [min] = readRange(rows[0].cells[index + 1]);
  const [, max] = readRange(rows[rows.length - 1].cells[index + 1]);
  field.placeholder = min + "–" + max;
  field.dataset.min = min;
  field.dataset.max = max;
});

function showError(field, message) {
  field.nextElementSibling.textContent = message;
  field.setAttribute("aria-invalid", String(Boolean(message)));
}

function readMeasurement(field) {
  const text = field.value.trim().replace(",", ".");
  const value = Number(text);
  const { min, max } = field.dataset;
  let error = "";
  if (!text) error = "Укажите обхват в сантиметрах.";
  else if (!/^\d+([.]\d+)?$/.test(text)) error = "Введите число, например 90 или 90,5.";
  else if (value < Number(min) || value > Number(max)) {
    error = "В таблице есть значения от " + min + " до " + max + " см.";
  }
  showError(field, error);
  return error ? null : value;
}

function clearRecommendation() {
  result.textContent = "";
  rows.forEach((row) => row.classList.remove("chart__selected"));
}

form.addEventListener("input", (event) => {
  showError(event.target, "");
  clearRecommendation();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  clearRecommendation();
  const measurements = fields.map(readMeasurement);
  if (measurements.includes(null)) {
    fields[measurements.indexOf(null)].focus();
    return;
  }

  // Если мерки попали в разные строки или между ними, берём больший размер.
  const match = rows.find((row) => measurements.every((value, index) => {
    const [, upperLimit] = readRange(row.cells[index + 1]);
    return value <= upperLimit;
  }));
  const size = match.cells[0].textContent.trim();
  match.classList.add("chart__selected");
  result.textContent = "Ваш размер: " + size;
  document.querySelector('input[name="size"][value="' + size + '"]').checked = true;
});

// Миниатюры и стрелки клавиатуры используют те же переключатели, что и свайп.
const gallery = document.querySelector(".gallery");
const views = Array.from(gallery.querySelectorAll('input[name="view"]'));
let startTouch = null;

gallery.addEventListener("touchstart", (event) => {
  startTouch = event.touches.length === 1 && event.target.matches(".gallery__main")
    ? event.touches[0] : null;
});

gallery.addEventListener("touchend", (event) => {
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
}, { passive: false });
