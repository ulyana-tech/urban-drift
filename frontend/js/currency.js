"use strict";

(() => {
  const endpoint = "https://www.cbr-xml-daily.ru/daily_json.js";
  const selector = document.createElement("select");
  selector.className = "currency";
  selector.setAttribute("aria-label", "Валюта цен");
  for (const [code, symbol] of Object.entries({ RUB: "₽", USD: "$", EUR: "€" })) {
    const option = new Option(symbol, code);
    option.setAttribute("aria-label", code);
    selector.add(option);
  }
  document.querySelector(".header__actions").prepend(selector);
  const notice = document.createElement("div");
  notice.className = "currency-status";
  notice.setAttribute("role", "status");
  document.querySelector(".header").after(notice);

  // Запоминаем рублёвые цены до того, как фильтр уберёт часть карточек из DOM.
  const prices = new Map();
  const nodes = document.querySelectorAll(
    ".product__price, .category__price, .price strong, .price del, .order__row b, .money, .purchase__sum"
  );
  for (const node of nodes) {
    if (node.matches(".money, .purchase__sum") || node.textContent.includes("₽")) {
      prices.set(node, node.textContent);
    }
  }

  let data;
  let controller;
  let format;
  function updatePrices() {
    document.body.classList.toggle("currency-active", Boolean(format));
    for (const [node, original] of prices) {
      if (!format) node.textContent = original;
      else if (node.matches(".money, .purchase__sum")) {
        const total = getComputedStyle(node).getPropertyValue("--rub-total");
        node.textContent = format(Number(total));
      } else {
        node.textContent = original.replace(/\d[\d\s]*₽/, (text) => format(Number(text.replace(/\D/g, ""))));
      }
    }
  }

  function saveChoice(code) {
    try {
      sessionStorage.setItem("urban-drift-currency", code);
    } catch {
      // В приватном режиме выбор может действовать только на текущей странице.
    }
  }

  async function changeCurrency() {
    controller?.abort();
    const code = selector.value;
    format = null;
    updatePrices();
    notice.textContent = "";
    if (code === "RUB") {
      saveChoice(code);
      return;
    }

    const request = new AbortController();
    controller = request;
    const timeout = setTimeout(() => request.abort(), 10000);
    try {
      if (!data) {
        notice.textContent = "Загружаем курсы валют…";
        const response = await fetch(endpoint, { signal: request.signal });
        if (!response.ok) throw new Error("HTTP " + response.status);
        const json = await response.json();
        if (request !== controller || selector.value !== code) return;
        data = json;
      }
      const currency = data.Valute[code];
      const rate = currency.Value / currency.Nominal;
      const date = new Date(data.Date);
      if (!Number.isFinite(rate) || rate <= 0 || !Number.isFinite(date.getTime())) {
        throw new Error("Некорректные данные курса");
      }
      const money = new Intl.NumberFormat("ru-RU", { style: "currency", currency: code });
      format = (rubles) => money.format(rubles / rate);
      updatePrices();
      const source = document.createElement("a");
      source.href = "https://www.cbr-xml-daily.ru/";
      source.textContent = "Курс ЦБ РФ";
      const day = date.toLocaleDateString("ru-RU", { timeZone: "Europe/Moscow" });
      notice.replaceChildren(source, " на " + day + " · 1 " + code + " ≈ " + rate.toFixed(4).replace(".", ",") + " ₽");
      saveChoice(code);
    } catch {
      if (request !== controller || selector.value !== code) return;
      data = null;
      format = null;
      selector.value = "RUB";
      saveChoice("RUB");
      updatePrices();
      notice.textContent = "Курс недоступен. Цены в рублях. Выберите валюту ещё раз, чтобы повторить.";
    } finally {
      clearTimeout(timeout);
    }
  }

  selector.addEventListener("change", changeCurrency);
  function refreshTotals() {
    if (format) updatePrices();
  }
  document.addEventListener("change", (event) => {
    if (event.target.matches('input[type="radio"], input[type="checkbox"]')) refreshTotals();
  });
  window.addEventListener("hashchange", refreshTotals);
  function restoreCurrency() {
    try {
      selector.value = sessionStorage.getItem("urban-drift-currency") || "RUB";
    } catch {
      selector.value = "RUB";
    }
    changeCurrency();
  }
  window.addEventListener("pageshow", restoreCurrency);
})();
